import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import QRCode from 'qrcode';
import { Server, type Socket } from 'socket.io';
import type { AdminState, ClientToServer, HandshakeAuth, ServerToClient } from '../shared/protocol.ts';
import { Game, GameError, freshGame, upgradeData, type GameData } from './game.ts';

// ───────── Configuración ─────────

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'dist');
const DATA_DIR = process.env.DATA_DIR ? resolve(process.env.DATA_DIR) : join(ROOT, 'data');
const STATE_FILE = join(DATA_DIR, 'partida.json');
const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT ?? 7575);
/** En desarrollo los celulares entran por el servidor de Vite. */
const PUBLIC_PORT = DEV ? Number(process.env.VITE_PORT ?? 5173) : PORT;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? randomBytes(9).toString('base64url');
/** Dirección pública fija (por ejemplo en Render). Si existe, el QR siempre apunta allí. */
const PUBLIC_URL = (process.env.PUBLIC_URL ?? process.env.RENDER_EXTERNAL_URL ?? '').trim().replace(/\/+$/, '');

// ───────── Estado persistente ─────────

function loadGame(): Game {
  try {
    if (existsSync(STATE_FILE)) {
      const data = JSON.parse(readFileSync(STATE_FILE, 'utf8')) as GameData;
      if (data.version === 1 && Array.isArray(data.drawn)) {
        console.log(`↺  Partida recuperada (ronda ${data.round}, ${data.players.length} jugadores, ${data.drawn.length} balotas).`);
        return new Game(upgradeData(data));
      }
    }
  } catch (err) {
    console.warn('No se pudo leer la partida guardada; empiezo una nueva.', err);
  }
  return new Game(freshGame());
}

let game = loadGame();
// Con dirección pública fija, el QR siempre apunta allí (se ignora una red elegida antes).
if (PUBLIC_URL) game.data.baseUrl = '';
let saveTimer: NodeJS.Timeout | null = null;

function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${STATE_FILE}.tmp`;
      writeFileSync(tmp, JSON.stringify(game.data, null, 1));
      renameSync(tmp, STATE_FILE);
    } catch (err) {
      console.error('Error guardando la partida:', err);
    }
  }, 250);
}

// ───────── Red local ─────────

/** URLs con las que los celulares pueden llegar a esta laptop (Wi-Fi primero). */
function lanBaseUrls(): string[] {
  if (PUBLIC_URL) return [PUBLIC_URL];
  const virtual = /vethernet|virtual|vmware|vbox|wsl|hyper-v|docker|loopback|bluetooth|tailscale|zerotier|hamachi/i;
  const found: { url: string; score: number }[] = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      let score = 0;
      if (/wi-?fi|wlan|wireless|inal[aá]mbrica/i.test(name)) score += 3;
      if (/^192\.168\./.test(a.address)) score += 2;
      if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) score += 1;
      if (/^169\.254\./.test(a.address)) score -= 5;
      if (virtual.test(name)) score -= 4;
      found.push({ url: `http://${a.address}:${PUBLIC_PORT}`, score });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const urls = found.map((f) => f.url);
  return urls.length ? urls : [`http://localhost:${PUBLIC_PORT}`];
}

const isLoopback = (ip: string | undefined) => !!ip && /^(127\.|::1$|::ffff:127\.)/.test(ip);

// ───────── HTTP ─────────

const app = Fastify({ trustProxy: DEV || !!PUBLIC_URL });

/** El panel de admin pide su token; solo se entrega a la propia laptop. */
app.get('/api/admin/session', async (req, reply) => {
  if (!isLoopback(req.ip)) {
    return reply.code(403).send({ error: 'El panel de admin solo se abre desde la laptop del juego.' });
  }
  return { token: ADMIN_TOKEN };
});

app.get<{ Querystring: { text?: string } }>('/api/qr', async (req, reply) => {
  const text = String(req.query.text ?? '').slice(0, 300);
  if (!text) return reply.code(400).send({ error: 'Falta el texto' });
  const svg = await QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return reply.type('image/svg+xml').header('cache-control', 'no-store').send(svg);
});

if (existsSync(DIST)) {
  await app.register(fastifyStatic, { root: DIST, wildcard: false });
  app.setNotFoundHandler((req, reply) => {
    if (/^\/(api|socket\.io|assets)\//.test(req.url) || /\.\w{2,5}$/.test(req.url.split('?')[0])) {
      return reply.code(404).send({ error: 'No existe' });
    }
    return reply.sendFile('index.html');
  });
} else if (!DEV) {
  app.get('/', async () => 'Falta compilar la página: ejecuta "pnpm start".');
}

// ───────── Tiempo real ─────────

type IO = Server<ClientToServer, ServerToClient>;
type Sock = Socket<ClientToServer, ServerToClient, Record<string, never>, { role: 'admin' | 'player'; deviceId?: string }>;

const io: IO = new Server(app.server, {
  pingInterval: 10_000,
  pingTimeout: 8_000,
  // Sin "connection state recovery": al reconectar siempre se envía el estado completo (es diminuto).
});

/** deviceId → sockets abiertos (un jugador puede abrir varias pestañas). */
const deviceSockets = new Map<string, Set<string>>();

function connectedPlayerIds(): Set<string> {
  const ids = new Set<string>();
  for (const p of game.data.players) if (deviceSockets.get(p.deviceId)?.size) ids.add(p.id);
  return ids;
}

function adminView(): AdminState {
  return { ...game.adminState(connectedPlayerIds(), lanBaseUrls()), online: !!PUBLIC_URL };
}

function broadcast() {
  io.emit('state', game.publicState());
  io.to('admins').emit('admin', adminView());
  save();
}

/** Envía a cada jugador su tabla (o null si ya no tiene). */
function sendSelfToAll() {
  for (const s of io.of('/').sockets.values() as Iterable<Sock>) {
    if (s.data.role !== 'player' || !s.data.deviceId) continue;
    const p = game.playerByDevice(s.data.deviceId);
    s.emit('self', p ? game.selfOf(p) : null);
  }
}

/** Ejecuta una acción y responde al cliente con ok/error. */
function attempt<T>(ack: ((r: { ok: boolean; error?: string; data?: T }) => void) | undefined, fn: () => T) {
  try {
    const data = fn();
    ack?.({ ok: true, data });
    broadcast();
  } catch (err) {
    const msg = err instanceof GameError ? err.message : 'Algo salió mal.';
    if (!(err instanceof GameError)) console.error(err);
    ack?.({ ok: false, error: msg });
  }
}

io.use((socket, next) => {
  const auth = socket.handshake.auth as { role?: HandshakeAuth["role"]; token?: unknown; deviceId?: unknown };
  if (auth.role === 'admin') {
    if (auth.token !== ADMIN_TOKEN) return next(new Error('admin-token'));
    socket.data.role = 'admin';
    return next();
  }
  const deviceId = typeof auth.deviceId === 'string' ? auth.deviceId.slice(0, 64) : '';
  if (!deviceId) return next(new Error('device'));
  socket.data.role = 'player';
  socket.data.deviceId = deviceId;
  next();
});

io.on('connection', (raw) => {
  const socket = raw as Sock;
  if (socket.data.role === 'admin') setupAdmin(socket);
  else setupPlayer(socket);
});

function setupPlayer(socket: Sock) {
  const deviceId = socket.data.deviceId!;
  if (!deviceSockets.has(deviceId)) deviceSockets.set(deviceId, new Set());
  deviceSockets.get(deviceId)!.add(socket.id);

  const me = () => game.playerByDevice(deviceId);
  const p = me();
  socket.emit('state', game.publicState());
  socket.emit('self', p ? game.selfOf(p) : null);
  if (p) broadcast(); // actualiza "conectado" en el panel

  socket.on('player:join', (payload, ack) => {
    attempt(ack, () => {
      const player = game.join(String(payload?.joinKey ?? ''), deviceId, String(payload?.name ?? ''));
      const self = game.selfOf(player);
      socket.emit('self', self);
      return self;
    });
  });

  socket.on('player:claim', (ack) => {
    attempt(ack, () => {
      const p = me();
      if (!p) throw new GameError('No tienes tabla en esta partida.');
      game.claim(p.id);
      return undefined;
    });
  });

  socket.on('player:changeCard', (ack) => {
    attempt(ack, () => {
      const p = me();
      if (!p) throw new GameError('No tienes tabla en esta partida.');
      const self = game.selfOf(game.changeCard(p.id));
      // Todas las pestañas de este celular ven la tabla nueva.
      for (const id of deviceSockets.get(deviceId) ?? []) io.of('/').sockets.get(id)?.emit('self', self);
      return self;
    });
  });

  socket.on('disconnect', () => {
    deviceSockets.get(deviceId)?.delete(socket.id);
    if (me()) broadcast();
  });
}

function setupAdmin(socket: Sock) {
  socket.join('admins');
  socket.emit('state', game.publicState());
  socket.emit('admin', adminView());
  if (game.data.pendingBall !== null) socket.emit('drawStart', game.data.pendingBall);

  socket.on('admin:config', (c, ack) => attempt(ack, () => game.configure(c ?? {})));
  socket.on('admin:start', (ack) => attempt(ack, () => game.start()));
  socket.on('admin:draw', (ack) =>
    attempt(ack, () => {
      const ball = game.draw();
      io.to('admins').emit('drawStart', ball);
      return ball;
    }),
  );
  socket.on('admin:reveal', (ball, ack) => attempt(ack, () => game.reveal(Number(ball))));
  socket.on('admin:mark', (n) => {
    game.toggleMark(Number(n));
    broadcast();
  });
  socket.on('admin:verify', (p, ack) => ack?.(game.verify(String(p?.code ?? ''), p?.claimId)));
  socket.on('admin:resolve', (p, ack) => attempt(ack, () => game.resolve(String(p?.claimId), !!p?.accept)));
  socket.on('admin:continue', (p, ack) => attempt(ack, () => game.continueRound(p?.patternIds)));
  socket.on('admin:newRound', (p, ack) =>
    attempt(ack, () => {
      game.newRound(!!p?.newCards);
      sendSelfToAll();
    }),
  );
  socket.on('admin:newGame', (p, ack) =>
    attempt(ack, () => {
      game.newGame(!!p?.keepPlayers);
      sendSelfToAll();
    }),
  );
  socket.on('admin:kick', (playerId) => {
    game.kick(String(playerId));
    sendSelfToAll();
    broadcast();
  });
  socket.on('admin:baseUrl', (url) => {
    if (PUBLIC_URL) return;
    const clean = String(url ?? '').trim().replace(/\/+$/, '');
    if (clean === '' || /^https?:\/\/[^\s/]+$/i.test(clean)) {
      game.data.baseUrl = clean;
      broadcast();
    }
  });
}

// ───────── Arranque ─────────

await app.listen({ port: PORT, host: '0.0.0.0' });

const lan = lanBaseUrls();
const line = '─'.repeat(60);
console.log(`\n${line}\n  🎱  BINGO VIRTUAL listo${DEV ? ' (modo desarrollo)' : ''}\n${line}`);
if (PUBLIC_URL) console.log(`  Panel del admin:  ${PUBLIC_URL}/admin#<ADMIN_TOKEN>`);
else console.log(`  Panel del admin (en esta laptop):  http://localhost:${PUBLIC_PORT}/admin`);
if (!PUBLIC_URL) console.log(`  Admin desde otro equipo:           ${lan[0]}/admin#${ADMIN_TOKEN}`);
console.log(`  Los jugadores entran con el QR que aparece en el panel.`);
if (lan.length > 1) console.log(`  Otras redes detectadas: ${lan.slice(1).join('  ')}`);
console.log(`${line}\n`);

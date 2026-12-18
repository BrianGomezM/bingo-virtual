import { randomInt, randomUUID } from 'node:crypto';
import {
  PATTERN_BY_ID,
  TOTAL_BALLS,
  evaluateCard,
  isPatternId,
  type Card,
  type PatternId,
  type Rules,
} from '../shared/bingo.ts';
import type {
  AdminState,
  Claim,
  GameConfig,
  Phase,
  PlayerSelf,
  PublicState,
  VerifyResult,
  Winner,
} from '../shared/protocol.ts';
import { cardFor, codeFor, indexFromCode, newSecret } from './cards.ts';

export interface Player {
  id: string;
  deviceId: string;
  name: string;
  cardIndex: number;
  joinedAt: number;
}

/** Todo lo que se guarda en disco para sobrevivir a un reinicio. */
export interface GameData {
  version: 1;
  gameId: string;
  joinKey: string;
  secret: string;
  round: number;
  phase: Phase;
  config: GameConfig;
  drawn: number[];
  pendingBall: number | null;
  boardMarks: number[];
  /** Etapa del modo progresivo. */
  stage: number;
  players: Player[];
  nextCardIndex: number;
  claims: Claim[];
  winners: Winner[];
  notice: PublicState['notice'];
  baseUrl: string;
}

export class GameError extends Error {}

const shortId = () => randomUUID().slice(0, 8);

export const DEFAULT_CONFIG: GameConfig = {
  title: 'Bingo familiar',
  bet: 2000,
  patternIds: ['linea'],
  showNicknames: true,
  mode: 'normal',
  crazy: false,
  wild: false,
  quickLimit: 0,
};

/** Completa datos guardados por versiones anteriores. */
export function upgradeData(data: GameData): GameData {
  data.config = { ...DEFAULT_CONFIG, ...data.config };
  data.config.patternIds = data.config.patternIds.filter(isPatternId);
  if (data.config.patternIds.length === 0) data.config.patternIds = ['linea'];
  data.stage ??= 0;
  return data;
}

export function freshGame(config: GameConfig = DEFAULT_CONFIG, baseUrl = ''): GameData {
  return {
    version: 1,
    gameId: shortId(),
    joinKey: randomUUID().replace(/-/g, '').slice(0, 10),
    secret: newSecret(),
    round: 1,
    phase: 'lobby',
    config: { ...config },
    drawn: [],
    pendingBall: null,
    boardMarks: [],
    stage: 0,
    players: [],
    nextCardIndex: 1,
    claims: [],
    winners: [],
    notice: null,
    baseUrl,
  };
}

/**
 * Reglas de la partida. No sabe nada de sockets: el servidor llama a estos métodos
 * y luego difunde el estado. Cada método lanza GameError con un mensaje para mostrar.
 */
export class Game {
  data: GameData;

  constructor(data: GameData) {
    this.data = data;
  }

  // ───────── Lectura ─────────

  playerByDevice(deviceId: string) {
    return this.data.players.find((p) => p.deviceId === deviceId);
  }

  playerById(id: string) {
    return this.data.players.find((p) => p.id === id);
  }

  cardOf(p: Player): Card {
    return cardFor(this.data.secret, p.cardIndex);
  }

  codeOf(p: Player): string {
    return codeFor(this.data.secret, p.cardIndex);
  }

  selfOf(p: Player): PlayerSelf {
    return { id: p.id, name: p.name, code: this.codeOf(p), card: this.cardOf(p), round: this.data.round };
  }

  /** Figuras con las que se gana ahora. */
  active(): PatternId[] {
    const { mode, patternIds } = this.data.config;
    if (mode !== 'progresivo') return patternIds;
    return [patternIds[Math.min(this.data.stage, patternIds.length - 1)]];
  }

  rules(): Rules {
    const { crazy, wild } = this.data.config;
    return { patternIds: this.active(), crazy, wild };
  }

  publicState(): PublicState {
    const d = this.data;
    return {
      gameId: d.gameId,
      round: d.round,
      phase: d.phase,
      config: d.config,
      active: this.active(),
      stage: d.stage,
      drawn: d.drawn,
      drawing: d.pendingBall !== null,
      playerCount: d.players.length,
      pot: d.players.length * d.config.bet,
      claims: d.claims.map((c) => ({ id: c.id, playerName: c.playerName })),
      winners: d.winners.filter((w) => w.round === d.round),
      notice: d.notice,
    };
  }

  adminState(connected: ReadonlySet<string>, baseUrlOptions: string[]): Omit<AdminState, 'online'> {
    const d = this.data;
    const baseUrl = d.baseUrl || baseUrlOptions[0] || '';
    return {
      players: d.players.map((p) => ({ id: p.id, name: p.name, code: this.codeOf(p), connected: connected.has(p.id) })),
      boardMarks: d.boardMarks,
      pendingBall: d.pendingBall,
      claims: d.claims,
      baseUrl,
      baseUrlOptions,
      joinUrl: `${baseUrl.replace(/\/$/, '')}/j/${d.joinKey}`,
    };
  }

  // ───────── Jugadores ─────────

  join(joinKey: string, deviceId: string, rawName: string): Player {
    const d = this.data;
    const name = String(rawName ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
    const existing = this.playerByDevice(deviceId);
    if (joinKey !== d.joinKey) {
      throw new GameError('Este código QR ya no es válido. Escanea el QR que está en la pantalla del bingo.');
    }
    if (existing) {
      if (name) existing.name = name;
      return existing;
    }
    // Se puede entrar en cualquier momento: quien llega tarde marca las balotas que ya salieron.
    if (!name) throw new GameError('Escribe tu nombre para jugar.');
    if (d.players.length >= 200) throw new GameError('La partida está llena.');

    const player: Player = { id: shortId(), deviceId, name, cardIndex: this.takeCardIndex(), joinedAt: Date.now() };
    d.players.push(player);
    return player;
  }

  /** Siguiente número de tabla libre (evita, por si acaso, dos tablas idénticas). */
  takeCardIndex(): number {
    const d = this.data;
    const taken = new Set(d.players.map((p) => this.cardOf(p).join(',')));
    let index = d.nextCardIndex;
    while (taken.has(cardFor(d.secret, index).join(','))) index++;
    d.nextCardIndex = index + 1;
    return index;
  }

  /** Antes de empezar, el jugador puede pedir otra tabla. */
  changeCard(playerId: string): Player {
    const p = this.playerById(playerId);
    if (!p) throw new GameError('No tienes tabla en esta partida.');
    if (this.data.phase !== 'lobby') throw new GameError('Solo puedes cambiar la tabla antes de que empiece el juego.');
    p.cardIndex = this.takeCardIndex();
    return p;
  }

  kick(playerId: string) {
    const d = this.data;
    d.players = d.players.filter((p) => p.id !== playerId);
    d.claims = d.claims.filter((c) => c.playerId !== playerId);
    if (d.phase === 'checking' && d.claims.length === 0) d.phase = this.roundWinners().length ? 'won' : 'playing';
  }

  claim(playerId: string): Claim {
    const d = this.data;
    const p = this.playerById(playerId);
    if (!p) throw new GameError('No tienes tabla en esta partida.');
    if (d.phase !== 'playing' && d.phase !== 'checking') throw new GameError('Ahora no se puede cantar bingo.');
    if (d.drawn.length === 0) throw new GameError('Aún no ha salido ninguna balota.');
    if (d.claims.some((c) => c.playerId === playerId)) throw new GameError('Ya cantaste, espera la verificación.');
    const claim: Claim = {
      id: shortId(),
      playerId,
      playerName: p.name,
      code: this.codeOf(p),
      atBall: d.drawn.length,
      time: Date.now(),
    };
    d.claims.push(claim);
    d.phase = 'checking';
    d.notice = null;
    return claim;
  }

  // ───────── Admin ─────────

  configure(c: Partial<GameConfig>) {
    const cfg = this.data.config;
    if (typeof c.title === 'string') cfg.title = c.title.trim().slice(0, 40) || DEFAULT_CONFIG.title;
    if (typeof c.bet === 'number' && Number.isFinite(c.bet) && c.bet >= 0) cfg.bet = Math.round(c.bet);
    if (Array.isArray(c.patternIds)) {
      const ids = [...new Set(c.patternIds.filter(isPatternId))];
      if (ids.length === 0) throw new GameError('Elige al menos una figura.');
      cfg.patternIds = ids;
    }
    if (typeof c.showNicknames === 'boolean') cfg.showNicknames = c.showNicknames;
    if (c.mode === 'normal' || c.mode === 'progresivo') cfg.mode = c.mode;
    if (typeof c.crazy === 'boolean') cfg.crazy = c.crazy;
    if (typeof c.wild === 'boolean') cfg.wild = c.wild;
    if (typeof c.quickLimit === 'number' && Number.isFinite(c.quickLimit)) {
      cfg.quickLimit = Math.max(0, Math.min(TOTAL_BALLS, Math.round(c.quickLimit)));
    }
    this.data.stage = Math.min(this.data.stage, cfg.patternIds.length - 1);
  }

  start() {
    const d = this.data;
    if (d.phase !== 'lobby') throw new GameError('La ronda ya empezó.');
    if (d.players.length === 0) throw new GameError('Aún no hay jugadores. Que escaneen el QR.');
    d.phase = 'playing';
    d.notice = { id: shortId(), kind: 'info', text: '¡Comienza el juego!' };
  }

  /** Elige la balota (azar criptográfico, sin repetir). Aún no la ven los jugadores. */
  draw(): number {
    const d = this.data;
    if (d.pendingBall !== null) return d.pendingBall; // la animación anterior no terminó
    if (d.phase !== 'playing') throw new GameError(d.phase === 'checking' ? 'Primero verifica el bingo cantado.' : 'La ronda no está en juego.');
    const used = new Set(d.drawn);
    const remaining: number[] = [];
    for (let n = 1; n <= TOTAL_BALLS; n++) if (!used.has(n)) remaining.push(n);
    if (remaining.length === 0) throw new GameError('¡Ya salieron todas las balotas!');
    d.pendingBall = remaining[randomInt(remaining.length)];
    d.notice = null;
    return d.pendingBall;
  }

  /** La balota sale de la tómbola: ahora sí la ven todos. */
  reveal(ball?: number) {
    const d = this.data;
    // Ignora avisos tardíos de una animación anterior (solo se revela la balota que está saliendo).
    if (d.pendingBall === null || (ball !== undefined && ball !== d.pendingBall)) return;
    if (d.phase === 'checking') throw new GameError('Juego en pausa: verifica el bingo y luego revela la balota.');
    d.drawn.push(d.pendingBall);
    d.pendingBall = null;
  }

  toggleMark(n: number) {
    const d = this.data;
    if (!d.drawn.includes(n)) return; // solo se marcan balotas que ya salieron
    d.boardMarks = d.boardMarks.includes(n) ? d.boardMarks.filter((x) => x !== n) : [...d.boardMarks, n];
  }

  verify(input: string, claimId?: string): VerifyResult {
    const d = this.data;
    const index = indexFromCode(d.secret, input);
    if (index === null) return { ok: false, error: 'Ese código no existe en esta partida. Revisa letras y números.' };
    const player = d.players.find((p) => p.cardIndex === index);
    const code = codeFor(d.secret, index);
    const claim = d.claims.find((c) => c.id === claimId) ?? d.claims.find((c) => c.code === code);
    const drawn = claim ? d.drawn.slice(0, claim.atBall) : d.drawn;
    const card = cardFor(d.secret, index);
    const ev = evaluateCard(card, drawn, this.rules());
    return {
      ok: true,
      code,
      playerName: player?.name ?? '(sin jugador)',
      card,
      verdict: ev.verdict,
      patternId: ev.win?.patternId,
      mask: ev.win?.mask,
      lateBy: ev.lateBy,
      drawnCount: drawn.length,
    };
  }

  resolve(claimId: string, accept: boolean) {
    const d = this.data;
    const claim = d.claims.find((c) => c.id === claimId);
    if (!claim) throw new GameError('Ese canto ya fue resuelto.');
    const ev = this.verify(claim.code, claim.id);
    d.claims = d.claims.filter((c) => c.id !== claimId);

    if (accept) {
      const patternId: PatternId = ev.patternId ?? this.active()[0];
      const lightning = patternId === 'llena' && d.config.quickLimit > 0 && claim.atBall <= d.config.quickLimit;
      d.winners.push({
        round: d.round,
        playerName: claim.playerName,
        code: claim.code,
        patternId,
        ball: d.drawn[claim.atBall - 1],
        lightning,
      });
      d.notice = {
        id: shortId(),
        kind: 'win',
        text: lightning
          ? `⚡ ¡${claim.playerName} ganó la TABLA LLENA RELÁMPAGO en ${claim.atBall} balotas!`
          : `¡${claim.playerName} ganó con ${PATTERN_BY_ID[patternId].name}!`,
      };
    } else if (ev.verdict === 'sleeping') {
      d.notice = { id: shortId(), kind: 'sleeping', text: `😴 ${claim.playerName} se durmió… ¡seguimos!` };
    } else {
      d.notice = { id: shortId(), kind: 'false', text: `¡Bingo falso de ${claim.playerName}! Seguimos.` };
    }

    if (d.claims.length === 0) d.phase = this.roundWinners().length ? 'won' : 'playing';
  }

  roundWinners() {
    return this.data.winners.filter((w) => w.round === this.data.round);
  }

  /** Tras un ganador: seguir sacando balotas en la misma ronda (p. ej. ahora por tabla llena). */
  continueRound(patternIds?: PatternId[]) {
    const d = this.data;
    if (d.phase !== 'won') throw new GameError('No hay ganador que celebrar todavía.');
    if (patternIds) {
      this.configure({ patternIds });
      d.stage = 0;
    } else if (d.config.mode === 'progresivo') {
      if (d.stage >= d.config.patternIds.length - 1) throw new GameError('Ya se jugaron todas las etapas. Abre una ronda nueva.');
      d.stage += 1;
    }
    d.phase = 'playing';
    const next = this.active().map((id) => PATTERN_BY_ID[id].name).join(' o ');
    d.notice = {
      id: shortId(),
      kind: 'info',
      text: d.config.mode === 'progresivo' ? `Etapa ${d.stage + 1}: ¡ahora por ${next}!` : `Seguimos jugando: ${next}`,
    };
  }

  /** ¿Queda otra etapa en el modo progresivo? */
  hasNextStage(): boolean {
    return this.data.config.mode === 'progresivo' && this.data.stage < this.data.config.patternIds.length - 1;
  }

  /**
   * Partida nueva desde cero (ronda 1, sin ganadores, tablas nuevas).
   * Con keepPlayers todos siguen en la lista y reciben su tabla nueva sin volver a escanear.
   */
  newGame(keepPlayers: boolean) {
    const old = this.data;
    this.data = freshGame(old.config, old.baseUrl);
    if (keepPlayers) {
      this.data.joinKey = old.joinKey; // el mismo QR sigue sirviendo
      this.data.players = old.players.map((p) => ({ ...p, cardIndex: 0 }));
      for (const p of this.data.players) p.cardIndex = this.takeCardIndex();
      this.data.notice = { id: shortId(), kind: 'info', text: '¡Partida nueva! Ya tienes tabla nueva.' };
    }
  }

  newRound(newCards: boolean) {
    const d = this.data;
    d.round += 1;
    d.phase = 'lobby';
    d.drawn = [];
    d.pendingBall = null;
    d.boardMarks = [];
    d.claims = [];
    d.stage = 0;
    d.notice = { id: shortId(), kind: 'info', text: `Ronda ${d.round}: ¡prepárense!` };
    if (newCards) d.secret = newSecret();
  }
}

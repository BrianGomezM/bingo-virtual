import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import type {
  AdminState,
  ClientToServer,
  HandshakeAuth,
  PlayerSelf,
  PublicState,
  ServerToClient,
} from '../../shared/protocol.ts';

export type ClientSocket = Socket<ServerToClient, ClientToServer>;

interface GameStore {
  connected: boolean;
  authError: string | null;
  state: PublicState | null;
  admin: AdminState | null;
  /** undefined = aún no sabemos; null = este celular no tiene tabla. */
  self: PlayerSelf | null | undefined;
}

export const useGame = create<GameStore>(() => ({
  connected: false,
  authError: null,
  state: null,
  admin: null,
  self: undefined,
}));

let socket: ClientSocket | null = null;

/** Id aleatorio por dispositivo. Ojo: crypto.randomUUID no existe en http (red local), getRandomValues sí. */
export function deviceId(): string {
  const KEY = 'bingo.device';
  let id = localStorage.getItem(KEY);
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(KEY, id);
  }
  return id;
}

export function connect(auth: HandshakeAuth): ClientSocket {
  if (socket) return socket;
  const s: ClientSocket = io({
    auth,
    transports: ['websocket', 'polling'],
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
  });
  socket = s;
  s.on('connect', () => useGame.setState({ connected: true, authError: null }));
  s.on('disconnect', () => useGame.setState({ connected: false }));
  s.on('connect_error', (err) => {
    if (err.message === 'admin-token') useGame.setState({ authError: 'admin-token' });
  });
  s.on('state', (state) => useGame.setState({ state }));
  s.on('admin', (admin) => useGame.setState({ admin }));
  s.on('self', (self) => useGame.setState({ self }));

  // iOS suspende la conexión al bloquear la pantalla: al volver, reconectar de inmediato.
  const revive = () => {
    if (document.visibilityState === 'visible' && !s.connected) s.connect();
  };
  document.addEventListener('visibilitychange', revive);
  window.addEventListener('online', revive);
  window.addEventListener('pageshow', revive);
  return s;
}

export function getSocket(): ClientSocket {
  if (!socket) throw new Error('Socket sin conectar');
  return socket;
}

type AckResult<T> = { ok: boolean; error?: string; data?: T };

/** Emite un evento con respuesta y tiempo límite. Nunca lanza: devuelve ok/error. */
export async function call<T = void>(event: keyof ClientToServer, ...args: unknown[]): Promise<AckResult<T>> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = await (getSocket().timeout(6000) as any).emitWithAck(event, ...args);
    return res as AckResult<T>;
  } catch {
    return { ok: false, error: 'Sin conexión con el juego. Revisa tu conexión.' };
  }
}

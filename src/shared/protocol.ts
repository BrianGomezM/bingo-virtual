import type { Card, PatternId, Verdict } from './bingo.ts';

/** Estados de la partida. */
export type Phase =
  | 'lobby' //    inscripción abierta: los jugadores escanean el QR
  | 'playing' //  saliendo balotas
  | 'checking' // alguien cantó BINGO: todo se congela mientras el admin valida
  | 'won'; //     hay ganador confirmado en esta ronda

export interface GameConfig {
  title: string;
  /** Valor de la apuesta por tabla (pesos). */
  bet: number;
  patternIds: PatternId[];
  /** Mostrar apodos divertidos de los números para quien canta. */
  showNicknames: boolean;
  /** normal: gana cualquiera de las figuras · progresivo: las figuras se juegan por etapas, en orden. */
  mode: GameMode;
  /** Bingo loco: la figura vale girada. */
  crazy: boolean;
  /** Comodín: los números que terminan igual que la primera balota cuentan como cantados. */
  wild: boolean;
  /** Tabla llena relámpago: premio especial si se llena antes de esta balota (0 = apagado). */
  quickLimit: number;
}

export type GameMode = 'normal' | 'progresivo';

export interface Claim {
  id: string;
  playerId: string;
  playerName: string;
  code: string;
  /** Cantidad de balotas reveladas al momento de cantar. */
  atBall: number;
  time: number;
}

export interface Winner {
  round: number;
  playerName: string;
  code: string;
  patternId: PatternId;
  ball: number;
  /** Ganó la tabla llena relámpago. */
  lightning?: boolean;
}

export interface PlayerInfo {
  id: string;
  name: string;
  code: string;
  connected: boolean;
}

/** Estado que reciben todos (jugadores y admin). No incluye secretos ni tablas ajenas. */
export interface PublicState {
  gameId: string;
  round: number;
  phase: Phase;
  config: GameConfig;
  /** Figuras con las que se gana AHORA (en progresivo, la de la etapa actual). */
  active: PatternId[];
  /** Etapa actual (modo progresivo), desde 0. */
  stage: number;
  drawn: number[];
  /** La tómbola está girando (hay una balota por revelar). */
  drawing: boolean;
  playerCount: number;
  pot: number;
  claims: { id: string; playerName: string }[];
  winners: Winner[];
  /** Último anuncio corto para todos ("¡Bingo falso!", etc.). */
  notice: { id: string; kind: 'info' | 'win' | 'false' | 'sleeping'; text: string } | null;
}

/** Estado extra solo para el admin. */
export interface AdminState {
  players: PlayerInfo[];
  /** Números que el admin ya marcó con el dedo en el tablero grande. */
  boardMarks: number[];
  pendingBall: number | null;
  claims: Claim[];
  joinUrl: string;
  baseUrlOptions: string[];
  baseUrl: string;
  /** El juego corre en internet con una dirección pública fija (por ejemplo en Render). */
  online: boolean;
}

/** Lo que un jugador sabe de sí mismo. */
export interface PlayerSelf {
  id: string;
  name: string;
  code: string;
  card: Card;
  round: number;
}

export interface VerifyResult {
  ok: boolean;
  error?: string;
  code?: string;
  playerName?: string;
  card?: Card;
  verdict?: Verdict;
  patternId?: PatternId;
  mask?: number;
  lateBy?: number;
  /** Balotas consideradas para la verificación (hasta el momento del canto, si lo hay). */
  drawnCount?: number;
}

export interface Ack<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

// ───────────── Eventos ─────────────

export interface ServerToClient {
  state: (s: PublicState) => void;
  admin: (s: AdminState) => void;
  self: (s: PlayerSelf | null) => void;
  /** El servidor sacó una balota (solo al admin, para la animación). */
  drawStart: (ball: number) => void;
}

export interface ClientToServer {
  'player:join': (p: { joinKey: string; name: string }, ack: (r: Ack<PlayerSelf>) => void) => void;
  'player:claim': (ack: (r: Ack) => void) => void;
  'player:changeCard': (ack: (r: Ack<PlayerSelf>) => void) => void;

  'admin:config': (c: Partial<GameConfig>, ack: (r: Ack) => void) => void;
  'admin:start': (ack: (r: Ack) => void) => void;
  'admin:draw': (ack: (r: Ack<number>) => void) => void;
  'admin:reveal': (ball: number, ack: (r: Ack) => void) => void;
  'admin:mark': (n: number) => void;
  'admin:verify': (p: { code: string; claimId?: string }, ack: (r: VerifyResult) => void) => void;
  'admin:resolve': (p: { claimId: string; accept: boolean }, ack: (r: Ack) => void) => void;
  'admin:continue': (p: { patternIds?: PatternId[] }, ack: (r: Ack) => void) => void;
  'admin:newRound': (p: { newCards: boolean }, ack: (r: Ack) => void) => void;
  'admin:newGame': (p: { keepPlayers: boolean }, ack: (r: Ack) => void) => void;
  'admin:kick': (playerId: string) => void;
  'admin:baseUrl': (url: string) => void;
}

/** Datos que el cliente envía al conectarse. */
export type HandshakeAuth = { role: 'player'; deviceId: string } | { role: 'admin'; token: string };

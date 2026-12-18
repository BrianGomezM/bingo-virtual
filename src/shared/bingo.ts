/**
 * Lógica pura del bingo de 75 balotas (sin dependencias de Node ni del navegador).
 * La comparten el servidor (autoridad) y el cliente (botón BINGO).
 *
 * Tabla: arreglo de 25 números en orden fila por fila (índice = fila * 5 + columna).
 * La casilla central (índice 12) es libre y vale 0.
 */

export const LETTERS = ['B', 'I', 'N', 'G', 'O'] as const;
export type Letter = (typeof LETTERS)[number];

export const TOTAL_BALLS = 75;
export const FREE_INDEX = 12;
export const FULL_MASK = (1 << 25) - 1;

export type Card = number[];

/** Letra de una balota (1–75). */
export function letterOf(n: number): Letter {
  return LETTERS[Math.min(4, Math.floor((n - 1) / 15))];
}

/** "B-7", "O-75"… */
export function ballLabel(n: number): string {
  return `${letterOf(n)}-${n}`;
}

// ───────────────────────── Generador pseudoaleatorio determinista ─────────────────────────

/** sfc32: rápido, buena calidad y reproducible a partir de 4 enteros de 32 bits. */
export function sfc32(a: number, b: number, c: number, d: number): () => number {
  return () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

/** Genera una tabla válida a partir de una semilla de 4 enteros de 32 bits. */
export function generateCard(seed: readonly [number, number, number, number]): Card {
  const rand = sfc32(...seed);
  for (let i = 0; i < 15; i++) rand(); // calentar el generador

  const card: Card = new Array(25).fill(0);
  for (let col = 0; col < 5; col++) {
    const pool = Array.from({ length: 15 }, (_, i) => col * 15 + i + 1);
    // Fisher–Yates parcial: tomamos 5 números distintos de la columna.
    for (let i = 0; i < 5; i++) {
      const j = i + Math.floor(rand() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (let row = 0; row < 5; row++) {
      card[row * 5 + col] = pool[row];
    }
  }
  card[FREE_INDEX] = 0;
  return card;
}

/** Comprueba que una tabla cumpla las reglas (útil en pruebas y como defensa). */
export function isValidCard(card: Card): boolean {
  if (card.length !== 25 || card[FREE_INDEX] !== 0) return false;
  const seen = new Set<number>();
  for (let i = 0; i < 25; i++) {
    if (i === FREE_INDEX) continue;
    const n = card[i];
    const col = i % 5;
    if (n < col * 15 + 1 || n > col * 15 + 15 || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

// ───────────────────────── Figuras ganadoras ─────────────────────────

export type PatternId =
  | 'linea'
  | 'horizontal'
  | 'vertical'
  | 'diagonal'
  | 'esquinas'
  | 'cuadrito'
  | 'marco'
  | 'equis'
  | 'cruz'
  | 'letraL'
  | 'letraT'
  | 'letraU'
  | 'dobleLinea'
  | 'llena';

export interface Pattern {
  id: PatternId;
  name: string;
  description: string;
  /** Formas posibles; se gana completando cualquiera. Cada una es una máscara de 25 bits. */
  masks: number[];
}

const bit = (row: number, col: number) => 1 << (row * 5 + col);
const cells = (list: [number, number][]) => list.reduce((m, [r, c]) => m | bit(r, c), 0);
const range5 = [0, 1, 2, 3, 4];

const ROWS = range5.map((r) => cells(range5.map((c) => [r, c])));
const COLS = range5.map((c) => cells(range5.map((r) => [r, c])));
const DIAG = [cells(range5.map((i) => [i, i])), cells(range5.map((i) => [i, 4 - i]))];
const LINES = [...ROWS, ...COLS, ...DIAG];

const DOUBLE_LINES: number[] = [];
for (let i = 0; i < LINES.length; i++) {
  for (let j = i + 1; j < LINES.length; j++) DOUBLE_LINES.push(LINES[i] | LINES[j]);
}

export const PATTERNS: Pattern[] = [
  { id: 'linea', name: 'Línea', description: 'Cualquier línea: horizontal, vertical o diagonal', masks: LINES },
  { id: 'horizontal', name: 'Línea horizontal', description: 'Una fila completa', masks: ROWS },
  { id: 'vertical', name: 'Línea vertical', description: 'Una columna completa', masks: COLS },
  { id: 'diagonal', name: 'Diagonal', description: 'Una de las dos diagonales', masks: DIAG },
  { id: 'esquinas', name: 'Cuatro esquinas', description: 'Las 4 esquinas de la tabla', masks: [cells([[0, 0], [0, 4], [4, 0], [4, 4]])] },
  {
    id: 'cuadrito',
    name: 'Cuadrito',
    description: 'El cuadro pequeño alrededor del centro',
    masks: [cells([[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [3, 3]])],
  },
  { id: 'marco', name: 'Marco', description: 'Todo el borde de la tabla', masks: [ROWS[0] | ROWS[4] | COLS[0] | COLS[4]] },
  { id: 'equis', name: 'La equis', description: 'Las dos diagonales', masks: [DIAG[0] | DIAG[1]] },
  { id: 'cruz', name: 'La cruz', description: 'La fila y la columna del centro', masks: [ROWS[2] | COLS[2]] },
  { id: 'letraL', name: 'Letra L', description: 'Primera columna y última fila', masks: [COLS[0] | ROWS[4]] },
  { id: 'letraT', name: 'Letra T', description: 'Primera fila y columna del centro', masks: [ROWS[0] | COLS[2]] },
  { id: 'letraU', name: 'Letra U', description: 'Primera y última columna, y última fila', masks: [COLS[0] | COLS[4] | ROWS[4]] },
  { id: 'dobleLinea', name: 'Doble línea', description: 'Dos líneas cualesquiera', masks: DOUBLE_LINES },
  { id: 'llena', name: 'Tabla llena', description: '¡Todas las casillas!', masks: [FULL_MASK] },
];

export const PATTERN_BY_ID: Record<PatternId, Pattern> = Object.fromEntries(
  PATTERNS.map((p) => [p.id, p]),
) as Record<PatternId, Pattern>;

export function isPatternId(id: unknown): id is PatternId {
  return typeof id === 'string' && id in PATTERN_BY_ID;
}

/** Máscara de "ejemplo" para dibujar una figura en miniatura. */
export function previewMask(id: PatternId): number {
  const p = PATTERN_BY_ID[id];
  if (id === 'linea' || id === 'horizontal') return ROWS[2];
  if (id === 'vertical') return COLS[1];
  if (id === 'dobleLinea') return ROWS[0] | ROWS[4];
  return p.masks[0];
}

// ───────────────────────── Evaluación ─────────────────────────

/** Máscara de casillas marcadas según las balotas cantadas (el centro siempre cuenta). */
export function maskFromCalled(card: Card, called: ReadonlySet<number>): number {
  let mask = 1 << FREE_INDEX;
  for (let i = 0; i < 25; i++) if (called.has(card[i])) mask |= 1 << i;
  return mask;
}

/**
 * Máscara efectiva de un jugador: solo cuentan las casillas que marcó Y cuyo número ya salió.
 * Así el botón BINGO no se enciende si alguien marca de más.
 */
export function effectiveMask(card: Card, marked: ReadonlySet<number>, called: ReadonlySet<number>): number {
  let mask = 1 << FREE_INDEX;
  for (const i of marked) {
    if (i >= 0 && i < 25 && i !== FREE_INDEX && called.has(card[i])) mask |= 1 << i;
  }
  return mask;
}

export interface PatternWin {
  patternId: PatternId;
  mask: number;
  /** Posición (0-based) en la lista de balotas con la que se completó la forma. */
  completedAt: number;
}

/** Todas las formas completadas por la tabla con las balotas dadas (en orden). */
export function findWins(card: Card, drawn: readonly number[], patternIds: readonly PatternId[]): PatternWin[] {
  const order = new Map<number, number>();
  drawn.forEach((n, i) => order.set(n, i));
  const wins: PatternWin[] = [];
  for (const id of patternIds) {
    for (const mask of PATTERN_BY_ID[id].masks) {
      let completedAt = -1;
      let ok = true;
      for (let i = 0; i < 25 && ok; i++) {
        if (!(mask & (1 << i)) || i === FREE_INDEX) continue;
        const pos = order.get(card[i]);
        if (pos === undefined) ok = false;
        else if (pos > completedAt) completedAt = pos;
      }
      if (ok && completedAt >= 0) wins.push({ patternId: id, mask, completedAt });
    }
  }
  return wins;
}

export type Verdict = 'valid' | 'sleeping' | 'none';

export interface Evaluation {
  verdict: Verdict;
  /** Forma ganadora a resaltar (la válida si existe; si no, la primera que se durmió). */
  win: PatternWin | null;
  /** Balotas que salieron después de completar (solo si se durmió). */
  lateBy: number;
}

/**
 * Regla estricta: el canto es válido solo si alguna figura se completó con la ÚLTIMA balota.
 * Si la completó antes y ya salieron más balotas, "se durmió".
 */
export function evaluateCard(card: Card, drawn: readonly number[], patternIds: readonly PatternId[]): Evaluation {
  const wins = findWins(card, drawn, patternIds);
  if (wins.length === 0) return { verdict: 'none', win: null, lateBy: 0 };
  const last = drawn.length - 1;
  const valid = wins.find((w) => w.completedAt === last);
  if (valid) return { verdict: 'valid', win: valid, lateBy: 0 };
  const latest = wins.reduce((a, b) => (b.completedAt > a.completedAt ? b : a));
  return { verdict: 'sleeping', win: latest, lateBy: last - latest.completedAt };
}

/** ¿Debe encenderse el botón BINGO? Usa solo las marcas del jugador que coinciden con balotas reales. */
export function canClaim(
  card: Card,
  marked: ReadonlySet<number>,
  drawn: readonly number[],
  patternIds: readonly PatternId[],
): boolean {
  if (drawn.length === 0) return false;
  const called = new Set(drawn);
  const eff = effectiveMask(card, marked, called);
  const last = drawn[drawn.length - 1];
  const lastIndex = card.indexOf(last);
  // La última balota debe estar en la tabla, marcada, y completar una figura.
  if (lastIndex < 0 || !(eff & (1 << lastIndex))) return false;
  for (const id of patternIds) {
    for (const mask of PATTERN_BY_ID[id].masks) {
      if ((eff & mask) === mask && mask & (1 << lastIndex)) return true;
    }
  }
  return false;
}

// ───────────────────────── Códigos de tabla ─────────────────────────

/** Base32 de Crockford: sin I, L, O, U para evitar confusiones al dictarlo. */
export const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Normaliza lo que escribe el admin: mayúsculas, O→0, I/L→1, sin espacios ni guiones extra. */
export function normalizeCode(input: string): string {
  const clean = input
    .toUpperCase()
    .replace(/[OØ]/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');
  if (clean.length < 3) return clean;
  return `${clean.slice(0, -4)}-${clean.slice(-4)}`;
}

/** Barajado imparcial (Fisher–Yates) con la fuente aleatoria indicada. */
export function shuffle<T>(items: readonly T[], randomInt: (maxExclusive: number) => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

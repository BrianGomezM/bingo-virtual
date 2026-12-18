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
  // Clásicas
  | 'linea'
  | 'horizontal'
  | 'vertical'
  | 'diagonal'
  | 'dobleLinea'
  | 'esquinas'
  | 'sello'
  | 'pozo'
  | 'cuadrito'
  | 'marco'
  | 'sandwich'
  | 'llena'
  // Figuras
  | 'equis'
  | 'cruz'
  | 'cruzPequena'
  | 'rombo'
  | 'diamante'
  | 'cometa'
  | 'avion'
  | 'arbol'
  | 'campana'
  | 'corazon'
  | 'reloj'
  | 'piramide'
  | 'flecha'
  | 'escalera'
  | 'sombrero'
  | 'bruja'
  | 'copa'
  // Letras
  | 'letraL'
  | 'letraT'
  | 'letraU'
  | 'letraH'
  | 'letraE'
  | 'letraC'
  | 'letraZ'
  | 'letraN'
  | 'letraY';

export type PatternGroup = 'clasicas' | 'figuras' | 'letras';

export const PATTERN_GROUPS: { id: PatternGroup; name: string }[] = [
  { id: 'clasicas', name: 'Clásicas' },
  { id: 'figuras', name: 'Figuras' },
  { id: 'letras', name: 'Letras' },
];

export interface Pattern {
  id: PatternId;
  name: string;
  description: string;
  group: PatternGroup;
  /** Formas posibles; se gana completando cualquiera. Cada una es una máscara de 25 bits. */
  masks: number[];
}

const bit = (row: number, col: number) => 1 << (row * 5 + col);
const cells = (list: [number, number][]) => list.reduce((m, [r, c]) => m | bit(r, c), 0);
const range5 = [0, 1, 2, 3, 4];

/** Figura dibujada: 5 filas de 5 caracteres, 'X' = casilla requerida. */
export function grid(rows: readonly string[]): number {
  if (rows.length !== 5 || rows.some((r) => r.length !== 5)) throw new Error('La figura debe ser de 5×5');
  let m = 0;
  rows.forEach((row, r) => [...row].forEach((ch, c) => (m |= ch === 'X' ? bit(r, c) : 0)));
  return m;
}

/** Gira una figura 90° a la derecha: nuevo[r][c] = viejo[4-c][r]. */
export function rotate90(mask: number): number {
  let out = 0;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (mask & bit(4 - c, r)) out |= bit(r, c);
  return out;
}

/** Espejo horizontal (izquierda ↔ derecha). */
export function mirror(mask: number): number {
  let out = 0;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (mask & bit(r, 4 - c)) out |= bit(r, c);
  return out;
}

/** La figura en sus 4 giros, sin repetidos. */
export function rotations(mask: number): number[] {
  const out = [mask];
  for (let i = 0; i < 3; i++) out.push(rotate90(out[out.length - 1]));
  return [...new Set(out)];
}

const ROWS = range5.map((r) => cells(range5.map((c) => [r, c])));
const COLS = range5.map((c) => cells(range5.map((r) => [r, c])));
const DIAG = [cells(range5.map((i) => [i, i])), cells(range5.map((i) => [i, 4 - i]))];
const LINES = [...ROWS, ...COLS, ...DIAG];

const DOUBLE_LINES: number[] = [];
for (let i = 0; i < LINES.length; i++) {
  for (let j = i + 1; j < LINES.length; j++) DOUBLE_LINES.push(LINES[i] | LINES[j]);
}

/** Cuadros de 2×2 en cualquier lugar de la tabla (16 posiciones). */
const SQUARES_2X2: number[] = [];
for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) SQUARES_2X2.push(cells([[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]]));

const P = (id: PatternId, name: string, group: PatternGroup, description: string, masks: number[]): Pattern => ({
  id,
  name,
  group,
  description,
  masks,
});

export const PATTERNS: Pattern[] = [
  // ── Clásicas
  P('linea', 'Línea', 'clasicas', 'Cualquier línea: horizontal, vertical o diagonal', LINES),
  P('horizontal', 'Línea horizontal', 'clasicas', 'Una fila completa', ROWS),
  P('vertical', 'Línea vertical', 'clasicas', 'Una columna completa', COLS),
  P('diagonal', 'Diagonal', 'clasicas', 'Una de las dos diagonales', DIAG),
  P('dobleLinea', 'Doble línea', 'clasicas', 'Dos líneas cualesquiera', DOUBLE_LINES),
  P('esquinas', 'Cuatro esquinas', 'clasicas', 'Las 4 esquinas de la tabla', [cells([[0, 0], [0, 4], [4, 0], [4, 4]])]),
  P('sello', 'Sello', 'clasicas', 'Un cuadro de 2×2 en cualquier esquina', rotations(grid(['XX...', 'XX...', '.....', '.....', '.....']))),
  P('pozo', 'Pozo', 'clasicas', 'Un cuadro de 2×2 en cualquier lugar', SQUARES_2X2),
  P('cuadrito', 'Cuadrito', 'clasicas', 'El cuadro pequeño alrededor del centro', [grid(['.....', '.XXX.', '.X.X.', '.XXX.', '.....'])]),
  P('marco', 'Marco', 'clasicas', 'Todo el borde de la tabla', [ROWS[0] | ROWS[4] | COLS[0] | COLS[4]]),
  P('sandwich', 'Sándwich', 'clasicas', 'La primera y la última fila', [ROWS[0] | ROWS[4]]),
  P('llena', 'Tabla llena', 'clasicas', '¡Todas las casillas!', [FULL_MASK]),
  // ── Figuras
  P('equis', 'La equis', 'figuras', 'Las dos diagonales', [DIAG[0] | DIAG[1]]),
  P('cruz', 'La cruz', 'figuras', 'La fila y la columna del centro', [ROWS[2] | COLS[2]]),
  P('cruzPequena', 'Cruz pequeña', 'figuras', 'Una crucecita alrededor del centro', [grid(['.....', '..X..', '.XXX.', '..X..', '.....'])]),
  P('rombo', 'Rombo', 'figuras', 'El contorno de un diamante', [grid(['..X..', '.X.X.', 'X.X.X', '.X.X.', '..X..'])]),
  P('diamante', 'Diamante', 'figuras', 'Un diamante relleno', [grid(['..X..', '.XXX.', 'XXXXX', '.XXX.', '..X..'])]),
  P('cometa', 'Cometa', 'figuras', 'Un sello en una esquina con su cola en diagonal', rotations(grid(['XX...', 'XX...', '..X..', '...X.', '....X']))),
  P('avion', 'Avión', 'figuras', 'Un avión con alas y cola', [grid(['...X.', 'X..X.', 'XXXXX', 'X..X.', '...X.'])]),
  P('arbol', 'Árbol de Navidad', 'figuras', '¡El arbolito con su base!', [grid(['..X..', '.XXX.', 'XXXXX', '..X..', '.XXX.'])]),
  P('campana', 'Campana', 'figuras', 'Una campana navideña', [grid(['..X..', '.XXX.', '.XXX.', 'XXXXX', '..X..'])]),
  P('corazon', 'Corazón', 'figuras', 'Un corazón', [grid(['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'])]),
  P('reloj', 'Reloj de arena', 'figuras', 'Arriba y abajo llenos, unidos por el centro', [grid(['XXXXX', '.X.X.', '..X..', '.X.X.', 'XXXXX'])]),
  P('piramide', 'Pirámide', 'figuras', 'Una pirámide desde abajo', [grid(['.....', '.....', '..X..', '.XXX.', 'XXXXX'])]),
  P('flecha', 'Flecha', 'figuras', 'Una flecha que apunta a una esquina', rotations(grid(['XXX..', 'XX...', 'X.X..', '...X.', '....X']))),
  P('escalera', 'Escalera', 'figuras', 'Escalones de una esquina a la otra', [...new Set([grid(['X....', 'XX...', '.XX..', '..XX.', '...XX']), mirror(grid(['X....', 'XX...', '.XX..', '..XX.', '...XX']))])]),
  P('sombrero', 'Sombrero de copa', 'figuras', 'Un sombrero elegante', [grid(['.....', '.XXX.', '.XXX.', '.XXX.', 'XXXXX'])]),
  P('bruja', 'Sombrero de bruja', 'figuras', 'Un sombrero puntiagudo', [grid(['..X..', '..X..', '.XXX.', '.XXX.', 'XXXXX'])]),
  P('copa', 'Copa', 'figuras', 'Una copa para brindar', [grid(['XXXXX', '.XXX.', '..X..', '..X..', '.XXX.'])]),
  // ── Letras
  P('letraL', 'Letra L', 'letras', 'Primera columna y última fila', [COLS[0] | ROWS[4]]),
  P('letraT', 'Letra T', 'letras', 'Primera fila y columna del centro', [ROWS[0] | COLS[2]]),
  P('letraU', 'Letra U', 'letras', 'Primera y última columna, y última fila', [COLS[0] | COLS[4] | ROWS[4]]),
  P('letraH', 'Letra H', 'letras', 'Dos columnas de los lados unidas por el centro', [grid(['X...X', 'X...X', 'XXXXX', 'X...X', 'X...X'])]),
  P('letraE', 'Letra E', 'letras', 'La letra E', [grid(['XXXXX', 'X....', 'XXXXX', 'X....', 'XXXXX'])]),
  P('letraC', 'Letra C', 'letras', 'La letra C', [grid(['XXXXX', 'X....', 'X....', 'X....', 'XXXXX'])]),
  P('letraZ', 'Letra Z', 'letras', 'La letra Z', [grid(['XXXXX', '...X.', '..X..', '.X...', 'XXXXX'])]),
  P('letraN', 'Letra N', 'letras', 'La letra N', [grid(['X...X', 'XX..X', 'X.X.X', 'X..XX', 'X...X'])]),
  P('letraY', 'Letra Y', 'letras', 'La letra Y', [grid(['X...X', '.X.X.', '..X..', '..X..', '..X..'])]),
];

export const PATTERN_BY_ID: Record<PatternId, Pattern> = Object.fromEntries(
  PATTERNS.map((p) => [p.id, p]),
) as Record<PatternId, Pattern>;

export function isPatternId(id: unknown): id is PatternId {
  return typeof id === 'string' && Object.hasOwn(PATTERN_BY_ID, id);
}

/** Máscara de "ejemplo" para dibujar una figura en miniatura. */
export function previewMask(id: PatternId): number {
  const p = PATTERN_BY_ID[id];
  if (id === 'linea' || id === 'horizontal') return ROWS[2];
  if (id === 'vertical') return COLS[1];
  if (id === 'dobleLinea') return ROWS[0] | ROWS[4];
  if (id === 'pozo') return SQUARES_2X2[5];
  return p.masks[0];
}

const maskCache = new Map<string, number[]>();

/** Formas válidas de una figura. En modo "loco" vale en cualquiera de sus 4 giros. */
export function masksFor(id: PatternId, crazy = false): number[] {
  const key = `${id}:${crazy}`;
  let masks = maskCache.get(key);
  if (!masks) {
    const base = PATTERN_BY_ID[id].masks;
    masks = crazy ? [...new Set(base.flatMap(rotations))] : base;
    maskCache.set(key, masks);
  }
  return masks;
}

// ───────────────────────── Reglas de la jugada ─────────────────────────

export interface Rules {
  /** Figuras con las que se gana ahora. */
  patternIds: readonly PatternId[];
  /** Bingo loco: la figura vale girada. */
  crazy?: boolean;
  /** Comodín: los números que terminan igual que la primera balota cuentan como cantados. */
  wild?: boolean;
}

export type RulesInput = Rules | readonly PatternId[];

const toRules = (r: RulesInput): Rules => (Array.isArray(r) ? { patternIds: r as readonly PatternId[] } : (r as Rules));

/** Dígito comodín (el último dígito de la primera balota), o null si aún no sale. */
export function wildDigit(drawn: readonly number[]): number | null {
  return drawn.length ? drawn[0] % 10 : null;
}

/** Números comodín (cuentan como cantados desde la primera balota). */
export function wildNumbers(drawn: readonly number[]): number[] {
  const d = wildDigit(drawn);
  if (d === null) return [];
  return Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).filter((n) => n % 10 === d);
}

/** Posición en que cada número quedó "cantado" (los comodines, con la primera balota). */
function calledOrder(drawn: readonly number[], wild?: boolean): Map<number, number> {
  const order = new Map<number, number>();
  if (wild) for (const n of wildNumbers(drawn)) order.set(n, 0);
  drawn.forEach((n, i) => {
    if (!order.has(n)) order.set(n, i);
  });
  return order;
}

/** Números que cuentan como cantados (balotas + comodines). */
export function calledSet(drawn: readonly number[], wild?: boolean): Set<number> {
  return new Set(calledOrder(drawn, wild).keys());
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
export function findWins(card: Card, drawn: readonly number[], rulesInput: RulesInput): PatternWin[] {
  const rules = toRules(rulesInput);
  const order = calledOrder(drawn, rules.wild);
  const wins: PatternWin[] = [];
  for (const id of rules.patternIds) {
    for (const mask of masksFor(id, rules.crazy)) {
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
export function evaluateCard(card: Card, drawn: readonly number[], rules: RulesInput): Evaluation {
  const wins = findWins(card, drawn, rules);
  if (wins.length === 0) return { verdict: 'none', win: null, lateBy: 0 };
  const last = drawn.length - 1;
  const valid = wins.find((w) => w.completedAt === last);
  if (valid) return { verdict: 'valid', win: valid, lateBy: 0 };
  const latest = wins.reduce((a, b) => (b.completedAt > a.completedAt ? b : a));
  return { verdict: 'sleeping', win: latest, lateBy: last - latest.completedAt };
}

/** ¿Debe encenderse el botón BINGO? Usa solo las marcas del jugador que coinciden con balotas reales. */
export function canClaim(card: Card, marked: ReadonlySet<number>, drawn: readonly number[], rulesInput: RulesInput): boolean {
  if (drawn.length === 0) return false;
  const rules = toRules(rulesInput);
  const eff = effectiveMask(card, marked, calledSet(drawn, rules.wild));
  // Solo cuentan las figuras que se completan justo ahora (regla estricta).
  const last = drawn.length - 1;
  const order = calledOrder(drawn, rules.wild);
  for (const id of rules.patternIds) {
    for (const mask of masksFor(id, rules.crazy)) {
      if ((eff & mask) !== mask) continue;
      for (let i = 0; i < 25; i++) {
        if (mask & (1 << i) && i !== FREE_INDEX && order.get(card[i]) === last) return true;
      }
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

import { createHmac, randomBytes } from 'node:crypto';
import { CODE_ALPHABET, generateCard, normalizeCode, type Card } from '../shared/bingo.ts';

/** Clave secreta nueva (por partida o por "tablas nuevas"). Nunca sale del servidor. */
export function newSecret(): string {
  return randomBytes(24).toString('base64url');
}

function digest(secret: string, index: number): Buffer {
  return createHmac('sha256', secret).update(`tabla:${index}`).digest();
}

/** Etiqueta de 4 caracteres (20 bits) que impide inventar códigos. */
function tagFor(h: Buffer): string {
  const bits = h.readUInt32BE(16) >>> 12; // 20 bits
  let tag = '';
  for (let i = 3; i >= 0; i--) tag += CODE_ALPHABET[(bits >>> (i * 5)) & 31];
  return tag;
}

export function codeFor(secret: string, index: number): string {
  return `${String(index).padStart(2, '0')}-${tagFor(digest(secret, index))}`;
}

export function cardFor(secret: string, index: number): Card {
  const h = digest(secret, index);
  return generateCard([h.readUInt32LE(0), h.readUInt32LE(4), h.readUInt32LE(8), h.readUInt32LE(12)]);
}

/** Devuelve el número de tabla si el código es auténtico; si no, null. */
export function indexFromCode(secret: string, input: string): number | null {
  const code = normalizeCode(input);
  const m = /^(\d{1,4})-([0-9A-Z]{4})$/.exec(code);
  if (!m) return null;
  const index = Number(m[1]);
  return codeFor(secret, index) === `${String(index).padStart(2, '0')}-${m[2]}` ? index : null;
}

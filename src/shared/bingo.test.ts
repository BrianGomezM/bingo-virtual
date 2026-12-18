import { describe, expect, it } from 'vitest';
import {
  PATTERNS,
  PATTERN_BY_ID,
  canClaim,
  evaluateCard,
  findWins,
  generateCard,
  isValidCard,
  letterOf,
  normalizeCode,
  shuffle,
  type Card,
} from './bingo.ts';

/** Tabla fija para pruebas legibles (columnas B I N G O). */
const CARD: Card = [
  1, 16, 31, 46, 61,
  2, 17, 32, 47, 62,
  3, 18, 0, 48, 63,
  4, 19, 34, 49, 64,
  5, 20, 35, 50, 65,
];

const at = (r: number, c: number) => CARD[r * 5 + c];

describe('letras y tablas', () => {
  it('asigna la letra correcta a cada balota', () => {
    expect([1, 15, 16, 30, 31, 45, 46, 60, 61, 75].map(letterOf)).toEqual(
      ['B', 'B', 'I', 'I', 'N', 'N', 'G', 'G', 'O', 'O'],
    );
  });

  it('genera tablas válidas y deterministas', () => {
    const seed: [number, number, number, number] = [1, 2, 3, 4];
    const a = generateCard(seed);
    expect(isValidCard(a)).toBe(true);
    expect(generateCard(seed)).toEqual(a);
    expect(generateCard([1, 2, 3, 5])).not.toEqual(a);
  });

  it('genera 2000 tablas distintas y todas válidas', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const card = generateCard([i, i * 7919, i ^ 0xabcdef, 42]);
      expect(isValidCard(card)).toBe(true);
      seen.add(card.join(','));
    }
    expect(seen.size).toBe(2000);
  });

  it('detecta tablas inválidas', () => {
    expect(isValidCard(CARD)).toBe(true);
    const bad = [...CARD];
    bad[0] = 16; // número de la I en la columna B
    expect(isValidCard(bad)).toBe(false);
  });
});

describe('figuras', () => {
  it('todas las figuras tienen máscaras de 25 bits no vacías', () => {
    for (const p of PATTERNS) {
      expect(p.masks.length).toBeGreaterThan(0);
      for (const m of p.masks) expect(m > 0 && m < 1 << 25).toBe(true);
    }
    expect(PATTERN_BY_ID.linea.masks).toHaveLength(12);
    expect(PATTERN_BY_ID.dobleLinea.masks).toHaveLength(66);
  });

  it('la línea del centro se completa con 4 balotas (centro libre)', () => {
    const drawn = [at(2, 0), at(2, 1), at(2, 3), at(2, 4)];
    const wins = findWins(CARD, drawn, ['horizontal']);
    expect(wins).toHaveLength(1);
    expect(wins[0].completedAt).toBe(3);
  });

  it('cuatro esquinas', () => {
    const drawn = [at(0, 0), at(0, 4), at(4, 0), 70, at(4, 4)];
    expect(evaluateCard(CARD, drawn, ['esquinas']).verdict).toBe('valid');
  });

  it('cuadrito: anillo interior sin el centro', () => {
    const ring = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [3, 3]].map(([r, c]) => at(r, c));
    expect(evaluateCard(CARD, ring, ['cuadrito']).verdict).toBe('valid');
    expect(evaluateCard(CARD, ring.slice(0, 7), ['cuadrito']).verdict).toBe('none');
  });

  it('tabla llena', () => {
    const all = CARD.filter((n) => n !== 0);
    expect(evaluateCard(CARD, all, ['llena']).verdict).toBe('valid');
    expect(evaluateCard(CARD, all.slice(1), ['llena']).verdict).toBe('none');
  });
});

describe('regla estricta: se durmió', () => {
  const line = [at(0, 0), at(0, 1), at(0, 2), at(0, 3), at(0, 4)];

  it('válido si completa con la última balota', () => {
    const r = evaluateCard(CARD, [70, ...line], ['linea']);
    expect(r.verdict).toBe('valid');
  });

  it('se durmió si ya salió otra balota después', () => {
    const r = evaluateCard(CARD, [...line, 70, 71], ['linea']);
    expect(r.verdict).toBe('sleeping');
    expect(r.lateBy).toBe(2);
  });

  it('puede cantar de nuevo si una balota nueva le completa otra figura', () => {
    const second = [at(4, 0), at(4, 1), at(4, 2), at(4, 3)];
    const r = evaluateCard(CARD, [...line, 70, ...second, at(4, 4)], ['linea']);
    expect(r.verdict).toBe('valid');
  });

  it('nada si no tiene figura', () => {
    expect(evaluateCard(CARD, [70, 71, 72], ['linea']).verdict).toBe('none');
    expect(evaluateCard(CARD, [], ['linea']).verdict).toBe('none');
  });
});

describe('botón BINGO (canClaim)', () => {
  const line = [at(0, 0), at(0, 1), at(0, 2), at(0, 3), at(0, 4)];
  const idx = (r: number, c: number) => r * 5 + c;
  const allTopRow = new Set([0, 1, 2, 3, 4].map((c) => idx(0, c)));

  it('se enciende si marcó la figura y la última balota la completa', () => {
    expect(canClaim(CARD, allTopRow, line, ['linea'])).toBe(true);
  });

  it('no se enciende si no marcó todo', () => {
    expect(canClaim(CARD, new Set([0, 1, 2, 3]), line, ['linea'])).toBe(false);
  });

  it('no cuenta marcas de números que no han salido', () => {
    expect(canClaim(CARD, allTopRow, line.slice(0, 4), ['linea'])).toBe(false);
  });

  it('se apaga cuando sale otra balota (se durmió)', () => {
    expect(canClaim(CARD, allTopRow, [...line, 70], ['linea'])).toBe(false);
  });
});

describe('utilidades', () => {
  it('normaliza códigos dictados con errores comunes', () => {
    expect(normalizeCode(' 07-k3qx ')).toBe('07-K3QX');
    expect(normalizeCode('o7k3qx')).toBe('07-K3QX');
    expect(normalizeCode('12 ab1l')).toBe('12-AB11');
  });

  it('shuffle conserva los elementos', () => {
    const nums = Array.from({ length: 75 }, (_, i) => i + 1);
    const out = shuffle(nums, (max) => Math.floor(Math.random() * max));
    expect([...out].sort((a, b) => a - b)).toEqual(nums);
  });
});

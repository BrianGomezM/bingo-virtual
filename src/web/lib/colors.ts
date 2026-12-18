import { letterOf, type Letter } from '../../shared/bingo.ts';

/** Un color por letra. Siempre se acompaña del texto: nunca depende solo del color. */
export const LETTER_COLORS: Record<Letter, { base: string; light: string; dark: string }> = {
  B: { base: '#2f7cf6', light: '#8bb8ff', dark: '#1745a8' },
  I: { base: '#ef4444', light: '#ff9a9a', dark: '#a51d1d' },
  N: { base: '#a855f7', light: '#d6a8ff', dark: '#6b21a8' },
  G: { base: '#16b364', light: '#7ee2ad', dark: '#0b6e3c' },
  O: { base: '#f59e0b', light: '#ffd27a', dark: '#a35f00' },
};

export const colorOf = (n: number) => LETTER_COLORS[letterOf(n)];

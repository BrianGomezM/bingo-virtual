import { motion } from 'motion/react';
import { FREE_INDEX, LETTERS, type Card } from '../../shared/bingo.ts';
import { LETTER_COLORS } from '../lib/colors.ts';

interface Props {
  card: Card;
  /** Casillas marcadas (índices 0–24). */
  marked?: ReadonlySet<number>;
  /** Balotas que ya salieron (para el modo verificación). */
  drawn?: ReadonlySet<number>;
  /** Máscara a resaltar en dorado (figura ganadora). */
  highlight?: number;
  onToggle?: (index: number) => void;
  /** player: el jugador marca; verify: el admin revisa contra lo cantado. */
  variant?: 'player' | 'verify';
  disabled?: boolean;
  className?: string;
}

export function CardGrid({ card, marked, drawn, highlight = 0, onToggle, variant = 'player', disabled, className = '' }: Props) {
  return (
    <div className={`glass rounded-3xl p-2 sm:p-3 ${className}`}>
      <div className="mb-1.5 grid grid-cols-5 gap-1.5 sm:gap-2">
        {LETTERS.map((l) => (
          <div
            key={l}
            className="font-display grid place-items-center rounded-xl py-1 text-white"
            style={{
              fontSize: 'calc(1.5rem * var(--text-scale))',
              background: `linear-gradient(180deg, ${LETTER_COLORS[l].base}, ${LETTER_COLORS[l].dark})`,
              textShadow: '0 2px 0 #0004',
            }}
          >
            {l}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {card.map((n, i) => {
          const col = LETTERS[i % 5];
          const color = LETTER_COLORS[col];
          const isFree = i === FREE_INDEX;
          const isCalled = isFree || (drawn?.has(n) ?? false);
          const isMarked = isFree || (variant === 'player' ? (marked?.has(i) ?? false) : isCalled);
          const isHi = !!(highlight & (1 << i));
          return (
            <button
              key={i}
              type="button"
              disabled={disabled || isFree || !onToggle}
              onClick={() => onToggle?.(i)}
              className="relative aspect-square overflow-hidden rounded-2xl bg-white text-slate-900 shadow-[inset_0_-4px_0_#0000001f] transition-transform active:scale-95 disabled:cursor-default"
              style={{
                outline: isHi ? '3px solid #fbbf24' : undefined,
                outlineOffset: isHi ? '-1px' : undefined,
                boxShadow: isHi ? '0 0 18px #fbbf24aa, inset 0 -4px 0 #0000001f' : undefined,
                opacity: variant === 'verify' && !isCalled ? 0.55 : 1,
              }}
              aria-pressed={isMarked}
              aria-label={isFree ? 'Casilla libre' : `${col} ${n}`}
            >
              {isFree ? (
                <span className="grid h-full place-items-center text-[calc(1.6rem*var(--text-scale))]">⭐</span>
              ) : (
                <span
                  className="font-display relative z-10 grid h-full place-items-center"
                  style={{ fontSize: 'calc(clamp(1.1rem, 6.2vw, 2.3rem) * var(--text-scale))' }}
                >
                  {n}
                </span>
              )}
              {/* Sello (marcador) */}
              {!isFree && isMarked && (
                <motion.span
                  initial={{ scale: 1.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                  className="pointer-events-none absolute inset-[9%] rounded-full"
                  style={{
                    background: `radial-gradient(circle at 35% 30%, ${color.light}dd, ${color.base}cc 55%, ${color.dark}cc)`,
                    mixBlendMode: 'multiply',
                  }}
                />
              )}
              {variant === 'verify' && !isFree && marked?.has(i) && !isCalled && (
                <span className="absolute top-0.5 right-1 text-xs text-red-600">✕</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { LETTERS } from '../../shared/bingo.ts';
import type { AdminState, PublicState } from '../../shared/protocol.ts';
import { LETTER_COLORS } from '../lib/colors.ts';
import { getSocket } from '../lib/socket.ts';

/**
 * Tablero grande de 75 números. El admin marca con el dedo cada balota que sale
 * (las que salieron y aún no marca laten en dorado).
 */
export function Board({ state, admin }: { state: PublicState; admin: AdminState }) {
  const drawn = new Set(state.drawn);
  const marks = new Set(admin.boardMarks);
  const last = state.drawn.at(-1);
  const pendingToMark = state.drawn.filter((n) => !marks.has(n)).length;

  const cell = (n: number) => {
    const isDrawn = drawn.has(n);
    const isMarked = marks.has(n);
    const c = LETTER_COLORS[LETTERS[Math.floor((n - 1) / 15)]];
    return (
      <button
        key={n}
        type="button"
        disabled={!isDrawn}
        onClick={() => getSocket().emit('admin:mark', n)}
        className={`font-display relative grid aspect-square place-items-center rounded-lg transition-all duration-300 ${
          isMarked ? 'text-white' : isDrawn ? 'pending-mark bg-amber-300/25 text-amber-100 ring-2 ring-amber-300' : 'bg-white/5 text-white/30'
        } ${n === last && isMarked ? 'scale-110' : ''}`}
        style={
          isMarked
            ? {
                background: `radial-gradient(circle at 35% 30%, ${c.light}, ${c.base} 50%, ${c.dark})`,
                boxShadow: n === last ? `0 0 18px ${c.base}` : `0 2px 8px -2px ${c.base}99`,
              }
            : undefined
        }
        aria-label={`${n}${isMarked ? ' marcado' : isDrawn ? ' salió, toca para marcar' : ''}`}
      >
        {n}
      </button>
    );
  };

  return (
    <section className="glass rounded-3xl p-3 sm:p-4" style={{ containerType: 'inline-size' }}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Tablero</h3>
        {pendingToMark > 0 ? (
          <span className="animate-pulse rounded-full bg-amber-400/20 px-3 py-1 text-sm text-amber-200">
            👆 Toca {pendingToMark === 1 ? 'el número que salió' : `los ${pendingToMark} números que salieron`}
          </span>
        ) : (
          <span className="text-sm text-violet-200/60">{state.drawn.length} balotas</span>
        )}
      </div>

      {/* Horizontal (pantallas anchas): una fila por letra */}
      <div className="hidden gap-1.5 sm:grid" style={{ gridTemplateColumns: 'auto repeat(15, minmax(0, 1fr))', fontSize: 'clamp(0.7rem, 2.9cqw, 1.5rem)' }}>
        {LETTERS.map((l, row) => (
          <Row key={l} letter={l}>
            {Array.from({ length: 15 }, (_, i) => cell(row * 15 + i + 1))}
          </Row>
        ))}
      </div>

      {/* Vertical (celulares): una columna por letra */}
      <div className="grid grid-cols-5 gap-1.5 sm:hidden" style={{ fontSize: 'clamp(0.9rem, 6cqw, 1.5rem)' }}>
        {LETTERS.map((l) => (
          <div
            key={l}
            className="font-display grid place-items-center rounded-lg py-1 text-xl"
            style={{ background: `linear-gradient(180deg, ${LETTER_COLORS[l].base}, ${LETTER_COLORS[l].dark})` }}
          >
            {l}
          </div>
        ))}
        {Array.from({ length: 15 }, (_, r) => LETTERS.map((_, c) => cell(c * 15 + r + 1)))}
      </div>
    </section>
  );
}

function Row({ letter, children }: { letter: (typeof LETTERS)[number]; children: React.ReactNode }) {
  const c = LETTER_COLORS[letter];
  return (
    <>
      <div
        className="font-display grid aspect-square w-[clamp(1.6rem,5.2cqw,2.8rem)] place-items-center rounded-lg text-[clamp(0.9rem,3.2cqw,1.7rem)]"
        style={{ background: `linear-gradient(180deg, ${c.base}, ${c.dark})` }}
      >
        {letter}
      </div>
      {children}
    </>
  );
}

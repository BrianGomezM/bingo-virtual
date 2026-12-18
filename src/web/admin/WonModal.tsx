import { motion } from 'motion/react';
import { useState } from 'react';
import { PATTERNS, PATTERN_BY_ID, type PatternId } from '../../shared/bingo.ts';
import type { PublicState } from '../../shared/protocol.ts';
import { PatternMini } from '../components/PatternMini.tsx';
import { call } from '../lib/socket.ts';

/** Ganador confirmado: celebrar y decidir qué sigue. */
export function WonModal({ state }: { state: PublicState }) {
  const [next, setNext] = useState<PatternId[]>(['llena']);
  const [error, setError] = useState<string | null>(null);
  const money = (n: number) => `$${n.toLocaleString('es-CO')}`;
  const share = state.winners.length > 0 ? Math.floor(state.pot / state.winners.length) : 0;

  const run = async (event: 'admin:continue' | 'admin:newRound', payload: object) => {
    const r = await call(event, payload);
    if (!r.ok) setError(r.error ?? 'Error');
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 overflow-y-auto bg-night-950/80 p-4 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.7, rotate: -3 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 14 }}
        className="glass mx-auto my-6 w-full max-w-2xl rounded-3xl p-6 text-center sm:p-8"
      >
        <div className="text-7xl">🏆</div>
        <div className="font-display text-gold-gradient mt-2 text-5xl sm:text-6xl">¡GANADOR!</div>
        <div className="mt-4 space-y-2">
          {state.winners.map((w) => (
            <div key={w.code + w.patternId} className="flex items-center justify-center gap-3 text-2xl">
              <PatternMini id={w.patternId} size={36} />
              <b>{w.playerName}</b>
              <span className="text-base text-violet-200/70">
                {PATTERN_BY_ID[w.patternId].name} · {w.code}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-4 text-lg text-violet-200/80">
          Pozo {money(state.pot)}
          {state.winners.length > 1 && <> · {money(share)} para cada uno</>}
        </div>

        <div className="mt-8 rounded-2xl bg-black/25 p-4 text-left">
          <div className="font-semibold">Seguir en esta ronda con otra figura</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {PATTERNS.map((p) => {
              const on = next.includes(p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => setNext(on ? next.filter((x) => x !== p.id) : [...next, p.id])}
                  className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm ${on ? 'bg-amber-400/25 ring-2 ring-amber-300' : 'bg-white/6'}`}
                >
                  <PatternMini id={p.id} size={22} />
                  {p.name}
                </button>
              );
            })}
          </div>
          <button
            disabled={next.length === 0}
            onClick={() => run('admin:continue', { patternIds: next })}
            className="btn-gold mt-3 w-full rounded-2xl py-3 text-lg"
          >
            Seguir sacando balotas
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button onClick={() => run('admin:newRound', { newCards: false })} className="btn-ghost rounded-2xl py-3 text-lg">
            Nueva ronda · mismas tablas
          </button>
          <button onClick={() => run('admin:newRound', { newCards: true })} className="btn-ghost rounded-2xl py-3 text-lg">
            Nueva ronda · tablas nuevas
          </button>
        </div>
        {error && <p className="mt-3 text-red-300">{error}</p>}
      </motion.div>
    </motion.div>
  );
}

import { motion } from 'motion/react';
import { useState } from 'react';
import { PATTERN_BY_ID, type PatternId } from '../../shared/bingo.ts';
import type { PublicState } from '../../shared/protocol.ts';
import { PatternMini } from '../components/PatternMini.tsx';
import { call } from '../lib/socket.ts';
import { PatternPicker } from './GameSetup.tsx';

/** Ganador confirmado: celebrar y decidir qué sigue. */
export function WonModal({ state }: { state: PublicState }) {
  const [next, setNext] = useState<PatternId[]>(['llena']);
  const [error, setError] = useState<string | null>(null);
  const money = (n: number) => `$${n.toLocaleString('es-CO')}`;
  const share = state.winners.length > 0 ? Math.floor(state.pot / state.winners.length) : 0;
  const nextStage: PatternId | null =
    state.config.mode === 'progresivo' && state.stage < state.config.patternIds.length - 1 ? state.config.patternIds[state.stage + 1] : null;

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
                {w.lightning ? '⚡ Relámpago · ' : ''}
                {PATTERN_BY_ID[w.patternId].name} · {w.code}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-4 text-lg text-violet-200/80">
          Pozo {money(state.pot)}
          {state.winners.length > 1 && <> · {money(share)} para cada uno</>}
        </div>

        {nextStage ? (
          <div className="mt-8 rounded-2xl bg-amber-400/10 p-4 ring-1 ring-amber-300/50">
            <div className="text-sm text-violet-200/80">Progresivo · etapa {state.stage + 2} de {state.config.patternIds.length}</div>
            <div className="mt-2 flex items-center justify-center gap-3">
              <PatternMini id={nextStage} size={48} animate crazy={state.config.crazy} />
              <span className="font-display text-2xl">{PATTERN_BY_ID[nextStage].name}</span>
            </div>
            <button onClick={() => run('admin:continue', {})} className="btn-gold mt-3 w-full rounded-2xl py-3 text-lg">
              Seguir con la siguiente etapa
            </button>
          </div>
        ) : (
          <div className="mt-8 rounded-2xl bg-black/25 p-4 text-left">
            <div className="mb-2 font-semibold">Seguir en esta ronda con otra figura</div>
            <PatternPicker value={next} onChange={setNext} compact />
            <button
              disabled={next.length === 0}
              onClick={() => run('admin:continue', { patternIds: next })}
              className="btn-gold mt-3 w-full rounded-2xl py-3 text-lg"
            >
              Seguir sacando balotas
            </button>
          </div>
        )}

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

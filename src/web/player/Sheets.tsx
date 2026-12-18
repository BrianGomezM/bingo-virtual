import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { LETTERS, PATTERN_BY_ID, masksFor, wildNumbers, type Card } from '../../shared/bingo.ts';
import type { PublicState } from '../../shared/protocol.ts';
import { modeBadges } from '../lib/rules.ts';
import { Ball } from '../components/Ball.tsx';
import { PatternMini } from '../components/PatternMini.tsx';
import { LETTER_COLORS } from '../lib/colors.ts';

/** Hoja que sube desde abajo (cómodo con el pulgar). */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <motion.div className="fixed inset-0 z-[45] flex items-end justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-night-950/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120) onClose();
        }}
        className="safe-bottom relative flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-3xl border border-white/15 bg-night-800 shadow-2xl"
      >
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-white/25" />
        <div className="flex items-center justify-between px-5 pt-2 pb-3">
          <h2 className="font-display text-xl text-amber-300">{title}</h2>
          <button onClick={onClose} className="btn-ghost rounded-full px-4 py-1.5" aria-label="Cerrar">
            Cerrar
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
      </motion.div>
    </motion.div>
  );
}

export function RulesContent({ state }: { state: PublicState }) {
  const c = state.config;
  const progressive = c.mode === 'progresivo';
  const badges = modeBadges(state);
  return (
    <div className="space-y-4">
      <p className="text-violet-100/90">
        {progressive
          ? 'Se juega por etapas, en este orden, sin borrar la tabla:'
          : c.patternIds.length > 1
            ? 'Ganas completando cualquiera de estas figuras:'
            : 'Ganas completando esta figura:'}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {c.patternIds.map((id, i) => {
          const p = PATTERN_BY_ID[id];
          const now = state.active.includes(id);
          const done = progressive && i < state.stage;
          const variants = masksFor(id, c.crazy).length;
          return (
            <div
              key={id}
              className={`flex items-center gap-4 rounded-2xl p-3 ${now ? 'bg-amber-400/15 ring-2 ring-amber-300' : 'bg-white/6'} ${done ? 'opacity-50' : ''}`}
            >
              <PatternMini id={id} size={84} animate crazy={c.crazy} />
              <div>
                <div className="text-lg font-semibold">
                  {progressive && <span className="text-amber-300">{i + 1}. </span>}
                  {p.name}
                  {done && ' ✔'}
                </div>
                <div className="text-sm text-violet-200/80">{p.description}</div>
                {variants > 1 && <div className="mt-1 text-xs text-amber-200/80">Vale en cualquiera de sus {variants} posiciones</div>}
                {progressive && now && <div className="mt-1 text-xs font-semibold text-amber-300">← Se juega ahora</div>}
              </div>
            </div>
          );
        })}
      </div>
      {badges.length > 0 && (
        <div className="space-y-2">
          {badges.map((b) => (
            <div key={b.text} className="rounded-2xl bg-white/6 p-3 text-sm">
              <span className="mr-1 text-lg">{b.icon}</span>
              {b.help}
            </div>
          ))}
        </div>
      )}
      <ul className="space-y-2 rounded-2xl bg-black/25 p-4 text-sm text-violet-100/85">
        <li>⭐ La casilla del centro es libre: ya cuenta como marcada.</li>
        <li>👆 Marca con el dedo cada número de tu tabla que vaya saliendo.</li>
        <li>💡 Cuando completes la figura, el botón <b className="text-amber-300">BINGO</b> se enciende arriba.</li>
        <li>😴 ¡Tócalo antes de que salga otra balota! Si sale otra, te dormiste y esa figura ya no vale.</li>
        <li>🔍 El admin revisa tu tabla con su código contra las balotas que salieron.</li>
      </ul>
    </div>
  );
}

export function BallsContent({ drawn, card, wild = false }: { drawn: number[]; card: Card; wild?: boolean }) {
  const order = new Map(drawn.map((n, i) => [n, i]));
  const wilds = new Set(wild ? wildNumbers(drawn) : []);
  const mine = new Set(card);
  const recent = drawn.slice(-6).reverse();
  return (
    <div className="space-y-4">
      {recent.length > 0 ? (
        <div className="flex items-center gap-2">
          <Ball n={recent[0]} size={64} />
          <div className="flex flex-wrap gap-1.5">
            {recent.slice(1).map((n) => (
              <Ball key={n} n={n} size={40} />
            ))}
          </div>
        </div>
      ) : (
        <p className="text-violet-200/70">Aún no sale ninguna balota.</p>
      )}

      <div className="grid grid-cols-5 gap-1.5">
        {LETTERS.map((l) => (
          <div
            key={l}
            className="font-display grid place-items-center rounded-lg py-1 text-lg"
            style={{ background: `linear-gradient(180deg, ${LETTER_COLORS[l].base}, ${LETTER_COLORS[l].dark})` }}
          >
            {l}
          </div>
        ))}
        {Array.from({ length: 15 }, (_, r) =>
          LETTERS.map((l, c) => {
            const n = c * 15 + r + 1;
            const isWild = wilds.has(n) && !order.has(n);
            const out = order.has(n) || isWild;
            const color = LETTER_COLORS[l];
            return (
              <div
                key={n}
                className={`font-display relative grid h-9 place-items-center rounded-lg text-base ${out ? 'text-white' : 'bg-white/5 text-white/30'}`}
                style={out ? { background: `radial-gradient(circle at 35% 30%, ${color.light}, ${color.base} 55%, ${color.dark})` } : undefined}
              >
                {isWild ? `🃏${n}` : n}
                {mine.has(n) && (
                  <span
                    className={`absolute top-0.5 right-1 h-2 w-2 rounded-full ${out ? 'bg-white shadow-[0_0_6px_#fff]' : 'bg-amber-300/70'}`}
                    title="Está en tu tabla"
                  />
                )}
              </div>
            );
          }),
        )}
      </div>
      <p className="text-center text-xs text-violet-200/60">
        Coloreado = ya salió · Punto = está en tu tabla{wilds.size > 0 && ' · 🃏 = comodín (cuenta como cantado)'}
      </p>
    </div>
  );
}

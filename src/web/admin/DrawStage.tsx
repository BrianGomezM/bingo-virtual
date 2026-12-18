import { AnimatePresence, motion } from 'motion/react';
import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TOTAL_BALLS, letterOf } from '../../shared/bingo.ts';
import { NICKNAMES } from '../../shared/nicknames.ts';
import type { AdminState, PublicState } from '../../shared/protocol.ts';
import { Ball } from '../components/Ball.tsx';
import { PatternMini, patternNames } from '../components/PatternMini.tsx';
import { sfx } from '../lib/fx.ts';
import { modeBadges } from '../lib/rules.ts';
import { call } from '../lib/socket.ts';

const Tombola = lazy(() => import('./Tombola.tsx'));

export function DrawStage({ state, admin }: { state: PublicState; admin: AdminState }) {
  const [quality, setQuality] = useState<'high' | 'low'>(() => (localStorage.getItem('bingo.quality') as 'high' | 'low') ?? 'high');
  const [error, setError] = useState<string | null>(null);
  const [animDone, setAnimDone] = useState(false);

  const drawing = admin.pendingBall;
  const drawn = state.drawn;
  const last = drawn.at(-1) ?? null;
  const remaining = useMemo(() => {
    const used = new Set(drawn);
    return Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1).filter((n) => !used.has(n));
  }, [drawn]);

  useEffect(() => {
    if (drawing === null) setAnimDone(false);
  }, [drawing]);

  const reveal = useCallback(async (ball: number | null) => {
    if (ball === null) return;
    const r = await call('admin:reveal', ball);
    if (!r.ok) setError(r.error ?? 'No se pudo revelar');
    else {
      setError(null);
      sfx.ding();
    }
  }, []);

  const onDrawDone = useCallback(() => {
    setAnimDone(true);
    void reveal(drawing);
  }, [reveal, drawing]);

  // Red de seguridad: si la animación no avisa (pestaña en segundo plano, equipo lento), revelar igual.
  useEffect(() => {
    if (drawing === null || animDone) return;
    const t = setTimeout(onDrawDone, 7000);
    return () => clearTimeout(t);
  }, [drawing, animDone, onDrawDone]);

  const canDraw = state.phase === 'playing' && drawing === null && remaining.length > 0;

  const draw = useCallback(async () => {
    if (!canDraw) return;
    setError(null);
    sfx.pop();
    const r = await call<number>('admin:draw');
    if (!r.ok) setError(r.error ?? 'No se pudo sacar la balota');
  }, [canDraw]);

  // Atajo de teclado: barra espaciadora o Enter = sacar balota.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Space' || e.code === 'Enter') && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        void draw();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draw]);

  const setQ = (q: 'high' | 'low') => {
    setQuality(q);
    localStorage.setItem('bingo.quality', q);
  };

  return (
    <section className="glass relative flex min-h-[520px] flex-col overflow-hidden rounded-3xl">
      {/* Tómbola */}
      <div className="relative min-h-[300px] flex-1">
        <TombolaBoundary onDrawDone={onDrawDone} drawing={drawing}>
          <Suspense fallback={<div className="grid h-full place-items-center text-violet-200/60">Armando la tómbola…</div>}>
            <Tombola remaining={remaining} drawing={drawing} onDrawDone={onDrawDone} quality={quality} className="absolute inset-0" />
          </Suspense>
        </TombolaBoundary>

        {/* Figura en juego */}
        <div className="absolute top-3 left-3 max-w-[70%] space-y-1.5">
          <div className="flex items-center gap-2 rounded-2xl bg-black/35 px-3 py-2 backdrop-blur">
            <PatternMini id={state.active[0]} size={38} animate crazy={state.config.crazy} />
            <div className="text-sm leading-tight">
              <div className="text-violet-200/70">Se juega</div>
              <div className="font-semibold">{patternNames(state.active)}</div>
            </div>
          </div>
          {modeBadges(state).length > 0 && (
            <div className="flex flex-wrap gap-1">
              {modeBadges(state).map((b) => (
                <span key={b.text} title={b.help} className="rounded-full bg-black/40 px-2.5 py-1 text-xs backdrop-blur">
                  {b.icon} {b.text}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="absolute top-3 right-3 flex gap-1 rounded-xl bg-black/35 p-1 text-xs backdrop-blur">
          {(['high', 'low'] as const).map((q) => (
            <button key={q} onClick={() => setQ(q)} className={`rounded-lg px-2 py-1 ${quality === q ? 'bg-white/20' : 'text-white/60'}`}>
              {q === 'high' ? '3D' : 'Ligero'}
            </button>
          ))}
        </div>
      </div>

      {/* Balota cantada: grande para quien la lee en voz alta */}
      <div className="flex flex-wrap items-center gap-4 border-t border-white/10 bg-black/25 p-4 sm:flex-nowrap">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <AnimatePresence mode="wait">
            {drawing !== null && !animDone ? (
              <motion.div key="spin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="font-display text-3xl text-violet-200/80">
                Girando…
              </motion.div>
            ) : last !== null ? (
              <motion.div
                key={last}
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                className="flex min-w-0 items-center gap-4"
              >
                <Ball n={last} size={96} />
                <div className="min-w-0">
                  <div className="font-display text-5xl leading-none sm:text-6xl">
                    {letterOf(last)} <span className="text-gold-gradient">{last}</span>
                  </div>
                  {state.config.showNicknames && NICKNAMES[last] && (
                    <div className="mt-1 truncate text-xl text-amber-200/90 italic">“{NICKNAMES[last]}”</div>
                  )}
                </div>
              </motion.div>
            ) : (
              <div className="text-xl text-violet-200/70">Pulsa el botón para sacar la primera balota</div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex w-full flex-col items-stretch gap-1 sm:w-auto">
          {drawing !== null && animDone ? (
            <button onClick={() => reveal(drawing)} className="btn-gold rounded-2xl px-8 py-4 text-2xl">
              Mostrar balota
            </button>
          ) : (
            <button onClick={draw} disabled={!canDraw} className="btn-gold rounded-2xl px-8 py-4 text-2xl whitespace-nowrap">
              {remaining.length === 0 ? 'No quedan balotas' : drawing !== null ? 'Sacando…' : 'Sacar balota'}
            </button>
          )}
          <div className="text-center text-xs text-violet-200/60">
            {drawn.length}/{TOTAL_BALLS} · espacio = sacar
          </div>
        </div>
      </div>

      {/* Últimas balotas */}
      {drawn.length > 1 && (
        <div className="flex items-center gap-2 overflow-hidden border-t border-white/10 px-4 py-3">
          <span className="shrink-0 text-xs text-violet-200/60 uppercase">Anteriores</span>
          {drawn
            .slice(-9, -1)
            .reverse()
            .map((n, i) => (
              <div key={n} style={{ opacity: 1 - i * 0.09 }}>
                <Ball n={n} size={40} />
              </div>
            ))}
        </div>
      )}

      {error && (
        <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-red-500 px-4 py-3 text-center font-semibold shadow-xl" onClick={() => setError(null)}>
          {error}
        </div>
      )}
    </section>
  );
}

/** Si el equipo no soporta WebGL, la tómbola se reemplaza por una animación 2D sencilla. */
class TombolaBoundary extends Component<
  { children: ReactNode; drawing: number | null; onDrawDone: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn('Tómbola 3D no disponible, uso la versión 2D.', err);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <Fallback2D drawing={this.props.drawing} onDrawDone={this.props.onDrawDone} />;
  }
}

function Fallback2D({ drawing, onDrawDone }: { drawing: number | null; onDrawDone: () => void }) {
  useEffect(() => {
    if (drawing === null) return;
    const t = setTimeout(onDrawDone, 1800);
    return () => clearTimeout(t);
  }, [drawing, onDrawDone]);
  return (
    <div className="grid h-full place-items-center">
      <motion.div
        animate={{ rotate: drawing !== null ? 360 : 20 }}
        transition={{ repeat: Infinity, duration: drawing !== null ? 0.5 : 6, ease: 'linear' }}
        className="grid h-48 w-48 place-items-center rounded-full border-8 border-amber-400/70 border-dashed"
      >
        <span className="text-6xl">🎱</span>
      </motion.div>
    </div>
  );
}

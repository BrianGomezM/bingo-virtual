import { AnimatePresence, motion } from 'motion/react';
import NoSleep from 'nosleep.js';
import { useEffect, useRef, useState } from 'react';
import { canClaim, letterOf } from '../../shared/bingo.ts';
import type { PlayerSelf, PublicState } from '../../shared/protocol.ts';
import { Ball } from '../components/Ball.tsx';
import { CardGrid } from '../components/CardGrid.tsx';
import { PatternMini, patternNames } from '../components/PatternMini.tsx';
import { BallsContent, RulesContent, Sheet } from './Sheets.tsx';
import { celebrate, sfx, unlockAudio, vibrate } from '../lib/fx.ts';
import { modeBadges, rulesOf } from '../lib/rules.ts';
import { call, connect, deviceId, useGame } from '../lib/socket.ts';

const noSleep = new NoSleep();
const money = (n: number) => `$${n.toLocaleString('es-CO')}`;

/** Mantiene la pantalla encendida (truco de video; Wake Lock no existe en http). Requiere un toque. */
function keepAwake() {
  unlockAudio();
  if (!noSleep.isEnabled) noSleep.enable().catch(() => {});
}

export default function PlayerApp({ joinKey }: { joinKey: string | null }) {
  useEffect(() => {
    connect({ role: 'player', deviceId: deviceId() });
  }, []);
  const { self, state, connected } = useGame();

  if (self === undefined || !state) return <Splash text={connected ? 'Cargando tu tabla…' : 'Conectando con el bingo…'} />;
  if (!self) return joinKey ? <JoinScreen joinKey={joinKey} state={state} /> : <NoCard />;
  return <PlayScreen self={self} state={state} connected={connected} />;
}

function Splash({ text }: { text: string }) {
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <div>
        <div className="font-display text-gold-gradient animate-pulse text-5xl">BINGO</div>
        <p className="mt-4 text-violet-200/80">{text}</p>
      </div>
    </div>
  );
}

function NoCard() {
  return (
    <div className="grid h-full place-items-center p-6 text-center">
      <div className="glass max-w-sm rounded-3xl p-8">
        <div className="text-5xl">📷</div>
        <p className="mt-4 text-xl">Para jugar necesitas escanear el código QR que muestra la pantalla del bingo.</p>
      </div>
    </div>
  );
}

// ───────────────────────── Inscripción ─────────────────────────

function JoinScreen({ joinKey, state }: { joinKey: string; state: PublicState }) {
  const [name, setName] = useState(() => localStorage.getItem('bingo.name') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    keepAwake();
    setBusy(true);
    setError(null);
    // La tabla puede llegar antes que la respuesta: marcar antes de pedirla.
    if (state.phase !== 'lobby') sessionStorage.setItem('bingo.lateJoin', '1');
    const r = await call<PlayerSelf>('player:join', { joinKey, name });
    setBusy(false);
    if (!r.ok) {
      sessionStorage.removeItem('bingo.lateJoin');
      return setError(r.error ?? 'No se pudo entrar.');
    }
    localStorage.setItem('bingo.name', name.trim());
    history.replaceState(null, '', '/tabla');
    sfx.pop();
  }

  const started = state.phase !== 'lobby';
  return (
    <main className="safe-top safe-bottom grid min-h-full place-items-center p-5">
      <motion.form
        onSubmit={join}
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="glass w-full max-w-sm rounded-3xl p-7 text-center"
      >
        <div className="font-display text-gold-gradient text-5xl">BINGO</div>
        <div className="mt-1 text-violet-200/80">{state.config.title}</div>

        <div className="mt-6 flex items-center justify-center gap-3 rounded-2xl bg-black/25 p-3">
          <span className="text-violet-200/80">Apuesta por tabla</span>
          <span className="font-display text-2xl text-amber-300">{money(state.config.bet)}</span>
        </div>
        <div className="mt-3 flex items-center justify-center gap-3 text-violet-200/90">
          <PatternMini id={state.active[0]} size={36} animate crazy={state.config.crazy} />
          <span>Se juega: {patternNames(state.active)}</span>
        </div>

        {started && (
          <p className="mt-5 rounded-2xl bg-amber-400/15 p-3 text-amber-100">
            El juego ya empezó ({state.drawn.length} {state.drawn.length === 1 ? 'balota' : 'balotas'}). Entras con tu tabla y marcas las que ya salieron.
          </p>
        )}
        {(
          <>
            <label className="mt-6 block text-left text-sm text-violet-200/80" htmlFor="name">
              ¿Cómo te llamas?
            </label>
            <input
              id="name"
              autoFocus
              value={name}
              maxLength={20}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Tía Rosa"
              autoComplete="nickname"
              className="mt-1 w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-4 text-center text-2xl outline-none focus:border-amber-300"
            />
            {error && <p className="mt-3 text-red-300">{error}</p>}
            <button disabled={busy || !name.trim()} className="btn-gold mt-5 w-full rounded-2xl py-4 text-2xl">
              {busy ? 'Entrando…' : '¡Quiero jugar! 🎱'}
            </button>
          </>
        )}
      </motion.form>
    </main>
  );
}

// ───────────────────────── Juego ─────────────────────────

function useMarks(key: string) {
  const [marks, setMarks] = useState<Set<number>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as number[]);
    } catch {
      return new Set();
    }
  });
  // Si cambia la ronda o la tabla, carga sus marcas.
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    try {
      setMarks(new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as number[]));
    } catch {
      setMarks(new Set());
    }
  }, [key]);
  const toggle = (i: number) =>
    setMarks((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      localStorage.setItem(key, JSON.stringify([...next]));
      return next;
    });
  return [marks, toggle] as const;
}

function useTextScale() {
  const [scale, setScale] = useState(() => Number(localStorage.getItem('bingo.scale') ?? '1'));
  useEffect(() => {
    document.documentElement.style.setProperty('--text-scale', String(scale));
    localStorage.setItem('bingo.scale', String(scale));
  }, [scale]);
  return [scale, setScale] as const;
}

type Toast = { id: string; text: string; tone: 'info' | 'win' | 'bad' | 'sleep' };

function PlayScreen({ self, state, connected }: { self: PlayerSelf; state: PublicState; connected: boolean }) {
  const [marks, toggle] = useMarks(`bingo.marks.${state.gameId}.${self.round}.${self.code}`);
  const [scale, setScale] = useTextScale();
  const [toast, setToast] = useState<Toast | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [sheet, setSheet] = useState<null | 'rules' | 'balls'>(null);
  const [changing, setChanging] = useState(false);

  const drawn = state.drawn;
  const last = drawn.at(-1) ?? null;
  const myClaimPending = state.claims.length > 0;
  const lit = state.phase === 'playing' && canClaim(self.card, marks, drawn, rulesOf(state));

  const showToast = (text: string, tone: Toast['tone'] = 'info') => setToast({ id: `${Date.now()}`, text, tone });

  // Balota nueva: destello grande + vibración.
  const prevCount = useRef(drawn.length);
  const wasLit = useRef(false);
  useEffect(() => {
    if (drawn.length > prevCount.current && last !== null) {
      setFlash(last);
      vibrate(60);
      // Regla estricta: si podía cantar y salió otra balota, se durmió.
      if (wasLit.current) showToast('😴 ¡Te dormiste! Esa figura ya no vale.', 'sleep');
      const t = setTimeout(() => setFlash(null), 1600);
      prevCount.current = drawn.length;
      return () => clearTimeout(t);
    }
    prevCount.current = drawn.length;
  }, [drawn.length, last]);
  useEffect(() => {
    wasLit.current = lit;
  }, [lit]);
  useEffect(() => {
    if (lit) vibrate([80, 60, 80]);
  }, [lit]);

  // Avisos del admin (ganador, bingo falso…).
  const seenNotice = useRef<string | null>(state.notice?.id ?? null);
  useEffect(() => {
    const n = state.notice;
    if (!n || n.id === seenNotice.current) return;
    seenNotice.current = n.id;
    if (n.kind === 'win') {
      const iWon = state.winners.some((w) => w.code === self.code);
      celebrate(iWon);
      vibrate(iWon ? [200, 100, 200, 100, 400] : 100);
    }
    showToast(n.text, n.kind === 'win' ? 'win' : n.kind === 'info' ? 'info' : n.kind === 'sleeping' ? 'sleep' : 'bad');
  }, [state.notice, state.winners, self.code]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  async function changeCard() {
    if (changing) return;
    setChanging(true);
    const r = await call<PlayerSelf>('player:changeCard');
    setChanging(false);
    if (r.ok) {
      sfx.pop();
      showToast(`🔄 ¡Tabla nueva! Código ${r.data?.code ?? ''}`);
    } else showToast(r.error ?? 'No se pudo cambiar la tabla.', 'bad');
  }

  // Quien entra con el juego empezado: recordarle marcar lo que ya salió.
  useEffect(() => {
    if (sessionStorage.getItem('bingo.lateJoin')) {
      sessionStorage.removeItem('bingo.lateJoin');
      if (drawn.length > 0) {
        setSheet('balls');
        showToast(drawn.length === 1 ? 'Ya salió 1 balota: márcala en tu tabla 👇' : `Ya salieron ${drawn.length} balotas: márcalas en tu tabla 👇`);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function claim() {
    keepAwake();
    if (!lit || claiming) return;
    setClaiming(true);
    sfx.bingo();
    vibrate([100, 50, 100, 50, 300]);
    const r = await call('player:claim');
    setClaiming(false);
    if (!r.ok) showToast(r.error ?? 'No se pudo cantar.', 'bad');
  }

  const iWon = state.winners.some((w) => w.code === self.code);
  const badges = modeBadges(state);

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-full max-w-xl flex-col gap-3 px-3 pb-4" onPointerDown={keepAwake}>
      {/* Barra superior */}
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1 pt-1">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${connected ? 'bg-emerald-400' : 'animate-pulse bg-red-500'}`} />
            <span className="truncate text-lg font-semibold">{self.name}</span>
          </div>
          <div className="mt-0.5 text-sm whitespace-nowrap text-violet-200/70">
            Pozo <b className="text-amber-300">{money(state.pot)}</b>
          </div>
        </div>

        {/* BINGO arriba al centro */}
        <motion.button
          type="button"
          onClick={claim}
          disabled={!lit || claiming}
          whileTap={lit ? { scale: 0.92 } : undefined}
          className={`font-display rounded-2xl px-5 py-3 text-2xl transition-all sm:text-3xl ${
            lit ? 'bingo-on bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 text-amber-950' : 'bg-white/8 text-white/25'
          }`}
          aria-label="Cantar bingo"
        >
          BINGO
        </motion.button>

        {/* Última balota en la esquina */}
        <button type="button" onClick={() => setSheet('balls')} className="flex flex-1 justify-end" aria-label="Ver balotas que han salido">
          {last ? (
            <motion.div key={last} initial={{ scale: 0.3, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }}>
              <Ball n={last} size={68} />
            </motion.div>
          ) : (
            <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-white/20 text-xs text-white/40">
              ---
            </div>
          )}
        </button>
      </header>

      {/* Cómo ganar + balotas que salieron */}
      <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-2">
        <button type="button" onClick={() => setSheet('rules')} className="glass flex items-center gap-3 rounded-2xl px-3 py-2 text-left active:scale-[0.98]">
          <PatternMini id={state.active[0]} size={40} animate crazy={state.config.crazy} />
          <div className="min-w-0 flex-1">
            <div className="text-xs tracking-wider text-violet-200/70 uppercase">Cómo ganar ›</div>
            <div className="truncate font-semibold">{patternNames(state.active)}</div>
          </div>
        </button>
        <button type="button" onClick={() => setSheet('balls')} className="glass flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left active:scale-[0.98]">
          <div>
            <div className="text-xs tracking-wider whitespace-nowrap text-violet-200/70 uppercase">Balotas ›</div>
            <div className="font-display text-xl">
              {drawn.length}
              <span className="text-sm text-violet-200/60">/75</span>
            </div>
          </div>
          <div className="flex -space-x-3">
            {drawn.slice(-2).map((n) => (
              <Ball key={n} n={n} size={30} />
            ))}
          </div>
        </button>
      </div>

      {badges.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {badges.map((b) => (
            <button key={b.text} onClick={() => setSheet('rules')} className="rounded-full bg-white/10 px-3 py-1 text-sm ring-1 ring-white/15" title={b.help}>
              {b.icon} {b.text}
            </button>
          ))}
        </div>
      )}

      {/* Tabla */}
      <CardGrid card={self.card} marked={marks} onToggle={toggle} disabled={state.phase === 'lobby'} />

      {/* Pie */}
      <footer className="flex items-center justify-between gap-2 text-sm text-violet-200/80">
        <div>
          Tu tabla: <span className="font-display tracking-widest text-white">{self.code}</span>
        </div>
        <div className="flex items-center gap-1">
          <button className="btn-ghost rounded-lg px-3 py-1.5" onClick={() => setScale(Math.max(0.8, +(scale - 0.1).toFixed(1)))} aria-label="Letra más pequeña">
            A-
          </button>
          <button className="btn-ghost rounded-lg px-3 py-1.5 text-base" onClick={() => setScale(Math.min(1.4, +(scale + 0.1).toFixed(1)))} aria-label="Letra más grande">
            A+
          </button>
        </div>
      </footer>
      <p className="text-center text-xs text-violet-200/50">
        Marca con el dedo los números que vayan saliendo. Si completas la figura, el botón BINGO se enciende: ¡tócalo antes de que salga otra balota!
      </p>

      {/* Destello de la balota nueva */}
      <AnimatePresence>
        {flash !== null && (
          <motion.div
            key={flash}
            className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ scale: 0.2, y: 120 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.3, x: 140, y: -320, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 200, damping: 15 }}
              className="text-center"
            >
              <Ball n={flash} size={190} />
              <div className="font-display mt-3 text-4xl text-white drop-shadow-lg">
                {letterOf(flash)} {flash}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lobby / verificación / ganador */}
      <AnimatePresence>
        {state.phase === 'lobby' && (
          <Overlay key="lobby" soft>
            <div className="font-display text-xl text-amber-300">🎟️ ¡Ya tienes tu tabla!</div>
            <p className="mt-1">Espera a que el admin empiece {state.round > 1 ? `la ronda ${state.round}` : 'el juego'}.</p>
            <button onClick={changeCard} disabled={changing} className="btn-ghost mt-3 w-full rounded-2xl py-3 text-lg font-semibold">
              {changing ? 'Cambiando…' : '🔄 No me gusta, cambiar mi tabla'}
            </button>
            <p className="mt-2 text-xs text-violet-200/60">Sube el brillo y no bloquees el celular.</p>
          </Overlay>
        )}
        {state.phase === 'checking' && (
          <Overlay key="check">
            <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 0.8 }} className="text-6xl">
              🔍
            </motion.div>
            <div className="font-display mt-3 text-3xl text-amber-300">¡BINGO!</div>
            <p className="mt-1 text-xl">
              Cantado por <b>{state.claims.map((c) => c.playerName).join(', ')}</b>
            </p>
            <p className="mt-2 text-violet-200/70">{myClaimPending ? 'Verificando la tabla…' : 'Juego en pausa'}</p>
          </Overlay>
        )}
        {state.phase === 'won' && (
          <Overlay key="won">
            <div className="text-6xl">{iWon ? '🏆' : '🎉'}</div>
            <div className="font-display mt-3 text-3xl text-amber-300">{iWon ? '¡GANASTE!' : '¡Tenemos ganador!'}</div>
            {state.winners.map((w) => (
              <p key={w.code} className="mt-1 text-xl">
                {w.playerName} <span className="text-violet-200/70">· {w.code}</span>
              </p>
            ))}
            <p className="mt-3 text-violet-200/70">Espera la siguiente jugada…</p>
          </Overlay>
        )}
      </AnimatePresence>

      {/* Hojas: cómo ganar y balotas */}
      <AnimatePresence>
        {sheet === 'rules' && (
          <Sheet key="rules" title="Cómo ganar" onClose={() => setSheet(null)}>
            <RulesContent state={state} />
          </Sheet>
        )}
        {sheet === 'balls' && (
          <Sheet key="balls" title={`Balotas que salieron · ${drawn.length}/75`} onClose={() => setSheet(null)}>
            <BallsContent drawn={drawn} card={self.card} wild={state.config.wild} />
          </Sheet>
        )}
      </AnimatePresence>

      {/* Avisos */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            onClick={() => setToast(null)}
            className={`fixed inset-x-3 bottom-4 z-50 mx-auto max-w-md rounded-2xl px-5 py-4 text-center text-lg font-semibold shadow-2xl ${
              toast.tone === 'win'
                ? 'bg-amber-400 text-amber-950'
                : toast.tone === 'bad'
                  ? 'bg-red-500 text-white'
                  : toast.tone === 'sleep'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-white text-slate-900'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>

      {!connected && (
        <div className="fixed inset-x-0 top-0 z-50 bg-red-600 py-1 text-center text-sm font-semibold">Reconectando…</div>
      )}
    </div>
  );
}

function Overlay({ children, soft }: { children: React.ReactNode; soft?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`fixed inset-x-0 z-30 flex justify-center p-4 ${soft ? 'bottom-0' : 'inset-y-0 items-center bg-night-950/70 backdrop-blur-sm'}`}
    >
      <motion.div
        initial={{ scale: 0.85, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="w-full max-w-sm rounded-3xl border border-white/15 bg-night-800/95 p-6 text-center shadow-2xl shadow-black/60"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { PATTERNS, type PatternId } from '../../shared/bingo.ts';
import type { AdminState, PublicState } from '../../shared/protocol.ts';
import { PatternMini } from '../components/PatternMini.tsx';
import { call, getSocket } from '../lib/socket.ts';

export function Lobby({ state, admin }: { state: PublicState; admin: AdminState }) {
  const [error, setError] = useState<string | null>(null);
  const [bigQr, setBigQr] = useState(false);

  async function start() {
    setError(null);
    const r = await call('admin:start');
    if (!r.ok) setError(r.error ?? 'No se pudo iniciar');
  }

  return (
    <main className="grid flex-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* QR para unirse */}
      <section className="glass flex flex-col items-center rounded-3xl p-5 text-center sm:p-7">
        <h2 className="font-display text-2xl text-amber-300 sm:text-3xl">Escanea para jugar</h2>
        <p className="mt-1 text-violet-200/80">Con la cámara del celular, conectado al mismo Wi-Fi</p>
        <button
          type="button"
          onClick={() => setBigQr(true)}
          className="mt-5 w-full max-w-[22rem] rounded-3xl bg-white p-4 shadow-[0_0_60px_-10px_#fbbf24aa] transition-transform hover:scale-[1.02]"
          title="Ver en pantalla completa"
        >
          <img src={`/api/qr?text=${encodeURIComponent(admin.joinUrl)}`} alt="Código QR para unirse" className="aspect-square w-full" />
        </button>
        <div className="mt-3 font-mono text-sm break-all text-violet-200/70">{admin.joinUrl}</div>
        <NetworkPicker admin={admin} />
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        <Config state={state} />

        {/* Jugadores */}
        <section className="glass rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold">
              Jugadores <span className="text-amber-300">{admin.players.length}</span>
            </h3>
            <span className="text-sm text-violet-200/70">Pozo: ${state.pot.toLocaleString('es-CO')}</span>
          </div>
          {admin.players.length === 0 ? (
            <p className="mt-4 text-violet-200/70">Esperando a que escaneen el QR…</p>
          ) : (
            <ul className="mt-3 grid max-h-72 grid-cols-1 gap-2 overflow-auto pr-1 sm:grid-cols-2">
              <AnimatePresence initial={false}>
                {admin.players.map((p) => (
                  <motion.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    className="group flex items-center gap-2 rounded-xl bg-white/6 px-3 py-2"
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${p.connected ? 'bg-emerald-400' : 'bg-white/25'}`} />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="font-mono text-xs text-violet-200/60">{p.code}</span>
                    <KickButton id={p.id} />
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>

        {error && <p className="rounded-2xl bg-red-500/20 px-4 py-3 text-red-100">{error}</p>}
        <button onClick={start} disabled={admin.players.length === 0} className="btn-gold rounded-3xl py-5 text-3xl">
          {state.round > 1 ? `¡Empezar ronda ${state.round}!` : '¡Empezar el juego!'}
        </button>
      </div>

      <AnimatePresence>
        {bigQr && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setBigQr(false)}
            className="fixed inset-0 z-50 grid place-items-center bg-night-950/95 p-6"
          >
            <div className="text-center">
              <div className="font-display text-gold-gradient text-5xl">¡A jugar!</div>
              <div className="mx-auto mt-6 w-[min(80vh,90vw)] rounded-3xl bg-white p-6">
                <img src={`/api/qr?text=${encodeURIComponent(admin.joinUrl)}`} alt="Código QR" className="aspect-square w-full" />
              </div>
              <div className="mt-4 text-2xl">
                {admin.players.length} {admin.players.length === 1 ? 'jugador' : 'jugadores'} · toca para cerrar
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function KickButton({ id }: { id: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 2500);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      onClick={() => (armed ? getSocket().emit('admin:kick', id) : setArmed(true))}
      className={`rounded-lg px-2 py-0.5 text-xs transition ${armed ? 'bg-red-500 text-white' : 'text-white/40 hover:text-white'}`}
      title="Quitar jugador"
    >
      {armed ? '¿Quitar?' : '✕'}
    </button>
  );
}

function NetworkPicker({ admin }: { admin: AdminState }) {
  const [custom, setCustom] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 w-full max-w-md text-left text-sm">
      <button className="text-violet-200/70 underline decoration-dotted" onClick={() => setOpen((v) => !v)}>
        ¿Los celulares no abren la página? Cambiar red
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-2xl bg-black/25 p-3">
          <p className="text-violet-200/70">Elige la dirección de la red Wi-Fi a la que están conectados los celulares:</p>
          {admin.baseUrlOptions.map((u) => (
            <label key={u} className="flex cursor-pointer items-center gap-2">
              <input type="radio" checked={admin.baseUrl === u} onChange={() => getSocket().emit('admin:baseUrl', u)} />
              <span className="font-mono">{u}</span>
            </label>
          ))}
          <div className="flex gap-2 pt-1">
            <input
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="https://mi-tunel.trycloudflare.com"
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 font-mono"
            />
            <button className="btn-ghost rounded-lg px-3" onClick={() => getSocket().emit('admin:baseUrl', custom)}>
              Usar
            </button>
          </div>
          <p className="text-xs text-violet-200/60">
            Si aún no abre: permite Node.js en el Firewall de Windows (redes privadas) y evita redes Wi-Fi de "invitados".
          </p>
        </div>
      )}
    </div>
  );
}

function Config({ state }: { state: PublicState }) {
  const cfg = state.config;
  const [title, setTitle] = useState(cfg.title);
  const [bet, setBet] = useState(String(cfg.bet));
  const [err, setErr] = useState<string | null>(null);

  const save = async (c: Parameters<typeof call>[1]) => {
    const r = await call('admin:config', c);
    setErr(r.ok ? null : (r.error ?? 'Error'));
  };
  const togglePattern = (id: PatternId) => {
    const has = cfg.patternIds.includes(id);
    void save({ patternIds: has ? cfg.patternIds.filter((x) => x !== id) : [...cfg.patternIds, id] });
  };

  return (
    <section className="glass rounded-3xl p-5">
      <h3 className="text-xl font-semibold">Configuración</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm text-violet-200/70">Nombre del bingo</span>
          <input
            value={title}
            maxLength={40}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => save({ title })}
            className="mt-1 w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-lg outline-none focus:border-amber-300"
          />
        </label>
        <label className="block">
          <span className="text-sm text-violet-200/70">Apuesta por tabla (pesos)</span>
          <input
            value={bet}
            inputMode="numeric"
            onChange={(e) => setBet(e.target.value.replace(/\D/g, ''))}
            onBlur={() => save({ bet: Number(bet || 0) })}
            className="mt-1 w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-lg outline-none focus:border-amber-300"
          />
        </label>
      </div>

      <div className="mt-4 text-sm text-violet-200/70">Figuras para ganar (puedes elegir varias)</div>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {PATTERNS.map((p) => {
          const on = cfg.patternIds.includes(p.id);
          return (
            <button
              key={p.id}
              onClick={() => togglePattern(p.id)}
              title={p.description}
              className={`flex items-center gap-2 rounded-xl p-2 text-left text-sm transition ${
                on ? 'bg-amber-400/20 ring-2 ring-amber-300' : 'bg-white/6 ring-1 ring-white/10 hover:bg-white/10'
              }`}
            >
              <PatternMini id={p.id} size={34} />
              <span className="leading-tight">{p.name}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-4 flex cursor-pointer items-center gap-3">
        <input type="checkbox" checked={cfg.showNicknames} onChange={(e) => save({ showNicknames: e.target.checked })} className="h-5 w-5 accent-amber-400" />
        <span>Mostrar apodos de los números para quien canta ("22, los dos patitos")</span>
      </label>
      {err && <p className="mt-2 text-red-300">{err}</p>}
    </section>
  );
}

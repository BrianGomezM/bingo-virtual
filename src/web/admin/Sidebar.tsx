import { useEffect, useState } from 'react';
import type { AdminState, PublicState, VerifyResult } from '../../shared/protocol.ts';
import { call } from '../lib/socket.ts';
import { VerifyForm, VerifyView } from './Verify.tsx';

/** Panel lateral: verificación libre, jugadores y controles de partida. */
export function Sidebar({ state, admin }: { state: PublicState; admin: AdminState }) {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const online = admin.players.filter((p) => p.connected).length;

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">
      <section className="glass rounded-3xl p-4">
        <h3 className="mb-3 text-lg font-semibold">Verificar una tabla</h3>
        <VerifyForm onResult={setResult} />
        {result && (
          <div className="mt-4">
            <VerifyView result={result} />
            <button className="mt-2 w-full text-sm text-violet-200/60 underline" onClick={() => setResult(null)}>
              Cerrar
            </button>
          </div>
        )}
      </section>

      <section className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Jugadores</h3>
          <span className="text-sm text-violet-200/70">
            <span className="text-emerald-300">{online}</span>/{admin.players.length} conectados
          </span>
        </div>
        <ul className="mt-2 max-h-64 space-y-1 overflow-auto pr-1 text-sm">
          {admin.players.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-lg px-2 py-1 odd:bg-white/4">
              <span className={`h-2 w-2 rounded-full ${p.connected ? 'bg-emerald-400' : 'bg-white/25'}`} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="font-mono text-xs text-violet-200/60">{p.code}</span>
            </li>
          ))}
        </ul>
      </section>

      <GameControls state={state} />
    </div>
  );
}

type Action = 'round' | 'game' | 'wipe';

function GameControls({ state }: { state: PublicState }) {
  const [armed, setArmed] = useState<null | Action>(null);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  // Doble toque para confirmar (sin ventanas emergentes).
  const act = async (what: Action) => {
    if (armed !== what) return setArmed(what);
    setArmed(null);
    if (what === 'round') await call('admin:newRound', { newCards: false });
    else await call('admin:newGame', { keepPlayers: what === 'game' });
  };

  const btn = (what: Action, label: string, confirm: string, danger = false) => (
    <button
      onClick={() => act(what)}
      className={`rounded-xl px-3 py-2.5 text-left ${
        armed === what ? (danger ? 'bg-red-500 font-semibold' : 'bg-amber-500 font-semibold text-amber-950') : `btn-ghost ${danger ? 'text-red-200' : ''}`
      }`}
    >
      {armed === what ? confirm : label}
    </button>
  );

  return (
    <section className="glass rounded-3xl p-4">
      <h3 className="mb-3 text-lg font-semibold">Partida</h3>
      <div className="grid gap-2">
        {btn('round', `🔁 Terminar ronda ${state.round} y abrir otra (mismas tablas)`, 'Toca otra vez para confirmar')}
        {btn('game', '🆕 Partida nueva · mismos jugadores, tablas nuevas', 'Nadie escanea de nuevo. ¿Confirmas?')}
        {btn('wipe', '🗑️ Vaciar la lista de jugadores', 'Todos deberán escanear el QR. ¿Seguro?', true)}
      </div>
      <p className="mt-2 text-xs text-violet-200/60">Con el botón “📱 QR para unirse” de arriba puede entrar alguien más en cualquier momento.</p>
    </section>
  );
}

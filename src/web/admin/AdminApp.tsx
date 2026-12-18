import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { celebrate, sfx, unlockAudio } from '../lib/fx.ts';
import { connect, useGame } from '../lib/socket.ts';
import { Board } from './Board.tsx';
import { ClaimModal } from './ClaimModal.tsx';
import { DrawStage } from './DrawStage.tsx';
import { JoinQrModal } from './JoinQr.tsx';
import { Lobby } from './Lobby.tsx';
import { Sidebar } from './Sidebar.tsx';
import { WonModal } from './WonModal.tsx';

type Auth = { status: 'loading' } | { status: 'ok' } | { status: 'denied'; message: string };

export default function AdminApp() {
  const [auth, setAuth] = useState<Auth>({ status: 'loading' });

  useEffect(() => {
    (async () => {
      let token = location.hash.slice(1);
      if (token) {
        sessionStorage.setItem('bingo.admin', token);
        history.replaceState(null, '', '/admin');
      } else {
        token = sessionStorage.getItem('bingo.admin') ?? '';
      }
      if (!token) {
        try {
          const r = await fetch('/api/admin/session');
          const body = (await r.json()) as { token?: string; error?: string };
          if (!r.ok || !body.token) throw new Error(body.error);
          token = body.token;
        } catch (e) {
          return setAuth({
            status: 'denied',
            message: (e as Error).message || 'El panel del admin solo se abre desde la laptop donde corre el juego.',
          });
        }
      }
      connect({ role: 'admin', token });
      setAuth({ status: 'ok' });
    })();
  }, []);

  const authError = useGame((s) => s.authError);

  if (auth.status === 'denied' || authError) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="glass max-w-md rounded-3xl p-8">
          <div className="text-5xl">🔒</div>
          <p className="mt-4 text-lg">
            {auth.status === 'denied'
              ? auth.message
              : 'El acceso de admin cambió (se reinició el servidor). Abre el enlace que muestra la consola de la laptop.'}
          </p>
          {authError && (
            <button
              className="btn-gold mt-6 rounded-2xl px-6 py-3"
              onClick={() => {
                sessionStorage.removeItem('bingo.admin');
                location.reload();
              }}
            >
              Reintentar
            </button>
          )}
        </div>
      </div>
    );
  }
  return <AdminShell />;
}

function AdminShell() {
  const { state, admin, connected } = useGame();
  const [audioOn, setAudioOn] = useState(false);

  // Celebración al confirmar ganador.
  const seenNotice = useRef<string | null>(null);
  useEffect(() => {
    const n = state?.notice;
    if (!n) return;
    if (seenNotice.current === null) {
      seenNotice.current = n.id; // no celebrar lo viejo al recargar
      return;
    }
    if (n.id === seenNotice.current) return;
    seenNotice.current = n.id;
    if (n.kind === 'win') {
      celebrate(true);
      sfx.fanfare();
    } else if (n.kind === 'false' || n.kind === 'sleeping') sfx.sad();
  }, [state?.notice]);

  // Sonido cuando alguien canta.
  const claimCount = state?.claims.length ?? 0;
  const prevClaims = useRef(claimCount);
  useEffect(() => {
    if (claimCount > prevClaims.current) sfx.bingo();
    prevClaims.current = claimCount;
  }, [claimCount]);

  if (!state || !admin) {
    return (
      <div className="grid h-full place-items-center">
        <div className="font-display text-gold-gradient animate-pulse text-4xl">Conectando…</div>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-full flex-col"
      onPointerDown={() => {
        if (!audioOn) {
          unlockAudio();
          setAudioOn(true);
        }
      }}
    >
      <TopBar />
      {state.phase === 'lobby' ? (
        <Lobby state={state} admin={admin} />
      ) : (
        <main className="grid flex-1 gap-4 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <DrawStage state={state} admin={admin} />
          <div className="flex min-w-0 flex-col gap-4">
            <Board state={state} admin={admin} />
            <Sidebar state={state} admin={admin} />
          </div>
        </main>
      )}

      <AnimatePresence>
        {state.phase === 'checking' && <ClaimModal key="claim" state={state} admin={admin} />}
        {state.phase === 'won' && <WonModal key="won" state={state} />}
      </AnimatePresence>

      <AnimatePresence>
        {!connected && (
          <motion.div
            initial={{ y: -40 }}
            animate={{ y: 0 }}
            exit={{ y: -40 }}
            className="fixed inset-x-0 top-0 z-[60] bg-red-600 py-1.5 text-center font-semibold"
          >
            Sin conexión con el servidor del juego… reintentando
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TopBar() {
  const { state, admin } = useGame();
  const [qr, setQr] = useState(false);
  if (!state || !admin) return null;
  const money = (n: number) => `$${n.toLocaleString('es-CO')}`;
  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-white/10 bg-black/20 px-4 py-3 backdrop-blur">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-gold-gradient text-3xl">BINGO</span>
        <span className="text-lg text-violet-100/80">{state.config.title}</span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
        <Chip label="Ronda" value={String(state.round)} />
        <Chip label="Tablas" value={String(state.playerCount)} />
        <Chip label="Apuesta" value={money(state.config.bet)} />
        <Chip label="Pozo" value={money(state.pot)} gold />
        {state.phase !== 'lobby' && (
          <button onClick={() => setQr(true)} className="btn-ghost rounded-full px-3 py-1 font-semibold" title="Mostrar el QR para que alguien más se una">
            📱 QR para unirse
          </button>
        )}
      </div>
      <AnimatePresence>{qr && <JoinQrModal state={state} admin={admin} onClose={() => setQr(false)} />}</AnimatePresence>
    </header>
  );
}

function Chip({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className={`rounded-full px-3 py-1 ${gold ? 'bg-amber-400/15 ring-1 ring-amber-300/50' : 'bg-white/8 ring-1 ring-white/10'}`}>
      <span className="text-violet-200/70">{label} </span>
      <b className={gold ? 'text-amber-300' : ''}>{value}</b>
    </div>
  );
}

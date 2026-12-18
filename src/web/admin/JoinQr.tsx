import { motion } from 'motion/react';
import { createPortal } from 'react-dom';
import type { AdminState, PublicState } from '../../shared/protocol.ts';

/** QR a pantalla completa para que se una más gente (en el lobby o con el juego empezado). */
export function JoinQrModal({ state, admin, onClose }: { state: PublicState; admin: AdminState; onClose: () => void }) {
  const started = state.phase !== 'lobby';
  // Portal: si el modal vive dentro de un elemento con backdrop-filter, "fixed" queda encerrado en él.
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-night-950/95 p-6"
    >
      <div className="text-center">
        <div className="font-display text-gold-gradient text-4xl sm:text-5xl">{started ? '¡Únete al juego!' : '¡A jugar!'}</div>
        {started && (
          <p className="mt-2 text-lg text-violet-200/80">
            {state.drawn.length === 1 ? 'Ya salió 1 balota' : `Ya salieron ${state.drawn.length} balotas`}: quien entre ahora recibe su tabla y marca las que ya salieron.
          </p>
        )}
        <div className="mx-auto mt-5 w-[min(70vh,88vw)] rounded-3xl bg-white p-5 shadow-[0_0_80px_-10px_#fbbf24aa]">
          <img src={`/api/qr?text=${encodeURIComponent(admin.joinUrl)}`} alt="Código QR para unirse" className="aspect-square w-full" />
        </div>
        <div className="mt-3 font-mono text-sm text-violet-200/60">{admin.joinUrl}</div>
        <div className="mt-3 text-2xl">
          {admin.players.length} {admin.players.length === 1 ? 'jugador' : 'jugadores'} · toca para cerrar
        </div>
      </div>
    </motion.div>,
    document.body,
  );
}

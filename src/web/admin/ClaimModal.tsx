import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import type { AdminState, PublicState, VerifyResult } from '../../shared/protocol.ts';
import { call } from '../lib/socket.ts';
import { VerifyForm, VerifyView } from './Verify.tsx';

/** Alguien cantó BINGO: todo se congela hasta que el admin verifica. */
export function ClaimModal({ admin }: { state: PublicState; admin: AdminState }) {
  const claim = admin.claims[0];
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setResult(null);
    setError(null);
  }, [claim?.id]);

  if (!claim) return null;

  async function resolve(accept: boolean) {
    setBusy(true);
    const r = await call('admin:resolve', { claimId: claim.id, accept });
    setBusy(false);
    if (!r.ok) setError(r.error ?? 'Error');
  }

  const verified = result?.ok && result.code === claim.code;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-40 overflow-y-auto bg-night-950/80 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={{ scale: 0.8, y: 40 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 20 }}
        className="glass mx-auto my-4 w-full max-w-2xl rounded-3xl p-5 sm:p-7"
      >
        <div className="text-center">
          <motion.div
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ repeat: Infinity, duration: 1.2 }}
            className="font-display text-gold-gradient text-6xl sm:text-7xl"
          >
            ¡BINGO!
          </motion.div>
          <div className="mt-2 text-2xl">
            Cantado por <b className="text-amber-300">{claim.playerName}</b>
          </div>
          <div className="text-violet-200/70">con la balota #{claim.atBall}</div>
          {admin.claims.length > 1 && (
            <div className="mt-2 rounded-xl bg-white/10 px-3 py-1 text-sm">
              También cantaron: {admin.claims.slice(1).map((c) => c.playerName).join(', ')} (se verifican después)
            </div>
          )}
        </div>

        <div className="mt-6">
          <div className="mb-2 text-violet-200/80">Pídele el código de su tabla y escríbelo:</div>
          <VerifyForm key={claim.id} claimId={claim.id} suggestedCode={claim.code} onResult={setResult} autoFocus />
        </div>

        {result && (
          <div className="mt-5">
            <VerifyView result={result} />
            {result.ok && result.code !== claim.code && (
              <p className="mt-2 text-center text-amber-200">Ojo: ese código no es el del celular de {claim.playerName} ({claim.code}).</p>
            )}
          </div>
        )}

        {error && <p className="mt-3 text-center text-red-300">{error}</p>}

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            disabled={busy}
            onClick={() => resolve(false)}
            className="btn-ghost rounded-2xl py-4 text-lg font-semibold"
          >
            {result?.verdict === 'sleeping' ? '😴 Se durmió · seguir' : '❌ Bingo falso · seguir'}
          </button>
          <button
            disabled={busy || !verified}
            onClick={() => resolve(true)}
            className={`btn-gold rounded-2xl py-4 text-lg ${verified && result?.verdict !== 'valid' ? 'ring-2 ring-red-400' : ''}`}
            title={!verified ? 'Primero verifica su código' : undefined}
          >
            {verified && result?.verdict !== 'valid' ? 'Dar como ganador de todas formas' : '🏆 Confirmar ganador'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

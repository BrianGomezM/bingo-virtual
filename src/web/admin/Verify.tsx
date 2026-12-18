import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { PATTERN_BY_ID, calledSet } from '../../shared/bingo.ts';
import type { VerifyResult } from '../../shared/protocol.ts';
import { CardGrid } from '../components/CardGrid.tsx';
import { PatternMini } from '../components/PatternMini.tsx';
import { call } from '../lib/socket.ts';
import { useGame } from '../lib/socket.ts';

/** Campo para digitar el código de una tabla y verificarla al instante. */
export function VerifyForm({
  claimId,
  suggestedCode,
  onResult,
  autoFocus,
}: {
  claimId?: string;
  suggestedCode?: string;
  onResult: (r: VerifyResult) => void;
  autoFocus?: boolean;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  async function verify(value = code) {
    if (!value.trim()) return;
    setBusy(true);
    const r = await call('admin:verify', { code: value, claimId });
    setBusy(false);
    onResult(r as unknown as VerifyResult);
  }

  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        <input
          ref={input}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Código, ej: 07-K3QX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-3 font-mono text-xl tracking-widest outline-none focus:border-amber-300"
        />
        <button disabled={busy || !code.trim()} className="btn-gold rounded-xl px-5 text-lg">
          {busy ? '…' : 'Verificar'}
        </button>
      </form>
      {suggestedCode && (
        <button
          type="button"
          className="mt-2 text-sm text-violet-200/70 underline decoration-dotted"
          onClick={() => {
            setCode(suggestedCode);
            void verify(suggestedCode);
          }}
        >
          Usar el código de su celular ({suggestedCode})
        </button>
      )}
    </div>
  );
}

/** Muestra la tabla reconstruida, con lo cantado y la figura ganadora resaltada. */
export function VerifyView({ result }: { result: VerifyResult }) {
  const drawn = useGame((s) => s.state?.drawn ?? []);
  const wild = useGame((s) => s.state?.config.wild ?? false);
  if (!result.ok) {
    return (
      <motion.div initial={{ x: -8 }} animate={{ x: [8, -6, 4, 0] }} className="rounded-2xl bg-red-500/25 p-4 text-center text-lg text-red-100">
        ❌ {result.error}
      </motion.div>
    );
  }
  // Lo que contaba al momento del canto (balotas + comodines).
  const considered = calledSet(drawn.slice(0, result.drawnCount ?? drawn.length), wild);
  const verdict = result.verdict!;
  const banner =
    verdict === 'valid'
      ? { cls: 'bg-emerald-500 text-white', text: '✅ ¡TABLA GANADORA!' }
      : verdict === 'sleeping'
        ? { cls: 'bg-indigo-500 text-white', text: `😴 Tenía figura, pero se durmió (${result.lateBy} ${result.lateBy === 1 ? 'balota' : 'balotas'} tarde)` }
        : { cls: 'bg-red-500 text-white', text: '❌ No tiene la figura' };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xl font-semibold">{result.playerName}</div>
          <div className="font-mono text-violet-200/70">{result.code}</div>
        </div>
        {result.patternId && (
          <div className="flex items-center gap-2 text-sm">
            <PatternMini mask={result.mask} size={36} />
            {PATTERN_BY_ID[result.patternId].name}
          </div>
        )}
      </div>
      <div className={`rounded-2xl px-4 py-3 text-center text-xl font-bold ${banner.cls}`}>{banner.text}</div>
      <CardGrid card={result.card!} drawn={considered} highlight={result.mask} variant="verify" className="mx-auto max-w-sm" />
      <p className="text-center text-xs text-violet-200/60">
        Coloreado = número cantado · Dorado = figura · Se revisaron {result.drawnCount} balotas
      </p>
    </motion.div>
  );
}

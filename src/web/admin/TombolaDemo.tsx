import { useCallback, useRef, useState } from 'react';
import Tombola from './Tombola.tsx';
import { ballLabel } from '../../shared/bingo.ts';
import { colorOf } from '../lib/colors.ts';

const ALL = Array.from({ length: 75 }, (_, i) => i + 1);

/** Página de prueba de la tómbola: /dev/tombola */
export default function TombolaDemo() {
  const [remaining, setRemaining] = useState<number[]>(ALL);
  const [drawing, setDrawing] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [quality, setQuality] = useState<'high' | 'low'>('high');
  const [log, setLog] = useState<string[]>([]);
  const [phone, setPhone] = useState(false);

  const draw = () => {
    if (drawing !== null || remaining.length === 0) return;
    const n = remaining[Math.floor(Math.random() * remaining.length)];
    setLog((l) => [`sacar ${n}`, ...l].slice(0, 6));
    setDrawing(n);
  };

  const drawingRef = useRef<number | null>(null);
  drawingRef.current = drawing;

  const onDrawDone = useCallback(() => {
    const d = drawingRef.current;
    setLog((l) => [`onDrawDone(${d})`, ...l].slice(0, 6));
    // Simula el "revelar" del servidor un momento después.
    setTimeout(() => {
      if (d !== null) {
        setRemaining((r) => r.filter((x) => x !== d));
        setHistory((h) => [d, ...h]);
      }
      setDrawing(null);
    }, 1800);
  }, []);

  return (
    <div className="flex h-full flex-col gap-3 p-3 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-gold-gradient text-2xl sm:text-3xl">Tómbola · demo</h1>
        <button className="btn-gold rounded-2xl px-5 py-3 text-lg" onClick={draw} disabled={drawing !== null || remaining.length === 0}>
          {drawing !== null ? 'Girando…' : 'Sacar balota'}
        </button>
        <button className="btn-ghost rounded-xl px-4 py-2" onClick={() => setQuality((q) => (q === 'high' ? 'low' : 'high'))}>
          Calidad: {quality === 'high' ? 'alta (física)' : 'ligera'}
        </button>
        <button
          className="btn-ghost rounded-xl px-4 py-2"
          onClick={() => {
            setRemaining(ALL);
            setHistory([]);
            setDrawing(null);
          }}
        >
          Reiniciar
        </button>
        <button className="btn-ghost rounded-xl px-4 py-2" onClick={() => setPhone((p) => !p)}>
          {phone ? 'Vista ancha' : 'Vista celular'}
        </button>
        <span className="text-sm text-white/60">{remaining.length} balotas en el bombo</span>
      </header>

      <div
        className={`glass relative min-h-0 flex-1 overflow-hidden rounded-3xl ${phone ? 'mx-auto w-[360px] max-h-[640px]' : 'w-full'}`}
      >
        <Tombola remaining={remaining} drawing={drawing} onDrawDone={onDrawDone} quality={quality} />
      </div>

      <footer className="flex flex-wrap items-center gap-2">
        {history.slice(0, 12).map((n) => (
          <span
            key={n}
            className="rounded-full px-3 py-1 text-sm font-bold"
            style={{ background: colorOf(n).base, color: '#fff' }}
          >
            {ballLabel(n)}
          </span>
        ))}
        <span className="ml-auto font-mono text-xs text-white/40">{log.join(' · ')}</span>
      </footer>
    </div>
  );
}

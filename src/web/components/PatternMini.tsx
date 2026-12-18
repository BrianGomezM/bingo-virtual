import { useEffect, useState } from 'react';
import { FREE_INDEX, PATTERN_BY_ID, masksFor, previewMask, type PatternId } from '../../shared/bingo.ts';

interface Props {
  id?: PatternId;
  mask?: number;
  size?: number;
  className?: string;
  /** Recorre todas las posiciones válidas de la figura (p. ej. las 12 líneas). */
  animate?: boolean;
  /** Bingo loco: al animar, incluye las figuras giradas. */
  crazy?: boolean;
}

/** Dibujo en miniatura de una figura ganadora. */
export function PatternMini({ id, mask, size = 44, className = '', animate = false, crazy = false }: Props) {
  const masks = id ? masksFor(id, crazy) : [];
  const cycling = animate && mask === undefined && masks.length > 1;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!cycling) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setStep((s) => s + 1), 900);
    return () => clearInterval(t);
  }, [cycling]);

  const m = mask ?? (cycling ? masks[step % masks.length] : id ? previewMask(id) : 0);
  return (
    <div
      className={`grid shrink-0 grid-cols-5 gap-[2px] rounded-md bg-black/30 p-[3px] ${className}`}
      style={{ width: size, height: size }}
      title={id ? PATTERN_BY_ID[id].name : undefined}
      aria-hidden
    >
      {Array.from({ length: 25 }, (_, i) => (
        <div
          key={i}
          className="rounded-[2px] transition-colors duration-300"
          style={{
            background: m & (1 << i) ? '#fbbf24' : i === FREE_INDEX ? '#ffffff30' : '#ffffff18',
            boxShadow: m & (1 << i) ? '0 0 4px #fbbf24aa' : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function patternNames(ids: PatternId[]) {
  return ids.map((id) => PATTERN_BY_ID[id].name).join(' · ');
}

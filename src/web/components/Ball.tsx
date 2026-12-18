import { letterOf } from '../../shared/bingo.ts';
import { colorOf } from '../lib/colors.ts';

interface BallProps {
  n: number;
  /** Diámetro en px o cualquier unidad CSS. */
  size?: number | string;
  className?: string;
  showLetter?: boolean;
}

/** Balota 2D brillante (CSS puro, liviana para celulares). */
export function Ball({ n, size = 64, className = '', showLetter: wantLetter = true }: BallProps) {
  // En balotas pequeñas la letra no se alcanza a leer: solo el número.
  const showLetter = wantLetter && (typeof size !== 'number' || size >= 56);
  const c = colorOf(n);
  const dim = typeof size === 'number' ? `${size}px` : size;
  return (
    <div
      className={`relative grid shrink-0 place-items-center rounded-full select-none ${className}`}
      style={{
        width: dim,
        height: dim,
        containerType: 'size',
        background: `radial-gradient(circle at 32% 28%, ${c.light} 0%, ${c.base} 38%, ${c.dark} 100%)`,
        boxShadow: `inset -0.05em -0.08em 0.2em #00000055, 0 0.3em 1em -0.2em ${c.base}aa`,
      }}
      aria-label={`${letterOf(n)} ${n}`}
    >
      <div
        className="grid place-items-center rounded-full bg-white leading-none text-slate-900"
        style={{ width: '62%', height: '62%', boxShadow: 'inset 0 -0.15em 0.4em #0000002a' }}
      >
        <div className="flex flex-col items-center">
          {showLetter && (
            <span className="font-display" style={{ fontSize: '13cqw', color: c.dark, marginBottom: '1cqw' }}>
              {letterOf(n)}
            </span>
          )}
          <span className="font-display" style={{ fontSize: showLetter ? '24cqw' : '30cqw' }}>
            {n}
          </span>
        </div>
      </div>
      {/* brillo */}
      <div
        className="pointer-events-none absolute rounded-full"
        style={{ top: '8%', left: '18%', width: '34%', height: '20%', background: 'radial-gradient(#ffffffcc, #ffffff00 70%)' }}
      />
    </div>
  );
}

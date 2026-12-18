import { FREE_INDEX, PATTERN_BY_ID, previewMask, type PatternId } from '../../shared/bingo.ts';

interface Props {
  id?: PatternId;
  mask?: number;
  size?: number;
  className?: string;
}

/** Dibujo en miniatura de una figura ganadora. */
export function PatternMini({ id, mask, size = 44, className = '' }: Props) {
  const m = mask ?? (id ? previewMask(id) : 0);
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
          className="rounded-[2px]"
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

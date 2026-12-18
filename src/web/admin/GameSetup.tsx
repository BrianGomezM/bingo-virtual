import { useState } from 'react';
import { PATTERNS, PATTERN_BY_ID, PATTERN_GROUPS, type PatternGroup, type PatternId } from '../../shared/bingo.ts';
import type { GameConfig } from '../../shared/protocol.ts';
import { PatternMini } from '../components/PatternMini.tsx';
import { sfx } from '../lib/fx.ts';

/** Selector de figuras agrupado (Clásicas · Figuras · Letras). En progresivo muestra el orden. */
export function PatternPicker({
  value,
  onChange,
  ordered = false,
  compact = false,
}: {
  value: PatternId[];
  onChange: (ids: PatternId[]) => void;
  /** Modo progresivo: el orden de selección es el orden de las etapas. */
  ordered?: boolean;
  compact?: boolean;
}) {
  const [group, setGroup] = useState<PatternGroup>('clasicas');
  const [rolling, setRolling] = useState<PatternId | null>(null);

  const toggle = (id: PatternId) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  /** Figura sorpresa: una ruleta rápida y se elige una al azar. */
  const surprise = () => {
    if (rolling) return;
    const pool = PATTERNS.filter((p) => p.id !== 'llena');
    let i = 0;
    const spins = 14;
    const tick = () => {
      const pick = pool[Math.floor(Math.random() * pool.length)].id;
      setRolling(pick);
      sfx.pop();
      if (++i < spins) setTimeout(tick, 60 + i * 12);
      else {
        setTimeout(() => setRolling(null), 900);
        setGroup(PATTERN_BY_ID[pick].group);
        onChange([pick]);
        sfx.ding();
      }
    };
    tick();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {PATTERN_GROUPS.map((g) => {
          const count = value.filter((id) => PATTERN_BY_ID[id].group === g.id).length;
          return (
            <button
              key={g.id}
              onClick={() => setGroup(g.id)}
              className={`rounded-full px-3 py-1.5 text-sm ${group === g.id ? 'bg-white/20 font-semibold' : 'bg-white/6 text-white/70'}`}
            >
              {g.name}
              {count > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-amber-950">{count}</span>}
            </button>
          );
        })}
        <button onClick={surprise} className="btn-ghost ml-auto rounded-full px-3 py-1.5 text-sm font-semibold" title="Elegir una figura al azar">
          🎲 Figura sorpresa
        </button>
      </div>

      {rolling && (
        <div className="mt-3 flex items-center justify-center gap-3 rounded-2xl bg-amber-400/15 p-3 ring-2 ring-amber-300">
          <PatternMini id={rolling} size={56} />
          <span className="font-display text-xl text-amber-200">{PATTERN_BY_ID[rolling].name}</span>
        </div>
      )}

      <div className={`mt-3 grid gap-2 ${compact ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4'}`}>
        {PATTERNS.filter((p) => p.group === group).map((p) => {
          const pos = value.indexOf(p.id);
          const on = pos >= 0;
          return (
            <button
              key={p.id}
              onClick={() => toggle(p.id)}
              title={p.description}
              className={`relative flex items-center gap-2 rounded-xl p-2 text-left text-sm transition ${
                on ? 'bg-amber-400/20 ring-2 ring-amber-300' : 'bg-white/6 ring-1 ring-white/10 hover:bg-white/10'
              }`}
            >
              <PatternMini id={p.id} size={compact ? 28 : 34} />
              <span className="leading-tight">{p.name}</span>
              {on && ordered && (
                <span className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-amber-400 text-xs font-bold text-amber-950">
                  {pos + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-2 text-sm text-violet-200/70">
        {value.length === 0
          ? 'Elige al menos una figura.'
          : ordered
            ? `Etapas: ${value.map((id, i) => `${i + 1}. ${PATTERN_BY_ID[id].name}`).join(' → ')}`
            : `Gana: ${value.map((id) => PATTERN_BY_ID[id].name).join(' o ')}`}
      </div>
    </div>
  );
}

/** Modos de juego: normal/progresivo, loco, comodín y relámpago. */
export function ModesPicker({ cfg, save }: { cfg: GameConfig; save: (c: Partial<GameConfig>) => void }) {
  const [limit, setLimit] = useState(String(cfg.quickLimit || 50));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['normal', '🎯 Normal', 'Gana quien complete cualquiera de las figuras elegidas'],
            ['progresivo', '🪜 Progresivo', 'Las figuras se juegan por etapas, en el orden en que las elijas'],
          ] as const
        ).map(([mode, label, help]) => (
          <button
            key={mode}
            onClick={() => save({ mode })}
            className={`rounded-xl p-3 text-left ${cfg.mode === mode ? 'bg-amber-400/20 ring-2 ring-amber-300' : 'bg-white/6 ring-1 ring-white/10'}`}
          >
            <div className="font-semibold">{label}</div>
            <div className="text-xs text-violet-200/70">{help}</div>
          </button>
        ))}
      </div>
      {cfg.mode === 'progresivo' && (
        <button
          className="text-sm text-amber-200 underline decoration-dotted"
          onClick={() => save({ patternIds: ['linea', 'dobleLinea', 'llena'] })}
        >
          Usar el clásico: Línea → Doble línea → Tabla llena
        </button>
      )}

      <Toggle
        on={cfg.crazy}
        onChange={(v) => save({ crazy: v })}
        title="🔄 Bingo loco"
        help="La figura también vale girada (de lado o de cabeza). Ideal con cometa, flecha, letras…"
      />
      <Toggle
        on={cfg.wild}
        onChange={(v) => save({ wild: v })}
        title="🃏 Comodín"
        help="La primera balota elige un dígito: todos los números que terminen igual cuentan como cantados."
      />
      <div className={`rounded-xl p-3 ${cfg.quickLimit > 0 ? 'bg-amber-400/10 ring-1 ring-amber-300/60' : 'bg-white/6 ring-1 ring-white/10'}`}>
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={cfg.quickLimit > 0}
            onChange={(e) => save({ quickLimit: e.target.checked ? Number(limit) || 50 : 0 })}
            className="h-5 w-5 accent-amber-400"
          />
          <span className="font-semibold">⚡ Tabla llena relámpago</span>
        </label>
        <div className="mt-1 flex flex-wrap items-center gap-2 pl-8 text-sm text-violet-200/80">
          Premio especial si alguien llena la tabla en
          <input
            value={limit}
            inputMode="numeric"
            onChange={(e) => setLimit(e.target.value.replace(/\D/g, '').slice(0, 2))}
            onBlur={() => cfg.quickLimit > 0 && save({ quickLimit: Number(limit) || 50 })}
            className="w-14 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-center"
          />
          balotas o menos. Requiere jugar “Tabla llena”.
        </div>
      </div>
    </div>
  );
}

function Toggle({ on, onChange, title, help }: { on: boolean; onChange: (v: boolean) => void; title: string; help: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ${on ? 'bg-amber-400/10 ring-1 ring-amber-300/60' : 'bg-white/6 ring-1 ring-white/10'}`}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 accent-amber-400" />
      <span>
        <span className="font-semibold">{title}</span>
        <span className="block text-sm text-violet-200/70">{help}</span>
      </span>
    </label>
  );
}

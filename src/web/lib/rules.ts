import { wildDigit, type Rules } from '../../shared/bingo.ts';
import type { PublicState } from '../../shared/protocol.ts';

/** Reglas vigentes de la jugada, tal como las evalúa el servidor. */
export function rulesOf(state: PublicState): Rules {
  return { patternIds: state.active, crazy: state.config.crazy, wild: state.config.wild };
}

export interface ModeBadge {
  icon: string;
  text: string;
  help: string;
}

/** Etiquetas cortas de los modos activos, para mostrarlas a todos. */
export function modeBadges(state: PublicState): ModeBadge[] {
  const c = state.config;
  const out: ModeBadge[] = [];
  if (c.mode === 'progresivo') {
    out.push({
      icon: '🪜',
      text: `Etapa ${state.stage + 1} de ${c.patternIds.length}`,
      help: 'Progresivo: las figuras se juegan en orden, sin borrar la tabla. Al haber ganador se pasa a la siguiente.',
    });
  }
  if (c.crazy) out.push({ icon: '🔄', text: 'Loco', help: 'Bingo loco: la figura también vale girada (de lado o de cabeza).' });
  if (c.wild) {
    const d = wildDigit(state.drawn);
    out.push({
      icon: '🃏',
      text: d === null ? 'Comodín' : `Comodín: terminan en ${d}`,
      help:
        d === null
          ? 'Comodín: la primera balota elige un dígito y todos los números que terminen igual cuentan como cantados.'
          : `Comodín: todos los números que terminan en ${d} cuentan como cantados. ¡Márcalos!`,
    });
  }
  if (c.quickLimit > 0 && state.active.includes('llena')) {
    const left = c.quickLimit - state.drawn.length;
    out.push({
      icon: '⚡',
      text: left > 0 ? `Relámpago: quedan ${left}` : 'Relámpago terminado',
      help: `Tabla llena relámpago: premio especial si alguien llena la tabla en ${c.quickLimit} balotas o menos.`,
    });
  }
  return out;
}

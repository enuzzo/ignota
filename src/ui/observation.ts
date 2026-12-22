import type { Creature } from '../creature/creature';
import type { Microscope } from '../micro/scope';

type Reading = [english: string, italian: string];
export interface Observation {
  motus: Reading;
  method: Reading;
}

export function underLens({ plan, mode, family, genome, palette }: Creature): Observation {
  // Behaviour lets the swim gait vary, except for the dedicated Pisces stroke.
  const gait = mode === 'swim' ? (family === 'pisces' ? 'undulate' : genome.move.gait) : mode;
  const motus: Reading = gait === 'rooted' ? ['Sessile', 'Sessile']
    : plan === 'bell' ? (gait === 'jet' ? ['Bell pulses', 'Pulsazioni'] : ['Pulsing drift', 'Deriva pulsante'])
    : gait === 'jet' ? ['Jet propulsion', 'A getto']
    : gait === 'drift' ? ['Drift', 'Alla deriva'] : ['Undulation', 'Ondulazione'];
  return { motus, method: palette.night ? ['Macro · night', 'Macro · notte'] : ['Macro · day', 'Macro · giorno'] };
}

export const underScope = ({ motus, method }: Microscope): Observation => ({ motus, method });

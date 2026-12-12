import type { Creature } from '../creature/creature';
import type { microscope } from '../micro/sem';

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

export function underScope({ plan, technique, substrate }: ReturnType<typeof microscope>): Observation {
  const motus: Reading = plan === 'valve' ? ['Still', 'Immobile']
    : substrate === 'membrane' ? ['Attached', 'Ancorato']
    : plan === 'helix' ? ['Axial roll', 'Rotazione assiale']
    : technique === 'DF' ? ['Ciliary beat', 'Battito ciliare'] : ['Drift', 'Alla deriva'];
  return { motus, method: technique === 'DF' ? ['Dark field', 'Campo scuro']
    : substrate === 'membrane' ? ['SEM · on film', 'SEM · membrana'] : ['SEM · suspended', 'SEM · sospensione'] };
}

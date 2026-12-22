import type { MicroForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import type { Life, Room } from './life';
import { fluentia } from './amoeba';
import { bacilli, catena, spirilla } from './bacteria';
import { buccina, campanella } from './bells';
import { corona } from './corona';
import { globatoria } from './globe';
import { lancea } from './lancea';
import { lobata } from './lobata';
import { mitotica } from './mitosis';
import { rotatoria } from './rotor';
import { silica } from './silica';
import { capsida, fusiformia, phagi } from './virus';

export const families: Record<MicroForm, { build: (g: Genome) => Life; rows?: number; room?: Room }> = {
  lance: { build: lancea, rows: 13 },
  corona: { build: corona },
  lobe: { build: lobata },
  valve: { build: silica },
  rod: { build: bacilli, room: { skins: 40000, nuclei: 420 } },
  chain: { build: catena },
  helix: { build: spirilla },
  phage: { build: phagi },
  capsid: { build: capsida, room: { grains: 5600 } },
  spindle: { build: fusiformia },
  flow: { build: fluentia },
  stalk: { build: campanella },
  globe: { build: globatoria },
  rotor: { build: rotatoria, room: { nuclei: 700 } },
  mitosis: { build: mitotica, room: { threads: 30000, nuclei: 4200, skins: 36000 } },
  horn: { build: buccina, rows: 11 },
};

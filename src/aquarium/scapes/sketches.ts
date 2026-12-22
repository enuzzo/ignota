import { fresh } from './sketches-fresh';
import { more } from './sketches-fresh2';
import { sea } from './sketches-sea';
import { ignota } from './sketches-ignota';
import type { Scape } from './kit';
export const scapes: Scape[] = [...fresh, ...more, ...sea, ...ignota];

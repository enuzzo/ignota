import type { LandFamily } from '../../genome/landFamilies';
import type { Builder } from './specimen';
import { crozier } from './families/crozier';

export { buildSpecimen } from './specimen';

export const TERRA: Partial<Record<LandFamily, Builder>> = { crozier };

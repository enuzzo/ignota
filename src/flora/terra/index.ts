import type { LandFamily } from '../../genome/landFamilies';
import type { Builder } from './specimen';
import { bracket } from './families/bracket';
import { crozier } from './families/crozier';
import { crawler } from './families/crawler';
import { crystal } from './families/crystal';
import { ghost } from './families/ghost';
import { lichen } from './families/lichen';
import { orchid } from './families/orchid';
import { plasmodium } from './families/plasmodium';
import { seedhead } from './families/seedhead';
import { slug } from './families/slug';
import { succulent } from './families/succulent';
import { sundew } from './families/sundew';
import { walker } from './families/walker';

export { buildSpecimen } from './specimen';

export const TERRA: Partial<Record<LandFamily, Builder>> = { crozier, orchid, sundew, plasmodium, lichen, bracket, succulent, seedhead, ghost, crystal, crawler, slug, walker };

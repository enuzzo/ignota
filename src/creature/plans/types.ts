import type { Vector3 } from 'three/webgpu';
import type { LiveryKind, PlanKind } from '../../genome/genome';
import type { Rigging } from '../../motion/rig';
import type { MotionSpec } from '../../motion/sway';
import type { ElementKind } from '../elements';
import type { FrillSpec } from '../frill';
import type { TissueSpec } from '../tissue';
import { Body, type SurfaceSample } from '../parts';

/** How the animal moves: strokes along its body, pulses a bell, drifts, or stays rooted. */
export type MotionMode = 'swim' | 'jet' | 'drift' | 'rooted';

export interface Zone {
  /** The organ grown here; null leaves the skin bare. */
  kind: ElementKind | null;
  /** Colour slot (0 the main coat; later slots lean to the pattern colour). */
  slot: number;
  /** Spacing as a multiple of the kind's own, and length as a multiple of its usual. */
  spacing?: number;
  size?: number;
  /** Comb towards growing u (tangent of an angle), instead of the cover gene's sweep. */
  sweep?: number;
  /** A direction in creature space the organs lean towards, and how far (0..1). */
  lean?: [number, number, number];
  leanBy?: number;
  /** Grains of the carpet in the gaps (also on bare skin). Default true. */
  carpet?: boolean;
  /**
   * Colour roles of the organs here, one drawn per organ: 0 main (skin), 1 second (mark), up to
   * 2 the accent (the tip colour). Overrides the slot's tone.
   */
  tones?: number[];
  /** What the organs here do of their own accord (motion/sway.ts ORGAN_MOTION). */
  motion?: number;
}

/** Organs set in a row round a part at one u (or a single one, count 1). */
export interface Ring {
  part: number;
  u: number;
  count: number;
  /** Angle of the first one, radians. */
  phase: number;
  kind: ElementKind;
  width: number;
  length: number;
  /** Length varies by up to this share between neighbours. */
  ragged?: number;
  slot: number;
  /** Colour role, overriding the slot's tone. */
  tone?: number;
  /** What these organs do of their own accord (motion/sway.ts ORGAN_MOTION). */
  motion?: number;
  /** Direction of the organ from its root sample. */
  axis(at: SurfaceSample, out: [number, number, number]): void;
}

export interface Plan {
  kind: PlanKind;
  mode: MotionMode;
  body: Body;
  zones: Zone[];
  /** Weights over `zones` at a place of the body (summing to 1). */
  zoneAt(at: SurfaceSample, u: number, around: number, out: number[]): void;
  rings: Ring[];
  frills: FrillSpec[];
  /** The body the coat is shared out over, if parts of it have been reshaped since: its organs keep their places. */
  sown?: Body;
  /** Element budget of the sown coat. */
  budget: number;
  /** Shorten sown organs that would grow into another part (or a valley of their own). */
  room: boolean;
  /** Relaxation rounds of the scatter (default 5): dense coats settle with fewer. */
  relax?: number;
  /** Plan motions (bell pulse, coil breathing, margin ripple, organ beats). */
  motion?: MotionSpec;
  /** Joints (motion/rig.ts): the parts say in `joint` or `furl` what carries them. */
  rig?: Rigging;
  /** Light of its own: the colour of the body's `aux` glow (linear RGB, may pass 1). */
  glow?: { lit?: [number, number, number] };
  /** A livery family every animal of the plan wears, whatever its pattern gene says. */
  livery?: LiveryKind;
  /** Clear tissue: how much of the water shows through where the skin faces the eye (0..0.8). */
  clear?: number;
  /** Always wears the abyssal palette (a species drawn from the deep-sea references). */
  abyss?: boolean;
  /** The body carries its own anatomy and skin (creature/anatomy.ts, tissue.ts) instead of the common flesh. */
  tissue?: TissueSpec;
  /** The real family drawn on, and how it is altered ('true' when it is not), for the review. */
  family?: string;
  /** What a lens goes to on a plan without eyes (creature.ts `sights`), in the plan's own space. */
  sights?: Vector3[];
  oddity?: string;
}

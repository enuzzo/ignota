import type { Vector3 } from 'three/webgpu';

/**
 * What a walking animal can tell of its own legs, for whoever wants to measure it
 * (tools/gait-check.mjs). The numbers are the live ones the animation writes; nothing on the page reads them.
 */
export interface GaugedLeg {
  /** First bone of the leg, and how many follow each other from hip to claw. */
  first: number;
  joints: number;
  /** The foot carries weight now, and must not move over the ground. */
  standing: boolean;
  /** The claw, weave space. */
  tip: Vector3;
  /** How far the leg falls short of its own foot, world units: anything over 0 is a leg pulled apart. */
  gap?: number;
  /** What each joint allows, degrees: how far the next part may be bent down (-) and up (+) in the plane of the leg. */
  limits?: readonly (readonly [number, number])[];
}
export interface Gauge { legs: GaugedLeg[] }

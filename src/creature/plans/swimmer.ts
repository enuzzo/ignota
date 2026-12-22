import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { ElementKind } from '../elements';
import type { FrillSpec } from '../frill';
import { Body, smooth } from '../parts';
import { shapeBody, swimmerPart } from '../shape';
import { TAU, V, choose } from './shared';
import type { Plan, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Swimmer: today's tube, crown, back, flanks and belly

/** The first slot (the main coat) comes from the cover gene's family. */
const MAIN: Record<Genome['cover']['kind'], ElementKind[]> = {
  tentacle: ['finger', 'finger', 'tentacle', 'rod', 'finger'],
  club: ['knob', 'knob', 'rod', 'paddle'],
  cilia: ['bristle', 'bristle', 'cilia'],
  frond: ['frond', 'finger', 'paddle'],
};
/** Pools of the other slots: the second leans to hollow mouths, the rest mix round things in. */
const POOLS: ElementKind[][] = [
  ['straw', 'straw', 'cup', 'trumpet', 'straw', 'drum', 'cup'],
  ['bead', 'knob', 'spine', 'cup', 'rod', 'paddle', 'finger', 'straw'],
  ['straw', 'bead', 'bristle', 'trumpet', 'drum', 'spine', 'cup'],
];
/** Which slot each zone wears (crown, back, flanks, belly), by number of kinds. */
const LAYOUTS: Record<number, [number, number, number, number][]> = {
  2: [[1, 1, 0, 0], [0, 1, 0, 0], [1, 0, 0, 1], [1, 0, 0, 0]],
  3: [[2, 1, 0, 0], [1, 2, 0, 1], [2, 0, 0, 1], [2, 1, 0, 2]],
  4: [[3, 1, 0, 2], [2, 1, 0, 3], [3, 2, 0, 1]],
};

/**
 * Veils of a swimmer: thin, translucent fins rooted along the body and trailing towards the
 * tail (the layered sheets of the deep-water references: a dorsal crest, paired flank veils, a
 * ventral keel). Each is a frill whose root points carry their own place along the body, so the
 * sheet strokes with the spine under it. All draws are keyed on the plan key: no gene moves.
 */
interface VeilLine { around: number; from: number; to: number }
function swimmerVeils(shape: ReturnType<typeof shapeBody>, pk: number, bend: number, organ: number, curl: number): { frills: FrillSpec[]; lines: VeilLine[] } {
  if (unitAt(pk, 200, 0) > 0.78) return { frills: [], lines: [] };
  let widest = 0;
  for (let i = 0; i <= 40; i++) widest = Math.max(widest, shape.radius(i / 40, 0));
  const lush = unitAt(pk, 200, 1), sets: { around: number; gain: number; from: number; to: number }[] = [];
  const dorsal = unitAt(pk, 201, 0) < 0.7, flanks = unitAt(pk, 201, 1) < 0.75, keel = unitAt(pk, 201, 2) < 0.3;
  const drop = 0.25 + 0.35 * unitAt(pk, 202, 0);
  if (dorsal || !flanks) sets.push({ around: Math.PI / 2, gain: 1, from: 0.1 + 0.15 * unitAt(pk, 202, 1), to: 0.97 });
  if (flanks) for (const side of [0, 1]) {
    sets.push({ around: side ? Math.PI + drop : -drop, gain: 1.15, from: 0.16 + 0.2 * unitAt(pk, 203, 0), to: 0.99 });
  }
  if (keel) sets.push({ around: -Math.PI / 2, gain: 0.7, from: 0.3, to: 0.95 });
  const n = 150, out: FrillSpec[] = [];
  sets.forEach((set, k) => {
    const points: Vector3[] = [], outs: Vector3[] = [], width: number[] = [], gs: number[] = [], centres: Vector3[] = [];
    // A coiled or twisted spine fans the sheet's rulings together: it carries narrower veils.
    // It must also stand clear of the coat, or it is lost among the organs.
    const reach = Math.min(Math.max((widest * (0.8 + 1.1 * lush) * set.gain) / (1 + 0.55 * bend), organ * 1.5 * set.gain), widest * 2.3);
    // The free edge is cut into a few lobes of uneven length, each drawn out to a point.
    const lobes = 2 + Math.floor(unitAt(pk, 208, k % 3) * 4.999), lph = unitAt(pk, 209, k) * TAU, cut = 0.25 + 0.4 * unitAt(pk, 210, k % 3);
    // Where the sheet is widest along its run: mid-body crests or veils that grow to the tail.
    const peak = 0.45 + 0.5 * unitAt(pk, 204, k % 3);
    let mean = 0;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), u = set.from + (set.to - set.from) * t;
      const f = shape.frame(u), r = shape.radius(u, set.around);
      const dir = f.side.clone().multiplyScalar(Math.cos(set.around)).addScaledVector(f.up, Math.sin(set.around));
      // Each rib stays in its spinal cross-section. The swing is bounded to
      // < 0.39 radians per side, even at an unusually deep pleat. The closest
      // two roots (flank and keel) are always at least 0.97 radians apart.
      const rise = t < peak ? Math.sin((Math.PI / 2) * (t / peak)) ** 0.8 : 0.35 + 0.65 * Math.cos((Math.PI / 2) * ((t - peak) / (1 - peak + 1e-3)));
      const q = t * lobes + 0.35 * Math.sin(t * 5 + lph);
      const lobe = 1 - cut * (1 - Math.abs(Math.sin(Math.PI * q)) ** 0.6) * (0.6 + 0.4 * Math.sin(2.3 * Math.floor(q) + lph));
      // Low where it leaves the head, never wider than the body there can carry.
      // An offset surface folds over at the local radius of curvature (see
      // shapeBody). Keep headroom there for both the pleat and the stroke.
      const limit = .67 * shape.length / Math.max(.001, curl * (.4 + 1.2 * u));
      const w = Math.min(reach * (0.04 + 0.96 * rise) * lobe, 3.4 * r + 0.1 * reach, Math.max(.24 * r, limit - .8 * r));
      points.push(f.point.clone().addScaledVector(dir, r * 0.8));
      outs.push(dir);
      width.push(w); gs.push(u); centres.push(f.point);
      mean += w / n;
    }
    const run = shape.length * (set.to - set.from);
    out.push({
      points, out: outs, width, closed: false, folds: Math.max(3, Math.round(run / (mean * (2.2 + 1.6 * unitAt(pk, 205, k % 3))))),
      swing: 0.1 + 0.1 * unitAt(pk, 206, k % 3), phase: unitAt(pk, 207, k) * TAU, free: 1, centre: V(0, 0, 0), g: 0.5,
      thick: 0.012 * widest, gs, centres, ruling: 'spinal',
    });
  });
  return { frills: out, lines: sets };
}

export function swimmer(genome: Genome, pk: number): Plan {
  const { organs, cover } = genome;
  const shape = shapeBody(genome.body);
  const body = new Body([swimmerPart(shape)], { origin: V(0, 0, 0), dir: V(-1, 0, 0), length: 1 });
  const count = Math.min(Math.max(Math.round(organs.kinds), 2), 4);
  const used: ElementKind[] = [];
  const units = [organs.first, organs.second, organs.third, organs.fourth];
  const slots: ElementKind[] = [choose(MAIN[cover.kind], units[0], used)];
  for (let s = 1; s < count; s++) slots.push(choose(POOLS[s - 1], units[s], used));
  const layouts = LAYOUTS[count];
  const layout = layouts[Math.min(Math.floor(organs.layout * layouts.length), layouts.length - 1)];
  const ph = [0, 1, 2, 3].map((i) => unitAt(organs.borders, i, 3) * TAU);
  const crownEnd = 0.08 + 0.16 * (cover.crown > 0 ? cover.crown : 0.35);
  const z = [0, 0, 0, 0];
  const veils = swimmerVeils(shape, pk, Math.abs(genome.body.curl) + Math.abs(genome.body.twist), cover.length * genome.body.length, Math.abs(genome.body.curl));
  const zones: Zone[] = slots.map((kind, slot) => ({ kind, slot }));
  // Bare skin in a corridor along each veil's root, so the sheet is seen from root to edge.
  const bare = zones.length;
  if (veils.lines.length > 0) zones.push({ kind: null, slot: 0, carpet: false });
  return {
    kind: 'swimmer', mode: 'swim', body, rings: [], frills: veils.frills, room: false,
    budget: 1100 + 1300 * organs.density,
    zones,
    zoneAt(_at, u, around, out) {
      // Head crown, back, flanks, belly, with borders that wander (a few slow sines, seeded).
      const wander = 0.6 * Math.sin(u * 3 * TAU + ph[0] + 1.7 * Math.sin(2 * around + ph[1])) + 0.4 * Math.sin(u * 7 * TAU + 3 * around + ph[2]);
      const crown = 1 - smooth(crownEnd - 0.035, crownEnd + 0.035, u + 0.025 * wander);
      const lift = Math.sin(around) + 0.16 * wander + 0.1 * Math.sin(u * 5 * TAU + ph[3]);
      const back = smooth(0.12, 0.5, lift), belly = smooth(0.12, 0.5, -lift);
      const rest = 1 - crown;
      z[0] = crown; z[1] = back * rest; z[2] = (1 - back - belly) * rest; z[3] = belly * rest;
      out.fill(0);
      let clear = 0;
      for (const line of veils.lines) {
        const d = Math.abs(Math.atan2(Math.sin(around - line.around), Math.cos(around - line.around)));
        clear = Math.max(clear, (1 - smooth(0.37, 0.56, d)) * smooth(line.from - 0.07, line.from, u) * (1 - smooth(line.to, line.to + 0.07, u)));
      }
      for (let k = 0; k < 4; k++) out[layout[k]] += z[k] * (1 - clear);
      if (clear > 0) out[bare] = clear;
    },
  };
}

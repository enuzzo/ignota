import { Color, Quaternion, Vector3 } from 'three/webgpu';
import type { Root } from '../carpet';
import { along } from '../shapes';
import type { Seed } from './seed';
import { type Dye, type Ink, UP, type Weave } from './weave';

/** Shapes the families share: blades, dew, twigs, logs, stones, fallen leaves. */
export const TAU = Math.PI * 2;
export const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Smooth noise from a few sines, -1..1, for lumps and margins. */
export const wob = (x: number, y: number, k: number) =>
  0.5 * Math.sin(x * 1.7 + k) * Math.cos(y * 2.3 - k * 1.3) + 0.3 * Math.sin(x * 4.1 - y * 3.3 + k * 2.1) + 0.2 * Math.sin(x * 8.3 + y * 7.1 + k * 3.7);

export interface BladeOptions {
  columns?: number;
  rows?: number;
  /** Depth of the trough across the blade (share of its width). */
  cup?: (t: number) => number;
  /** Ripples of the margin: height (share of the width) and waves along. */
  ruffle?: number;
  waves?: number;
  /** Shape of the margin itself: a factor on the width by side (-1, 1) and t. */
  margin?: (side: number, t: number) => number;
  salt?: number;
  /** Turn of the blade about its spine, radians, along t. */
  twist?: (t: number) => number;
  dye?: Dye;
}

/** A leaf, petal or sepal: a sheet that follows a spine, its face towards `face`. */
export function blade(w: Weave, spine: Vector3[], face: Vector3, width: (t: number) => number, o: BladeOptions = {}) {
  // Broad blades are woven finer than asked: a petal's outline is a curve, never a row of steps.
  const broad = (o.columns ?? 8) >= 10 ? 1.7 : 1, rows = Math.round((o.rows ?? 18) * broad), columns = Math.round((o.columns ?? 8) * (broad > 1 ? 1.4 : 1)), k = o.salt ?? 0;
  const at: Vector3[] = [], across: Vector3[] = [], normal: Vector3[] = [];
  let length = 0, wide = 0, straight = 0;
  const t = new Vector3();
  let n = face.clone().normalize();
  for (let j = 0; j <= rows; j++) wide = Math.max(wide, width(j / rows));
  for (let j = 0, p = along(spine, 0, new Vector3()); j < 12; j++) { const q = along(spine, (j + 1) / 12, new Vector3()); straight += q.distanceTo(p); p = q; }
  // Nothing that grows ends in a straight cut: a blade still broad at its tip closes in a half round, drawn by its last rows.
  const blunt = width(1), cut = blunt > wide * 0.1 ? Math.min(0.3, blunt * 1.2 / Math.max(straight, 1e-6)) : 0, tip = cut ? Math.max(2, Math.min(5, Math.round(rows * 0.3))) : 0;
  const when = Array.from({ length: rows + 1 }, (_, j) => (j <= rows - tip ? (1 - cut) * j / Math.max(1, rows - tip) : 1 - cut + cut * Math.sin(Math.PI / 2 * (j - rows + tip) / tip)));
  const closes = (v: number) => (v <= 1 - cut || !cut ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 1 + cut) / cut) ** 2)));
  for (let j = 0; j <= rows; j++) {
    at.push(along(spine, when[j], new Vector3()));
    if (j) length += at[j].distanceTo(at[j - 1]);
  }
  for (let j = 0; j <= rows; j++) {
    t.subVectors(at[Math.min(j + 1, rows)], at[Math.max(j - 1, 0)]).normalize();
    n = n.clone().addScaledVector(t, -n.dot(t)).normalize();
    const side = new Vector3().crossVectors(t, n);
    const turn = o.twist?.(when[j]) ?? 0;
    normal.push(n.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn)));
    across.push(side.multiplyScalar(Math.cos(turn)).addScaledVector(n, -Math.sin(turn)));
  }
  const dye = o.dye, inked: Dye | undefined = dye && cut ? (ink, u, v, p) => dye(ink, u, when[Math.round(v * rows)], p) : dye;
  w.grid(columns, rows, [2 * wide, length], (u, row, out) => {
    const j = Math.round(row * rows), v = when[j], s = u * 2 - 1;
    const half = Math.max(width(v) * closes(v), 1e-5) * (o.margin ? o.margin(s, v) : 1);
    const lift = (o.cup ? o.cup(v) * s * s : 0) + (o.ruffle ?? 0) * Math.abs(s) ** 2.5 * wob(v * (o.waves ?? 6) + s, s * 0.8, k);
    out.copy(at[j]).addScaledVector(across[j], s * half).addScaledVector(normal[j], lift * half);
  }, false, inked);
}

/**
 * The tube of a flower, or a pod that has opened: its wall runs out to a lobed lip, turns over it and goes back inside.
 * `radius` runs over t, 0 the foot and 1 the lip. A tube that simply stops has the edge of a cut pipe.
 */
export function trumpet(w: Weave, path: Vector3[], radius: (t: number) => number, o: { columns?: number; rows?: number; lobes?: number; deep?: number; pinch?: number; salt?: number; dye?: (ink: Ink, u: number, t: number, inside: boolean) => void } = {}) {
  const columns = o.columns ?? 12, rows = o.rows ?? 10, lip = Math.round(rows * 0.7), lobes = o.lobes ?? 5, deep = o.deep ?? 0.25, salt = o.salt ?? 0;
  const at: Vector3[] = [], ahead: Vector3[] = [], up: Vector3[] = [], side: Vector3[] = [], when: number[] = [];
  let length = 0, wide = 0, last = Math.abs(path[1].y - path[0].y) < 0.9 * path[1].distanceTo(path[0]) ? V(0, 1, 0) : V(1, 0, 0);
  for (let j = 0; j <= rows; j++) {
    const t = j <= lip ? j / lip : 1 - 0.5 * (j - lip) / (rows - lip), way = along(path, Math.min(1, t + 0.02), new Vector3()).sub(along(path, Math.max(0, t - 0.02), new Vector3())).normalize();
    when.push(t); at.push(along(path, t, new Vector3())); ahead.push(way);
    last = last.clone().addScaledVector(way, -last.dot(way)).normalize();
    up.push(last); side.push(new Vector3().crossVectors(last, way));
    if (j) length += at[j].distanceTo(at[j - 1]);
    wide = Math.max(wide, radius(t));
  }
  w.grid(columns, rows, [TAU * wide, length], (u, v, out) => {
    const j = Math.round(v * rows), t = when[j], a = u * TAU, late = ease(0.55, 1, t), wave = Math.cos(a * lobes + salt) + 0.35 * Math.sin(a * 2 + salt * 1.7);
    const r = radius(t) * (j > lip ? 0.84 : 1) * (1 + 0.14 * late * wave);
    out.copy(at[j]).addScaledVector(up[j], Math.cos(a) * r * (1 - (o.pinch ?? 0) * late)).addScaledVector(side[j], Math.sin(a) * r).addScaledVector(ahead[j], deep * radius(1) * late * wave);
  }, true, o.dye && ((ink, u, v) => { const j = Math.round(v * rows); o.dye!(ink, u, when[j], j > lip); }));
}

/** A drop of clear water lying on a surface, or hanging from it. */
export function dew(w: Weave, at: Vector3, normal: Vector3, r: number, tint = new Color(1, 1, 1), detail = 6) {
  const keep = { ...w.ink, colour: w.ink.colour.clone() };
  w.set({ colour: tint, glow: 10, gloss: 1, grain: 0, fuzz: 0, thick: r, layer: 'wax', worn: 0, swell: 0 });
  w.ball(at.clone().addScaledVector(normal, r * 0.55), r, { detail, axis: normal, long: 0.86 });
  w.set(keep);
}

/** How far the skin of a stone lies from its middle in a direction, before its size: a ball cut by a few planes. */
export function stoneSkin(salt: number): (dir: Vector3) => number {
  const planes = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4 + salt, y = Math.sin(i * 1.7 + salt * 3) * 0.8;
    return { n: V(Math.cos(a), y, Math.sin(a)).normalize(), d: 0.72 + 0.2 * Math.sin(i * 5.1 + salt) };
  });
  return (q) => {
    let r = 1;
    for (const p of planes) { const c = q.dot(p.n); if (c > 0.05) r = Math.min(r, p.d / c); }
    return r * (1 + 0.035 * wob(q.x * 5 + q.y * 3, q.z * 5, salt));
  };
}

const LICHEN = new Color(0.3, 0.33, 0.24);

/** A stone: a ball flattened, faceted by a few planes and pitted. */
export function stone(w: Weave, at: Vector3, size: Vector3, salt: number, detail = 22, yaw = 0) {
  const skin = stoneSkin(salt);
  const q = new Vector3(), turn = new Quaternion().setFromAxisAngle(UP, yaw);
  w.grid(detail * 2, detail, [TAU * size.x, Math.PI * size.y], (u, v, out) => {
    const e = v * Math.PI;
    q.set(Math.cos(u * TAU) * Math.sin(e), -Math.cos(e), Math.sin(u * TAU) * Math.sin(e));
    out.copy(q).multiplyScalar(skin(q)).multiply(size).applyQuaternion(turn).add(at);
  }, true, (ink, _u, _v, p) => {
    // Weather: a bleached crown, a damp foot, and blotches of crust where lichen has settled.
    const x = (p.x - at.x) / size.x, y = (p.y - at.y) / size.y, z = (p.z - at.z) / size.z;
    const crust = ease(0.25, 0.6, wob(x * 6 + y * 4, z * 6 - y * 3, salt + 2) * 0.6 + wob(x * 15, z * 15 + y * 9, salt) * 0.4 + 0.3 * y);
    ink.colour.multiplyScalar(lerp(0.55, 1.35, ease(-0.5, 0.8, y)) * (1 + 0.16 * wob(x * 9, y * 9 + z * 5, salt + 5)));
    ink.colour.lerp(LICHEN, 0.55 * crust);
    // The rock's grain is spread from the crown down like a cloth: pinched where the net closes, every stone wore a navel.
  }, (u, v) => { const down = (1 - v) * Math.PI * (size.x + size.y) / 2; return [Math.cos(u * TAU) * down, Math.sin(u * TAU) * down]; });
}

/** Radius of a log at t along it and u round it (0 the top, 0.75 the side to the lens). */
export const logSkin = (radius: number, salt: number) => (u: number, t: number) => radius * (1 + 0.08 * Math.sin(t * 7 + salt))
  * (1 + 0.05 * Math.abs(Math.sin(u * TAU * 5 + 1.6 * Math.sin(t * 9 + salt))) + 0.05 * wob(u * TAU * 2, t * 14, salt) + 0.02 * Math.sin(u * TAU * 17 + 3 * Math.sin(t * 21)));

/** Bark round a log: long ridges, cracks and knots. */
export function log(w: Weave, spine: Vector3[], radius: number, salt: number, o: { rows?: number; radial?: number } = {}) {
  const skin = logSkin(radius, salt);
  w.tube(spine, () => radius, { rows: o.rows ?? 70, radial: o.radial ?? 44, up: UP, lump: (u, t) => skin(u, t) / radius - 1 });
  // An old break: grey wood in rings, checked from the heart, with the bark standing round it.
  const bark = w.ink.colour.clone(), wood = new Color(0.36, 0.27, 0.18).lerp(bark, 0.25), dark = wood.clone().multiplyScalar(0.42);
  const { layer, grain, repeat, gloss } = w.ink;
  w.set({ layer: 'paper', grain: 0.8, repeat: 0.3, gloss: 0.12 });
  w.close((u, v) => 0.1 * wob(u * TAU, v * 5, salt) - 0.08 + 0.06 * wob(Math.cos(u * TAU) * 14, Math.sin(u * TAU) * 14 * (1 - v), salt + 3), {
    rows: 26,
    dye: (ink, u, v) => {
      const r = 1 - v, ring = 0.5 + 0.5 * Math.sin((r + 0.035 * wob(u * TAU, 1, salt)) * TAU * 8), check = ease(0.93, 1, Math.cos((u * 5 + 0.25 * wob(u * TAU, r * 4, salt + 1)) * TAU)) * ease(0.12, 0.5, r) * ease(1, 0.75, r);
      ink.colour.copy(wood).lerp(dark, Math.max(0.55 * ring * ring, 0.9 * check, 0.5 * ease(0.16, 0, r))).lerp(bark, ease(0.86, 0.95, r));
    },
  });
  w.set({ layer, grain, repeat, gloss, colour: bark });
}

/** What a rising branch rests on: a stone under each end that is off the ground, as tall as it must be. */
export function rest(w: Weave, spine: Vector3[], radius: number, salt: number) {
  for (const t of [0.16, 0.84]) {
    const p = along(spine, t, new Vector3()), under = p.y - 0.9 * radius, tall = Math.max(0.62 * under, 0.6 * radius);
    if (under < 0.05) continue;
    w.set({ colour: new Color(0.16, 0.15, 0.13), layer: 'stone', repeat: 0.28, grain: 0.95, gloss: 0.2, thick: 0.2, fuzz: 0 });
    stone(w, V(p.x, under - 0.9 * tall, p.z), V(Math.max(1.3 * tall, 1.9 * radius), tall, Math.max(1.05 * tall, 1.6 * radius)), salt + t, 22, salt);
  }
}

/** Fallen leaves lying about on the floor. */
export function scatterLitter(w: Weave, seed: Seed, share: number, colours: string[], roots: Root[]) {
  const n = Math.round(130 * share);
  for (let i = 0; i < n; i++) {
    const a = seed.u('litter', i) * TAU, r = 0.12 + 1.75 * seed.u('litterR', i) ** 0.7;
    const at = V(Math.cos(a) * r, 0.012 + 0.03 * seed.u('litterY', i), Math.sin(a) * r);
    if (roots.some((root) => Math.hypot(root.at.x - at.x, root.at.z - at.z) < root.radius * 2 + 0.05)) continue;
    const L = seed.range('litterL', 0.1, 0.24, i), yaw = seed.u('litterA', i) * TAU, curl = seed.range('litterC', 0.02, 0.35, i);
    const d = V(Math.cos(yaw), 0, Math.sin(yaw));
    const tone = new Color(colours[Math.floor(seed.u('litterK', i) * colours.length)]).multiplyScalar(seed.range('litterD', 0.55, 1.1, i));
    w.set({ colour: tone, thick: 0.006, gloss: seed.u('litterW', i) * 0.6, glow: 0, fuzz: 0.1, grain: 1, layer: 'vein', repeat: 0.34, worn: seed.u('litterH', i) < 0.4 ? 0.55 : 0.1, sway: 0, breath: 0, shy: 0, swell: 0, bone: -1, phase: 0 });
    const spine = [0, 0.33, 0.66, 1].map((t) => at.clone().addScaledVector(d, (t - 0.5) * L).add(V(0, curl * L * Math.sin(t * 2.6 + i) ** 2 + 0.012 * seed.s('litterT', i), 0)));
    blade(w, spine, V(seed.s('litterN', i) * 0.4, 1, seed.s('litterM', i) * 0.4), (t) => L * 0.32 * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.02)) ** 0.7, {
      columns: 6, rows: 9, cup: () => 0.35 * seed.s('litterU', i), ruffle: 0.22, waves: 5, salt: i,
      margin: (s, t) => 1 + 0.16 * Math.sin(t * 38 + s) * Math.abs(s),
      dye: (ink, u, v) => { const rib = Math.exp(-(((u - 0.5) * 14) ** 2)); ink.colour.multiplyScalar(1 - 0.35 * rib - 0.15 * Math.sin(v * 9 + i)); },
    });
  }
}

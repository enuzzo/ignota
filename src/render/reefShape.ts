/**
 * The shape of the place an anchored animal lives in (docs/library/sea-rock.md): numbers only, no
 * three.js, so that a worker can draw it while the animal is already on the screen.
 *
 * A place is a skin of heights over a plane. The plane looks up on the sea bed, out from a wall, down
 * from an overhang; its origin is the point the animal holds. Rings of vertices grow wider away from
 * that point, so the rock is finest where the lens looks and coarse where it is out of focus. The skin
 * is poured round what is there: it rises to the stone the animal already stands on, and it stays
 * under every part of the animal that is not its foot. Light is baked in it: how much sky a point
 * sees past the rock and past the animal, and how much of the key.
 */
import { coverAt, type Cover, type Crust } from '../creature/plans/stonecover';
import type { Slices } from '../slices';

export type Place = 'crest' | 'rubble' | 'sand' | 'wall' | 'roof';

export interface ShapeOrder {
  place: Place;
  key: number;
  /** Size of the subject against the one the studio was set for, and radius of what it holds. */
  s: number;
  foot: number;
  /** Vertices on a ring. */
  sides: number;
  /** The plane in the world: its origin, then its axes (across, out of the rock, along). */
  o: number[]; x: number[]; y: number[]; z: number[];
  /**
   * What stands on the plane, on a square grid of `n` cells a side over +-`half`: the top of the stone the
   * animal came with, and the lowest point of the animal. NaN where there is none.
   */
  n: number; half: number; stone: Float32Array; under: Float32Array;
  /** Sediment lies over the stone up to the foot of the animal, instead of leaving it bare. */
  drape: boolean;
  /** Height of the sediment the current has piled against what goes into it. 0 for none. */
  heap: number;
  /** The cover of the stone the animal came with, and the way from the world to where that was painted: three rows, then a shift. */
  crust: Crust; into: number[];
  /** It stands on spines: they rest on the rock, which does not give way to them. */
  spines: boolean;
  /** Radius of a stem that comes out of sediment: a low collar lies round it. 0 for none. */
  stem: number;
  /** Radius round the foot that the animal's own sheet covers: nothing else grows there. */
  sheet: number;
  /** Towards the key light, in the axes of the plane. */
  light: number[];
}

export interface Shape { position: Float32Array; normal: Float32Array; paint: Float32Array; bake: Float32Array; index: Uint32Array; spent: number;
  /** Heights over the plane on the rings (the first is the middle), and what finds a ring: radius of the first, step, where they grow wider. */
  height: Float32Array; grid: { sides: number; rings: number; first: number; near: number } }

const TAU = Math.PI * 2;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Hash of a lattice point, 0 to 1. */
function dice(x: number, y: number, z: number, k: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(k, 982451653);
  n = Math.imul(n ^ (n >>> 15), 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise2(x: number, y: number, k: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = dice(i, j, 0, k), b = dice(i + 1, j, 0, k), c = dice(i, j + 1, 0, k), d = dice(i + 1, j + 1, 0, k);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function noise3(x: number, y: number, z: number, k: number): number {
  const c = Math.floor(z);
  let w = z - c;
  w = w * w * (3 - 2 * w);
  return lerp(noise2(x + c * 17.3, y - c * 9.1, k), noise2(x + c * 17.3 + 17.3, y - c * 9.1 - 9.1, k), w);
}

/** Broken rock: slabs that lean each its own way, with cracks where they meet. `crack` is 1 in the crack. */
const slab = { h: 0, crack: 0, id: 0 };
function slabs(x: number, y: number, k: number, lean: number, step: number) {
  const i = Math.floor(x), j = Math.floor(y);
  let sum = 0, all = 0, most = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const ci = i + a, cj = j + b, dx = x - ci - 0.12 - 0.76 * dice(ci, cj, 1, k), dy = y - cj - 0.12 - 0.76 * dice(ci, cj, 2, k);
    const w = Math.exp(-20 * Math.sqrt(dx * dx + dy * dy));
    sum += w * (step * (dice(ci, cj, 3, k) - 0.5) + lean * ((dice(ci, cj, 4, k) - 0.5) * dx + (dice(ci, cj, 5, k) - 0.5) * dy));
    all += w;
    if (w > most) { most = w; slab.id = dice(ci, cj, 6, k); }
  }
  slab.h = sum / all;
  slab.crack = ease(0.97, 0.52, most / all);
}

/**
 * Loose stones on a bed: the height of the highest one at a point over the bed (negative where there is none).
 * `gap` is the distance between two vertices there: a side rises over a few of them, or its foot shows teeth.
 */
const pebble = { h: -9, id: 0, long: 1 };
function pebbles(x: number, y: number, k: number, size: number, chance: number, flat: number, long: number, gap: number) {
  const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const ci = i + a, cj = j + b;
    if (dice(ci, cj, 1, k) > chance) continue;
    const dx = u - ci - 0.15 - 0.7 * dice(ci, cj, 2, k), dy = v - cj - 0.15 - 0.7 * dice(ci, cj, 3, k);
    if (dx * dx + dy * dy > 0.6) continue;
    const turn = dice(ci, cj, 4, k) * TAU, c = Math.cos(turn), n = Math.sin(turn), r = 0.2 + 0.26 * dice(ci, cj, 5, k), id = dice(ci, cj, 6, k), l = 1 + long * dice(ci, cj, 7, k) ** 2;
    const px = (dx * c + dy * n) / (r * Math.sqrt(l)), py = (dy * c - dx * n) / (r / Math.sqrt(l)), lump = 1 + 0.22 * (noise2(dx * 5 + ci * 3.7, dy * 5 + cj * 5.1, k + 3) - 0.5) * 2;
    // Between an egg and a brick, tipped a little.
    const q = (Math.abs(px) ** 2.6 + Math.abs(py) ** 2.6) * lump;
    if (q >= 1) continue;
    const h = size * r * (flat * (0.6 + 0.8 * id) * (1 - q) ** 0.62 * ease(0, Math.min(11 * gap / (size * r), 1), 1 - q) / Math.sqrt(l) + 0.35 * (dice(ci, cj, 8, k) - 0.5) * px - 0.26);
    if (h > pebble.h) { pebble.h = h; pebble.id = id; pebble.long = l; }
  }
}

/** Round lobes: 1 in the middle of one, 0 where two meet. */
function scallop(x: number, y: number, size: number, k: number): number {
  const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v);
  let d = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) d = Math.min(d, Math.hypot(u - i - a - 0.2 - 0.6 * dice(i + a, j + b, 1, k), v - j - b - 0.2 - 0.6 * dice(i + a, j + b, 2, k)));
  return 1 - ease(0.15, 0.85, d);
}

/** A map of the grid the animal sent: holes filled from their neighbours, then smoothed. */
function spread(from: Float32Array, n: number, pick: (a: number, b: number) => number, grow: number, blur: number, hole: number): Float32Array {
  let a = Float32Array.from(from);
  for (let g = 0; g < grow; g++) {
    const b = Float32Array.from(a);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + di, y = j + dj;
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const v = a[y * n + x], o = j * n + i;
      if (!Number.isNaN(v)) b[o] = Number.isNaN(b[o]) ? v : pick(b[o], v);
    }
    a = b;
  }
  for (let i = 0; i < a.length; i++) if (Number.isNaN(a[i])) a[i] = hole;
  for (let g = 0; g < blur; g++) {
    const b = Float32Array.from(a);
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const o = j * n + i; b[o] = (a[o] * 2 + a[o - 1] + a[o + 1] + a[o - n] + a[o + n]) / 6; }
    a = b;
  }
  return a;
}

/** Far from the foot the rings stand this much further apart. */
const WIDER = 1.9;
/** The height of the rock over its plane at a point: the nearest vertex's. */
export function heightAt(H: Float32Array, { sides, rings, first, near }: Shape['grid'], u: number, v: number): number {
  const step = TAU / sides;
  let i = Math.log(Math.hypot(u, v) / first + 1e-9) / step;
  i = Math.round(i > near ? near + (i - near) / WIDER : i);
  if (i < 0) return H[0];
  let j = Math.round(Math.atan2(v, u) / step) % sides;
  if (j < 0) j += sides;
  return H[1 + Math.min(i, rings - 1) * sides + j];
}

export function* shapePlace(o: ShapeOrder): Slices<Shape> {
  const start = performance.now(), { place, key, s, n, half, foot, sides } = o, soft = place === 'sand', loose = soft || place === 'rubble', R = 2.2 * s;
  const U = (i: number) => dice(i, 7, 3, key), { crust } = o;
  // ----- what stands there -----
  const stone = spread(o.stone, n, Math.max, 1, 1, NaN), bare = spread(o.stone, n, Math.max, 0, 0, -9), under = spread(o.under, n, Math.min, 2, o.spines ? 8 : 2, 9);
  const mask = spread(Float32Array.from(o.stone, (v) => (Number.isNaN(v) ? 0 : 1)), n, Math.max, 1, 2, 0), wide = spread(mask, n, Math.max, 0, 14, 0);
  const drape = o.drape ? spread(o.stone, n, Math.max, 5, 24, 0) : null, flank = o.drape ? null : spread(o.stone, n, Math.max, 3, 16, -0.6 * s);
  const heap = o.heap ? spread(Float32Array.from(o.under, (v) => (v < 0.03 * s ? 1 : 0)), n, Math.max, 2, 9, 0) : null;
  const read = (m: Float32Array, u: number, v: number, out: number) => {
    const x = ((u + half) / (2 * half)) * n - 0.5, y = ((v + half) / (2 * half)) * n - 0.5, i = Math.floor(x), j = Math.floor(y);
    if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return out;
    const a = x - i, b = y - j, k = j * n + i;
    return (m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + n] * (1 - a) + m[k + n + 1] * a) * b;
  };
  // ----- the skin -----
  const block = (0.85 + 0.5 * U(1)) * s, terrace = U(2) < 0.5 ? 0.16 + 0.2 * U(3) : 0, falls = { crest: 2.1, rubble: 0.8, sand: 0, wall: 1.7, roof: 2.4 }[place], broad = { crest: 1.9, rubble: 2.6, sand: 1, wall: 2.2, roof: 1.8 }[place];
  // What is finer than the mesh at that distance is left out, or it would show as teeth.
  const step = TAU / sides, shows = (size: number, r: number) => 1 - ease(0.22 * size, 0.55 * size, step * r);
  const ripple = 0.5 + U(4), along = U(5) * TAU, stony = soft ? 0.12 + 0.35 * U(6) ** 2 : 0.85;
  /** 1 on sediment, 0 on rock; which stone it is; how deep in a crack. */
  const skin = { h: 0, silt: 0, id: 0, crack: 0, joint: 0 };
  const height = (u: number, v: number) => {
    const r = Math.hypot(u, v), far = ease(0.9 * R, 3 * R, r), near = ease(foot * 0.6, foot * 1.5 + 0.7 * s, r);
    let h = -falls * R * (1 - 1 / (1 + (r / (broad * R)) ** 2)) + far * (soft ? 0.2 : 0.55) * R * (noise2(u / (1.7 * R) + 5, v / (1.7 * R), key + 1) - 0.5 + (soft ? 0 : 0.35 * (noise2(u / (0.7 * R), v / (0.7 * R) + 3, key + 2) - 0.5)));
    skin.silt = loose ? 1 : 0; skin.id = 0.5; skin.crack = 0; skin.joint = 0;
    if (!loose) {
      const wx = u + 0.5 * s * (noise2(u / s, v / s, key + 3) - 0.5), wy = v + 0.5 * s * (noise2(u / s + 7, v / s + 7, key + 4) - 0.5), amp = lerp(0.5, 1, near);
      slabs(wx / block, wy / block, key + 5, 1.15, 0.7);
      const id = slab.id, seam = shows(0.35 * block, r), lesser = shows(0.3 * block, r);
      let b = slab.h * block * 0.62, crack = slab.crack * seam;
      b -= 0.13 * s * slab.crack * seam;
      slabs(wx / (block * 0.37) + 11, wy / (block * 0.37), key + 6, 1.1, 0.75);
      b += (slab.h * block * 0.2 - 0.045 * s * slab.crack) * lesser;
      crack = Math.max(crack, 0.55 * slab.crack * lesser);
      if (terrace && lesser > 0) { const t = (h + b) / (terrace * s) + 1.4 * noise2(u / s, v / s, key + 7), f = t - Math.floor(t); b += terrace * s * 0.6 * (ease(0.3, 0.72, f) - f) * lesser; }
      const knob = noise2(u * 3.3 / s, v * 3.3 / s, key + 8), pore = noise2(u * 8.1 / s, v * 8.1 / s, key + 9);
      b += s * (0.13 * (knob - 0.5) * shows(0.3 * s, r) + 0.035 * (noise2(u * 15 / s, v * 15 / s, key + 10) - 0.5) * shows(0.07 * s, r) - (0.03 + 0.05 * U(7)) * ease(0.36, 0.14, pore) * shows(0.12 * s, r));
      h += b * amp;
      skin.id = id; skin.crack = crack;
      // Sediment: a little in the real hollows of what looks up. It has no height of its own, or it looks poured.
      if (place === 'crest') skin.silt = 0.85 * ease(-0.12, -0.34, b / s + 0.12 * (noise2(u * 2.6 / s, v * 2.6 / s, key + 11) - 0.5)) * near;
    } else {
      // Ripples: a long back and a short face, crests that wander, fork and die out. Broad, or they read as cracks.
      const run = (u * Math.cos(along) + v * Math.sin(along)) / (1.15 * s) + 0.9 * noise2(u / (1.5 * s), v / (1.5 * s), key + 12) + 0.22 * noise2(u / (0.6 * s), v / (0.6 * s), key + 17), turn = run - Math.floor(run);
      const wave = turn < 0.68 ? ease(0, 0.68, turn) : 1 - ease(0.68, 1, turn), alive = 0.35 + 0.65 * ease(0.3, 0.62, noise2(u / (1.9 * s) + 4, v / (1.9 * s), key + 18));
      h += s * (soft ? 0.075 * ripple * wave * alive * shows(1.6 * s, r) * ease(0.8 * foot, 2 * foot + 0.4 * s, r) + 0.09 * (noise2(u * 0.9 / s, v * 0.9 / s, key + 13) - 0.5) : 0.16 * (noise2(u / s, v / s, key + 13) - 0.5)) + 0.016 * s * (noise2(u * 6 / s, v * 6 / s, key + 14) - 0.5);
      pebble.h = -9;
      if (r > foot * 0.8) pebbles(u, v, key + 20, 1.9 * s, stony * 0.8, 0.85, 0.6, step * r);
      pebbles(u + 3, v, key + 21, 0.9 * s, stony * (soft ? 0.4 : 0.62), 0.95, 1.2, step * r);
      // Small ones lie in drifts, with clean bed between.
      const drift = ease(0.45, 0.68, noise2(u / (1.1 * s) + 9, v / (1.1 * s), key + 16));
      if (r < 2.6 * R && drift > 0) pebbles(u, v + 5, key + 22, 0.33 * s, stony * drift * (soft ? 0.4 : 0.6), 1, soft ? 1 : 3, step * r);
      if (r < 1.5 * R && step * r < 0.05 * s && drift > 0) pebbles(u + 1, v + 9, key + 23, 0.14 * s, (soft ? 0.3 : 0.5) * drift, 0.9, 3, step * r);
      if (pebble.h > 0) { h += pebble.h; skin.silt = ease(Math.max(0.05 * s, 1.5 * step * r), 0, pebble.h) * 0.9; skin.id = pebble.id; h += 0.03 * s * (noise2(u * 7 / s, v * 7 / s, key + 15) - 0.5) * ease(0, 0.05 * s, pebble.h); }
      else skin.crack = 0;
    }
    // The rock gathers round the stone the animal came with, and leaves the animal free.
    const over = read(wide, u, v, 0), hold = read(mask, u, v, 0), low = read(under, u, v, 9);
    if (drape) {
      const lie = read(drape, u, v, 0), on = ease(0.02, 0.5, read(wide, u, v, 0) * 1.6);
      h = lerp(h, h * 0.25 + Math.max(lie, 0) + 0.035 * s, on);
      if (heap) { const lies = ease(0.05, 0.85, read(heap, u, v, 0)); h += o.heap * lies * (0.6 + 0.8 * noise2(u * 2.7 / s, v * 2.7 / s, key + 27)); if (lies > 0.3) { skin.silt = 1; skin.crack = 0; } }
      if (on > 0.5) { skin.silt = 1; skin.crack = 0; }
      // Round a stem the current digs a little and piles a little.
      if (o.stem) { const e = r / o.stem + 0.5 * (noise2(u * 5 / s, v * 5 / s, key + 19) - 0.5); h += o.stem * (0.5 * Math.exp(-(((e - 1.5) / 0.6) ** 2)) - 0.16 * Math.exp(-(((e - 3) / 0.9) ** 2))); }
    } else {
      // It climbs to the stone the animal came with, in one flank: that stone is the top of this rock, not a guest on it.
      if (over > 0.01) {
        const lie = read(flank!, u, v, -9) - (loose ? 0.2 : 0.1) * s + 0.1 * s * (noise2(u * 3.1 / s, v * 3.1 / s, key + 25) - 0.5), e = h - lie, soften = 0.16 * s, up = Math.max(soften - Math.abs(e), 0) / soften;
        h = lerp(h, Math.max(h, lie) + 0.25 * soften * up * up, ease(0, 0.12, over));
        // Where the two meet sediment gathers and turf takes hold.
        const joint = ease(0.12, 0.42, over) * (1 - ease(0.35, 0.95, hold));
        if (place !== 'wall' && place !== 'roof') skin.silt = Math.max(skin.silt, 0.7 * joint * ease(0.38, 0.62, noise2(u * 2.2 / s, v * 2.2 / s, key + 26)));
        skin.joint = joint; skin.crack *= 1 - 0.7 * joint;
      }
      if (hold > 0.02) { const top = read(stone, u, v, NaN); if (!Number.isNaN(top)) h = Math.min(h, lerp(h, Math.max(top - 0.05 * s, -0.25 * s), ease(0.1, 0.8, hold))); }
      // Clear of the animal, but no pit is dug for it: the tip of a spine may stand in the sand.
      const free = low - 0.045 * s, most = (o.spines ? 0.07 : loose ? 0.1 : 0.4) * s;
      if (h > free) h -= most * (1 - Math.exp(-(h - free) / most));
    }
    skin.h = h;
  };
  // ----- rings -----
  // Far from the foot, where nothing is in focus, they stand further apart.
  const first = Math.max(0.12 * foot, 0.03), last = 7.2 * R, near1 = Math.ceil(Math.log((1.5 * R) / first) / step), turnAt = first * Math.exp(near1 * step), wide1 = WIDER, rings = near1 + Math.ceil(Math.log(last / turnAt) / (step * wide1)) + 1, count = rings * sides + 1;
  const H = new Float32Array(count), silt = new Float32Array(count), id = new Float32Array(count), crack = new Float32Array(count), joint = new Float32Array(count), cos = new Float32Array(sides), sin = new Float32Array(sides), rad = new Float32Array(rings);
  for (let j = 0; j < sides; j++) { cos[j] = Math.cos(j * step); sin[j] = Math.sin(j * step); }
  const keep = (k: number) => { H[k] = skin.h; silt[k] = skin.silt; id[k] = skin.id; crack[k] = skin.crack; joint[k] = skin.joint; };
  for (let i = 0; i < rings; i++) { if (i % 6 === 0) yield; rad[i] = i <= near1 ? first * Math.exp(i * step) : turnAt * Math.exp((i - near1) * step * wide1); for (let j = 0; j < sides; j++) { height(rad[i] * cos[j], rad[i] * sin[j]); keep(1 + i * sides + j); } }
  height(0, 0); keep(0);
  const grid = { sides, rings, first, near: near1 }, at = (u: number, v: number) => heightAt(H, grid, u, v);
  // ----- light -----
  // The animal over the rock: a few flat clouds that hide the sky.
  const clouds: number[] = [], C = 12, cell = n / C;
  for (let b = 0; b < C; b++) for (let a = 0; a < C; a++) {
    let sum = 0, many = 0;
    for (let j = Math.floor(b * cell); j < Math.floor((b + 1) * cell); j++) for (let i = Math.floor(a * cell); i < Math.floor((a + 1) * cell); i++) { const v = o.under[j * n + i]; if (!Number.isNaN(v)) { sum += v; many++; } }
    if (many) clouds.push(((a + 0.5) / C * 2 - 1) * half, sum / many, ((b + 0.5) / C * 2 - 1) * half, (many / (cell * cell)) * (2 * half / C) ** 2);
  }
  const ao = new Float32Array(count), lit = new Float32Array(count), [lx, ly, lz] = o.light, flat = Math.hypot(lx, lz) || 1e-3, climb = Math.max(ly, 0.15) / flat, dx = lx / flat, dz = lz / flat;
  const reach = [0.07 * s, 0.2 * s, 0.55 * s], looks = 6;
  for (let i = 0; i < rings; i++) {
    if (i % 4 === 0) yield;
    const r = rad[i];
    // Far rings are wider than the short looks.
    const from = step * r;
    for (let j = 0; j < sides; j++) {
      const k = 1 + i * sides + j, u = r * cos[j], v = r * sin[j], h = H[k];
      let shut = 0;
      for (let q = 0; q < looks; q++) {
        const c = Math.cos((q + 0.31) * TAU / looks), n0 = Math.sin((q + 0.31) * TAU / looks);
        let top = 0;
        for (const d0 of reach) { const d = Math.max(d0, 1.5 * from), pu = u + c * d, pv = v + n0 * d; top = Math.max(top, (Math.max(at(pu, pv), r < 2 * foot + d0 ? read(bare, pu, pv, -9) : -9) - h) / d); }
        shut += top / Math.sqrt(1 + top * top) / looks;
      }
      let sky = 1 - 0.95 * shut;
      if (r < 2.5 * R) {
        let cover = 0;
        for (let c = 0; c < clouds.length; c += 4) { const y = Math.max(clouds[c + 1] - h, 0.08 * s), q = (clouds[c] - u) ** 2 + (clouds[c + 2] - v) ** 2 + y * y; cover += (y * y * clouds[c + 3]) / (Math.PI * q * q); }
        sky *= 1 - 0.72 * Math.min(cover, 1);
      }
      ao[k] = Math.max(clamp01(sky), 0.2) * (1 - 0.35 * crack[k]);
      let light = 1;
      for (let q = 1; q <= 9; q++) { const d = Math.max(0.05 * s * q * (1 + 0.28 * q), from * q), gap = h + 0.02 * s + d * climb - at(u + dx * d, v + dz * d); light = Math.min(light, 0.5 + gap / (0.16 * d + 0.03 * s)); if (light <= 0) break; }
      lit[k] = clamp01(light);
    }
  }
  ao[0] = ao[1]; lit[0] = lit[1];
  // ----- mesh -----
  const life: Critter[] = critters(o, { H, rad, cos, sin, sides, rings, silt, ao, R, U });
  let extraV = 0, extraI = 0;
  for (const c of life) { extraV += c.rows.length * c.sides; extraI += (c.rows.length - 1) * c.sides * 6; }
  const total = count + extraV, position = new Float32Array(total * 3), normal = new Float32Array(total * 3), paint = new Float32Array(total * 4), bake = new Float32Array(total * 4);
  const index = new Uint32Array(sides * 3 + (rings - 1) * sides * 6 + extraI);
  const world = (k: number, u: number, h: number, v: number) => { for (let c = 0; c < 3; c++) position[k * 3 + c] = o.o[c] + u * o.x[c] + h * o.y[c] + v * o.z[c]; };
  const face = (k: number, u: number, h: number, v: number) => { const l = Math.hypot(u, h, v) || 1; for (let c = 0; c < 3; c++) normal[k * 3 + c] = (u * o.x[c] + h * o.y[c] + v * o.z[c]) / l; };
  world(0, 0, H[0], 0); face(0, 0, 1, 0);
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const k = 1 + i * sides + j, u = rad[i] * cos[j], v = rad[i] * sin[j], a = 1 + Math.min(i + 1, rings - 1) * sides + j, b = i ? k - sides : 0, r1 = rad[Math.min(i + 1, rings - 1)], r0 = i ? rad[i - 1] : 0;
    const dr = (H[a] - H[b]) / (r1 - r0 || 1), dt = (H[1 + i * sides + ((j + 1) % sides)] - H[1 + i * sides + ((j - 1 + sides) % sides)]) / (2 * step * rad[i]);
    world(k, u, H[k], v);
    face(k, -(dr * cos[j] - dt * sin[j]), 1, -(dr * sin[j] + dt * cos[j]));
  }
  let w = 0;
  for (let j = 0; j < sides; j++) { index[w++] = 0; index[w++] = 1 + ((j + 1) % sides); index[w++] = 1 + j; }
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
    const a = 1 + i * sides + j, b = 1 + i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
    index[w++] = a; index[w++] = b; index[w++] = c; index[w++] = b; index[w++] = d; index[w++] = c;
  }
  // ----- what covers it: the crusts of the stone the animal came with, carried on where they were painted -----
  const hue = U(30), look: Cover = { mark: 0, tip: 0, deep: 0, pale: 0, hollow: 0 }, q = o.into, plates = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    if (k % (4 * sides) === 0) yield;
    const x = position[k * 3], y = position[k * 3 + 1], z = position[k * 3 + 2], up = normal[k * 3 + 1], ring = k ? Math.floor((k - 1) / sides) : 0, r = rad[ring], j = (k - 1) % sides;
    const f = (w: number, i: number) => noise3((x - o.o[0]) * w, (y - o.o[1]) * w, (z - o.o[2]) * w, key + 40 + i);
    coverAt(crust, q[0] * x + q[1] * y + q[2] * z + q[9], q[3] * x + q[4] * y + q[5] * z + q[10], q[6] * x + q[7] * y + q[8] * z + q[11], up, 0.5, 0.5, Math.max(step * r, 0.012 * s), look);
    // Sediment stays on what looks up. Away from the animal the crusts thin out: the picture is quiet there.
    const lie = silt[k] * (loose ? 1 : ease(0.45, 0.8, up)), rock = 1 - lie, away = ease(foot * 1.1, foot * 1.4 + 1.5 * s, r), own = (id[k] - 0.5) * (loose ? 0.9 : 0.4), thin = 1 - away * (0.45 + own);
    // A plate of coralline crust grows in round lobes: at its margin these push out and pull in.
    const lobe = k ? scallop(r * cos[j], r * sin[j], 0.3 * s, key + 70) : 0.5;
    const pink = clamp01(look.mark * 1.25 * lerp(1, 0.35 + 1.1 * lobe, 0.5 + 0.5 * away));
    plates[k] = ease(0.25, 0.75, pink) * rock * thin;
    paint[k * 4] = pink * rock * thin;
    paint[k * 4 + 1] = clamp01(look.tip * thin + 0.75 * joint[k] * ease(0.42, 0.6, f(5.5 / s, 3)) * (1 - pink)) * rock;
    paint[k * 4 + 2] = look.deep * rock * thin;
    paint[k * 4 + 3] = look.pale * rock * thin;
    bake[k * 4] = ao[k]; bake[k * 4 + 1] = lit[k];
    // Encrusting sponge: a few smooth patches, in the shade more than in the light.
    const patch = place === 'sand' ? 0 : ease(0, 0.05, f(1.1 / s, 9) - 0.8 + 0.05 * (0.3 - up)) * rock * (1 - joint[k]);
    bake[k * 4 + 2] = patch > 0.02 ? -patch : lie;
    bake[k * 4 + 3] = clamp01(crust.dark + (id[k] - 0.5) * (loose ? 0.5 : 0.25) * away + 0.1 * (hue - 0.5));
  }
  // A plate has a thickness: its margin stands up from the stone and turns over, soft.
  for (let k = 1; k < count; k++) if (plates[k] > 0) { const c = plates[k] * 0.026 * s; for (let i = 0; i < 3; i++) position[k * 3 + i] += normal[k * 3 + i] * c; }
  for (let i = 1; i < rings - 1; i++) {
    const across = rad[i + 1] - rad[i - 1], round = 2 * step * rad[i];
    if (across > 0.3 * s) break;
    for (let j = 0; j < sides; j++) {
      const k = 1 + i * sides + j, dr = 0.026 * s * (plates[k + sides] - plates[k - sides]) / across, dt = 0.026 * s * (plates[1 + i * sides + ((j + 1) % sides)] - plates[1 + i * sides + ((j - 1 + sides) % sides)]) / round;
      if (!dr && !dt) continue;
      const gu = dr * cos[j] - dt * sin[j], gv = dr * sin[j] + dt * cos[j], m = [0, 1, 2].map((c) => normal[k * 3 + c] - gu * o.x[c] - gv * o.z[c]), l = Math.hypot(m[0], m[1], m[2]) || 1;
      for (let c = 0; c < 3; c++) normal[k * 3 + c] = m[c] / l;
    }
  }
  // ----- small life, built on the skin -----
  let k = count;
  for (const c of life) {
    const base = k;
    c.rows.forEach((row, i) => {
      for (let j = 0; j < c.sides; j++, k++) {
        const a = (j / c.sides) * TAU, lobe = 1 + c.lobe * Math.cos(c.lobes * a + i * c.twist), rr = row.r * lobe, ca = Math.cos(a), sa = Math.sin(a);
        const p = [0, 1, 2].map((q) => c.p[q] + row.at[q] + rr * (ca * c.a[q] + sa * c.b[q]));
        world(k, p[0], p[1], p[2]);
        const m = [0, 1, 2].map((q) => row.out * (ca * c.a[q] + sa * c.b[q]) + row.up * c.n[q]);
        face(k, m[0], m[1], m[2]);
        paint.set([0, c.turf, 0, c.lime], k * 4);
        bake.set([c.ao * row.ao, c.lit, -c.sponge, c.tone], k * 4);
      }
    });
    for (let i = 0; i < c.rows.length - 1; i++) for (let j = 0; j < c.sides; j++) {
      const a = base + i * c.sides + j, b = base + i * c.sides + ((j + 1) % c.sides), d = a + c.sides, e = b + c.sides;
      index[w++] = a; index[w++] = b; index[w++] = d; index[w++] = b; index[w++] = e; index[w++] = d;
    }
  }
  return { position, normal, paint, bake, index, height: H, grid, spent: performance.now() - start };
}

/** Something small that grew on the rock: rings round an axis. All in the axes of the plane. */
interface Critter {
  p: number[]; n: number[]; a: number[]; b: number[]; sides: number; lobes: number; lobe: number; twist: number;
  rows: { r: number; at: number[]; out: number; up: number; ao: number }[];
  lime: number; turf: number; sponge: number; tone: number; ao: number; lit: number;
}

/** Barnacles in companies, tufts of turf, a few squat sponges: near the animal only, where they can be seen. */
function critters(o: ShapeOrder, g: { H: Float32Array; rad: Float32Array; cos: Float32Array; sin: Float32Array; sides: number; rings: number; silt: Float32Array; ao: Float32Array; R: number; U(i: number): number }): Critter[] {
  const { H, rad, cos, sin, sides, rings, silt, ao, R } = g, { s, key, foot, place } = o, out: Critter[] = [], rich = sides / 192;
  if (rich < 0.6) return out;
  const step = TAU / sides, ringAt = (r: number) => { let i = 0; while (i < rings - 1 && rad[i] < r) i++; return i; }, lo = Math.max(0, Math.floor(Math.log(Math.max(foot * 0.75, rad[0]) / rad[0]) / step)), hi = Math.min(rings - 3, ringAt(1.9 * R));
  const many = Math.round((place === 'sand' ? 40 : 260) * rich), crowd = g.U(50), upWorld = [o.x[1], o.y[1], o.z[1]];
  for (let q = 0; q < many; q++) {
    // Even over the area, not over the rings.
    const r = Math.sqrt(lerp(rad[lo] ** 2, rad[hi] ** 2, dice(q, 1, 9, key) ** 1.5)), i = Math.min(hi, Math.max(lo + 1, ringAt(r))), j = Math.floor(dice(q, 2, 9, key) * sides), k = 1 + i * sides + j;
    if (silt[k] > 0.25 || ao[k] < 0.3 || rad[i] < o.sheet) continue;
    const u = rad[i] * cos[j], v = rad[i] * sin[j], dr = (H[k + sides] - H[k - sides]) / (rad[i + 1] - rad[i - 1]), dt = (H[1 + i * sides + ((j + 1) % sides)] - H[1 + i * sides + ((j - 1 + sides) % sides)]) / (2 * step * rad[i]);
    if (Math.abs(dr) + Math.abs(dt) > 2.2) continue;
    let nn = [-(dr * cos[j] - dt * sin[j]), 1, -(dr * sin[j] + dt * cos[j])];
    const l = Math.hypot(...nn); nn = nn.map((c) => c / l);
    const up = nn[0] * upWorld[0] + nn[1] * upWorld[1] + nn[2] * upWorld[2], pick = dice(q, 3, 9, key), company = noise2(u * 1.3 / s, v * 1.3 / s, key + 60), size = s * (0.6 + 0.8 * dice(q, 4, 9, key));
    const across = Math.abs(nn[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1], d = across[0] * nn[0] + across[2] * nn[2];
    let a = across.map((c, e) => c - d * nn[e]); const la = Math.hypot(...a); a = a.map((c) => c / la);
    const b = [nn[1] * a[2] - nn[2] * a[1], nn[2] * a[0] - nn[0] * a[2], nn[0] * a[1] - nn[1] * a[0]];
    const put = (c: Omit<Critter, 'p' | 'n' | 'a' | 'b' | 'ao' | 'lit'>, off = [0, 0], tilt = nn) => {
      const pu = u + off[0], pv = v + off[1];
      out.push({ p: [pu, H[k] - (nn[0] * off[0] + nn[2] * off[1]) / nn[1], pv], n: tilt, a, b, ao: Math.min(1, ao[k] * 1.1), lit: 1, ...c });
    };
    const rise = (h: number, n0 = nn) => n0.map((c) => c * h);
    if (company > 0.56 - 0.1 * crowd && pick < 0.75) {
      // An acorn barnacle: six plates that lean in to a dark mouth, two valves in it.
      for (let e = 0; e < 2 + 4 * dice(q, 5, 9, key); e++) {
        const w = size * (0.02 + 0.024 * dice(q, 10 + e, 9, key)), turn = e * 2.4, far = e ? size * 0.06 * Math.sqrt(e) : 0;
        put({ sides: 10, lobes: 5, lobe: 0.09, twist: 0, lime: 1, turf: 0, sponge: 0, tone: 0.6 + 0.4 * dice(q, 20 + e, 9, key), rows: [
          { r: w * 1.12, at: rise(-0.3 * w), out: 0.8, up: 0.6, ao: 0.55 }, { r: w * 0.92, at: rise(0.35 * w), out: 0.8, up: 0.6, ao: 0.9 }, { r: w * 0.62, at: rise(0.86 * w), out: 0.7, up: 0.7, ao: 1 }, { r: w * 0.48, at: rise(0.9 * w), out: -0.3, up: 0.95, ao: 0.9 }, { r: w * 0.4, at: rise(0.5 * w), out: -0.9, up: 0.4, ao: 0.16 }, { r: 0.0001, at: rise(0.62 * w), out: 0, up: 1, ao: 0.2 }] }, [Math.cos(turn) * far, Math.sin(turn) * far]);
      }
    } else if (pick > 0.96 && place !== 'sand') {
      // A squat vase of sponge.
      const w = size * (0.05 + 0.05 * dice(q, 6, 9, key)), t = 1 + 1.2 * dice(q, 7, 9, key);
      put({ sides: 16, lobes: 3, lobe: 0.07, twist: 0.5, lime: 0, turf: 0, sponge: 1, tone: 0.5, rows: [
        { r: w * 1.15, at: rise(-0.3 * w), out: 0.7, up: 0.7, ao: 0.5 }, { r: w * 0.9, at: rise(0.4 * w * t), out: 1, up: 0.05, ao: 0.85 }, { r: w, at: rise(w * t), out: 1, up: 0.1, ao: 1 }, { r: w * 0.86, at: rise(1.25 * w * t), out: 0.5, up: 0.85, ao: 1 }, { r: w * 0.58, at: rise(1.24 * w * t), out: -0.4, up: 0.9, ao: 0.9 }, { r: w * 0.45, at: rise(0.8 * w * t), out: -1, up: 0.1, ao: 0.25 }, { r: 0.0001, at: rise(0.5 * w * t), out: 0, up: 1, ao: 0.1 }] });
    } else if (up > 0.1 && pick > 0.3) {
      // A tuft: blades that lean out and droop.
      const blades = 5 + Math.floor(4 * dice(q, 8, 9, key)), long = size * (0.06 + 0.07 * dice(q, 9, 9, key));
      for (let e = 0; e < blades; e++) {
        const turn = e * 2.4 + pick * 9, sp = 0.35 + 0.5 * dice(q, 30 + e, 9, key), dir = nn.map((c, i0) => c * 0.75 + 0.45 * upWorld[i0] + sp * (Math.cos(turn) * a[i0] + Math.sin(turn) * b[i0])), m = Math.hypot(...dir), t = dir.map((c) => c / m), L = long * (0.6 + 0.7 * dice(q, 40 + e, 9, key));
        const along = (h: number) => t.map((c, i0) => c * h * L - upWorld[i0] * 0.3 * L * h * h);
        put({ sides: 4, lobes: 2, lobe: 0.5, twist: 0.3, lime: 0, turf: 1, sponge: 0, tone: 0.3 + 0.6 * dice(q, 50, 9, key), rows: [{ r: 0.006 * s, at: along(-0.1), out: 1, up: 0.2, ao: 0.4 }, { r: 0.009 * s, at: along(0.4), out: 1, up: 0.3, ao: 0.8 }, { r: 0.007 * s, at: along(0.8), out: 1, up: 0.4, ao: 1 }, { r: 0.001 * s, at: along(1), out: 0.6, up: 0.8, ao: 1 }] }, [0.02 * s * Math.cos(turn), 0.02 * s * Math.sin(turn)], t);
      }
    }
  }
  return out;
}

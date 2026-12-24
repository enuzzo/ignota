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
  /** Colours of the stone the animal came with: shares of pink crust, rust, lime and turf, and its darkness. */
  mix: number[];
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

/** Loose stones on a bed: the height of the highest one at a point over the bed (negative where there is none). */
const pebble = { h: -9, id: 0, long: 1 };
function pebbles(x: number, y: number, k: number, size: number, chance: number, flat: number, long: number) {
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
    const h = size * r * (flat * (0.6 + 0.8 * id) * (1 - q) ** 0.62 / Math.sqrt(l) + 0.35 * (dice(ci, cj, 8, k) - 0.5) * px - 0.18);
    if (h > pebble.h) { pebble.h = h; pebble.id = id; pebble.long = l; }
  }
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

export function shapePlace(o: ShapeOrder): Shape {
  const start = performance.now(), { place, key, s, n, half, foot, sides } = o, soft = place === 'sand', loose = soft || place === 'rubble', R = 2.2 * s;
  const U = (i: number) => dice(i, 7, 3, key), [pink, rust, lime, turf, dark] = o.mix;
  // ----- what stands there -----
  const stone = spread(o.stone, n, Math.max, 1, 1, NaN), bare = spread(o.stone, n, Math.max, 0, 0, -9), under = spread(o.under, n, Math.min, 2, 1, 9);
  const mask = spread(Float32Array.from(o.stone, (v) => (Number.isNaN(v) ? 0 : 1)), n, Math.max, 1, 2, 0), wide = spread(mask, n, Math.max, 0, 14, 0);
  const drape = o.drape ? spread(o.stone, n, Math.max, 5, 24, 0) : null;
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
  const skin = { h: 0, silt: 0, id: 0, crack: 0 };
  const height = (u: number, v: number) => {
    const r = Math.hypot(u, v), far = ease(0.9 * R, 3 * R, r), near = ease(foot * 0.6, foot * 1.5 + 0.7 * s, r);
    let h = -falls * R * (1 - 1 / (1 + (r / (broad * R)) ** 2)) + far * (soft ? 0.2 : 0.55) * R * (noise2(u / (1.7 * R) + 5, v / (1.7 * R), key + 1) - 0.5 + (soft ? 0 : 0.35 * (noise2(u / (0.7 * R), v / (0.7 * R) + 3, key + 2) - 0.5)));
    skin.silt = loose ? 1 : 0; skin.id = 0.5; skin.crack = 0;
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
      // Sediment lies in the low places of what looks up.
      if (place === 'crest') { const low = ease(0.05, -0.24, b / s) * ease(0.35, 0.62, noise2(u / (0.8 * s) + 3, v / (0.8 * s), key + 11)); if (low > 0) { h = lerp(h, h + 0.05 * s, low); skin.silt = low; } }
    } else {
      const wave = Math.sin((u * Math.cos(along) + v * Math.sin(along)) * 7.5 / s + 2.6 * noise2(u / s, v / s, key + 12));
      h += s * (soft ? 0.02 * ripple * wave * ease(0.8 * foot, 2 * foot + 0.4 * s, r) + 0.09 * (noise2(u * 0.9 / s, v * 0.9 / s, key + 13) - 0.5) : 0.16 * (noise2(u / s, v / s, key + 13) - 0.5)) + 0.02 * s * (noise2(u * 6 / s, v * 6 / s, key + 14) - 0.5);
      pebble.h = -9;
      if (r > foot * 0.8) pebbles(u, v, key + 20, 1.5 * s, stony * 0.62, 0.95, 0.6);
      pebbles(u + 3, v, key + 21, 0.72 * s, stony * (soft ? 0.5 : 0.92), 1, 1.2);
      if (r < 4.2 * R) pebbles(u, v + 5, key + 22, 0.33 * s, stony * (soft ? 0.6 : 1), 1, soft ? 1 : 4);
      if (r < 1.9 * R && step * r < 0.05 * s) pebbles(u + 1, v + 9, key + 23, 0.14 * s, soft ? 0.12 + 0.4 * stony : 0.8, 0.9, 3);
      if (pebble.h > 0) { h += pebble.h; skin.silt = ease(0.03 * s, 0, pebble.h) * 0.8; skin.id = pebble.id; h += 0.03 * s * (noise2(u * 7 / s, v * 7 / s, key + 15) - 0.5) * ease(0, 0.05 * s, pebble.h); }
      else skin.crack = 0;
    }
    // The rock gathers round the stone the animal came with, and leaves the animal free.
    const over = read(wide, u, v, 0), hold = read(mask, u, v, 0), low = read(under, u, v, 9);
    if (drape) {
      const lie = read(drape, u, v, 0), on = ease(0.02, 0.5, read(wide, u, v, 0) * 1.6);
      h = lerp(h, h * 0.25 + Math.max(lie, 0) + 0.035 * s, on);
      if (on > 0.5) { skin.silt = 1; skin.crack = 0; }
    } else {
      h += (loose ? 0.1 : 0.2) * s * ease(0, 0.5, over) * (1 - hold);
      if (hold > 0.02) { const top = read(stone, u, v, NaN); if (!Number.isNaN(top)) h = Math.min(h, lerp(h, Math.max(top - 0.05 * s, -0.25 * s), ease(0.1, 0.8, hold))); }
      // Clear of the animal, but no pit is dug for it: the tip of a spine may stand in the sand.
      const free = low - 0.045 * s, most = (loose ? 0.1 : 0.4) * s;
      if (h > free) h -= most * (1 - Math.exp(-(h - free) / most));
    }
    skin.h = h;
  };
  // ----- rings -----
  // Far from the foot, where nothing is in focus, they stand further apart.
  const first = Math.max(0.12 * foot, 0.03), last = 7.2 * R, near1 = Math.ceil(Math.log((1.5 * R) / first) / step), turnAt = first * Math.exp(near1 * step), wide1 = WIDER, rings = near1 + Math.ceil(Math.log(last / turnAt) / (step * wide1)) + 1, count = rings * sides + 1;
  const H = new Float32Array(count), silt = new Float32Array(count), id = new Float32Array(count), crack = new Float32Array(count), cos = new Float32Array(sides), sin = new Float32Array(sides), rad = new Float32Array(rings);
  for (let j = 0; j < sides; j++) { cos[j] = Math.cos(j * step); sin[j] = Math.sin(j * step); }
  const keep = (k: number) => { H[k] = skin.h; silt[k] = skin.silt; id[k] = skin.id; crack[k] = skin.crack; };
  for (let i = 0; i < rings; i++) { rad[i] = i <= near1 ? first * Math.exp(i * step) : turnAt * Math.exp((i - near1) * step * wide1); for (let j = 0; j < sides; j++) { height(rad[i] * cos[j], rad[i] * sin[j]); keep(1 + i * sides + j); } }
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
      ao[k] = clamp01(sky) * (1 - 0.35 * crack[k]);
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
  // ----- what covers it: the same crusts, in the same shares, as on the stone the animal came with (reef.ts) -----
  const hue = U(30);
  for (let k = 0; k < count; k++) {
    const x = position[k * 3] - o.o[0], y = position[k * 3 + 1] - o.o[1], z = position[k * 3 + 2] - o.o[2], up = normal[k * 3 + 1], f = (q: number, i: number) => noise3(x * q, y * q, z * q, key + 40 + i);
    const mid = f(4.5, 1), small = f(12, 2), v = 0.42 * f(1.5, 0) + 0.34 * mid + 0.24 * small, t = 0.32 * f(2.4, 3) + 0.36 * f(7, 4) + 0.32 * small, lie = silt[k];
    // Each loose stone has a history of its own; crusts like the shade, turf the light.
    const own = loose ? (id[k] - 0.5) * 0.3 : (id[k] - 0.5) * 0.12, rock = 1 - lie;
    paint[k * 4] = clamp01((v - lerp(0.62, 0.49, pink) + own + 0.05 * (0.4 - up)) / 0.09 + 0.5) * rock;
    paint[k * 4 + 1] = clamp01((t - lerp(0.62, 0.53, turf) + 0.07 * (up - 0.35) - own * 0.5) / 0.12 + 0.3) * rock;
    paint[k * 4 + 2] = clamp01((0.6 * noise3(x * 1.6, y * 5, z * 1.6, key + 46) + 0.4 * small - lerp(0.7, 0.6, rust)) / 0.12) * rock * 0.8;
    paint[k * 4 + 3] = clamp01((0.6 * f(3.6, 7) + 0.4 * small - lerp(0.66, 0.54, lime)) / 0.12 + (loose && id[k] > 0.7 ? 0.7 : 0)) * rock;
    bake[k * 4] = ao[k]; bake[k * 4 + 1] = lit[k];
    // Encrusting sponge: a few smooth patches, in the shade more than in the light.
    const patch = place === 'sand' ? 0 : clamp01((f(1.1, 9) - 0.71 + 0.05 * (0.3 - up)) / 0.03) * rock;
    bake[k * 4 + 2] = patch > 0.02 ? -patch : lie;
    bake[k * 4 + 3] = clamp01(0.5 + (id[k] - 0.5) * (loose ? 0.8 : 0.4) + 0.35 * (dark - 0.5) + 0.1 * (hue - 0.5));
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
    if (silt[k] > 0.25 || ao[k] < 0.3) continue;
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

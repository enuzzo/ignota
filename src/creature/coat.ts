import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { ELEMENTS, type ElementKind } from './elements';
import { Room, untangle, type Element } from './fit';
import { newSample, type SurfaceSample } from './parts';
import type { Plan, Ring } from './plans';
import { whole, type Slices } from '../slices';
import { areaTable, placeAt, scatter, scatterSteps, type AreaTable, type Site } from './scatter';

/**
 * Dressing a body plan: the plan's zones (each with its organ, or bare) shared out with soft
 * wandering borders, three size classes, each organ sized to just touch its neighbours and
 * shortened where it would grow into another part, the plan's rows of organs (whorls,
 * fringes, tips) set in place, crossings cleaned up, and a carpet of grains in what skin is
 * left.
 */

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

export interface Coat {
  elements: Element[];
  /** Grains of the carpet, grown over the first frames (the generator returns them). */
  carpet: Generator<void, Element[], void>;
  /** Mean length of the main elements, and the length nine in ten stay under. */
  meanLength: number;
  tallLength: number;
  /** Per-stage build times, ms. */
  timings: Record<string, number>;
}

/** The identity every construction draw of a creature hangs from. */
export function creatureKey(genome: Genome): number {
  const [a, b] = genome.seeds;
  return (b === undefined ? Math.imul(a, 0x2c1b3c6d) : Math.imul(a, 0x297a2d39) ^ Math.imul(b + 0x51ed, 0x165667b1)) >>> 0;
}

/** The coat in one go (growCoat below). */
export const dressBody = (plan: Plan, genome: Genome, key: number): Coat => whole(growCoat(plan, genome, key));

/** Ids of ring organs: far above any scatter candidate. */
const RING_ID = 0x100000;

export function* growCoat(plan: Plan, genome: Genome, key: number): Slices<Coat> {
  const timings: Record<string, number> = {};
  let clock = performance.now();
  const lap = function* (name: string): Slices<void> {
    timings[name] = Math.round((performance.now() - clock) * 10) / 10;
    yield;
    clock = performance.now();
  };

  const { organs, cover } = genome;
  const { body, zones } = plan;
  const Z = zones.length;
  // Later slots may lean to the pattern colour, so zones read as different tissue.
  const tone = [0, 1, 2, 3].map((s) => (s === 0 ? 0 : Math.min(Math.max(organs.tone * 1.3 - 0.35 + 0.35 * unitAt(organs.borders, s, 9), 0), 0.85)));
  const w = new Array<number>(Z).fill(0);

  // An animal whose body is all anatomy grows only its rows of organs: nothing to sow.
  if (zones.every((z) => !z.kind && z.carpet === false)) {
    const elements: Element[] = [];
    plan.rings.forEach((ring, r) => setRing(ring, r, plan, key, tone, elements));
    const lengths = elements.map((e) => e.length).sort((a, b) => a - b), size = body.reach * 0.08;
    return {
      elements, timings, tallLength: lengths[Math.floor(lengths.length * 0.9)] ?? size,
      meanLength: lengths.length ? lengths.reduce((s, l) => s + l, 0) / lengths.length : size,
      carpet: (function* (): Generator<void, Element[], void> { return []; })(),
    };
  }

  const sown = plan.sown ?? body, table = areaTable(sown);
  yield* lap('area');
  // The covered share of the skin (not bare, not buried), from a few hundred area-weighted
  // probes: the unit spacing spreads the budget over that.
  const probe = newSample();
  let covered = 0;
  const PROBES = 320;
  for (let i = 0; i < PROBES; i++) {
    const [part, u, a] = placeAt(table, unitAt(key ^ 0x3c6ef372, i, 0), unitAt(key ^ 0x3c6ef372, i, 1), unitAt(key ^ 0x3c6ef372, i, 2));
    sown.sample(part, u, a, probe);
    if (sown.buried(probe.px, probe.py, probe.pz, part, 0)) continue;
    plan.zoneAt(probe, u, a, w);
    let live = 0;
    for (let k = 0; k < Z; k++) if (zones[k].kind) live += w[k];
    covered += live;
  }
  const area = Math.max(table.total * (covered / PROBES), table.total * 0.05);
  const unit = Math.sqrt(area / plan.budget);
  const zoneSpacing = zones.map((z) => (z.kind ? unit * ELEMENTS[z.kind].spacing * (z.spacing ?? 1) : 0));
  const live = zoneSpacing.filter((s) => s > 0);
  const minSpacing = 0.75 * Math.min(...(live.length ? live : [unit]));
  const thinnest = 0.3 * unit;
  const slender = (r: number) => smooth(thinnest, 2.2 * unit, r);
  const margin = 0.15 * unit;

  // Where organs grow, how far apart; -1 refuses the place (bare, buried, too thin).
  const spacingAt = (u: number, around: number, at: SurfaceSample) => {
    if (at.r < thinnest) return -1;
    if (body.parts.length > 1 && body.buried(at.px, at.py, at.pz, at.part, margin)) return -1;
    plan.zoneAt(at, u, around, w);
    let s = 0, bare = 0;
    for (let k = 0; k < Z; k++) { if (zoneSpacing[k] > 0) s += w[k] * zoneSpacing[k]; else bare += w[k]; }
    if (bare > 0.5) return -1;
    return (s / (1 - bare)) * (0.75 + 0.25 * slender(at.r));
  };

  const sites = live.length ? scatter(body, table, { key, spacing: spacingAt, minSpacing, maxCount: 5200, tries: 4, relax: plan.relax ?? 5 }) : [];
  yield* lap('scatter');

  // How far each kind reaches within its stretch range: the cover gene's length.
  // Sizes vary in patches a few organs across, and the coat is combed by one smooth flow.
  const sizePatch = makePatch(key, 0x51ed270b, unit * 9);
  const flowAt = makeFlow(key, body.reach * 1.1);
  const flow: [number, number, number] = [0, 0, 0];
  const reachShare = cover.kind === 'cilia' ? smooth(0.05, 0.11, cover.length) : smooth(0.14, 0.42, cover.length);
  const elements: Element[] = [];
  const axis: [number, number, number] = [0, 0, 0];
  for (const site of sites) {
    plan.zoneAt(site.at, site.u, site.around, w);
    // Dithered choice by weight among the zones with organs: borders interleave.
    let livew = 0;
    for (let k = 0; k < Z; k++) if (zones[k].kind) livew += w[k];
    let pickAt = unitAt(key, site.id, 3) * livew, zi = -1;
    for (let k = 0; k < Z; k++) {
      if (!zones[k].kind) continue;
      zi = k;
      if (pickAt < w[k]) break;
      pickAt -= w[k];
    }
    if (zi < 0) continue;
    const zone = zones[zi], kind = zone.kind!, def = ELEMENTS[kind];
    // Near a border elements shorten, so tall ones of one zone do not reach over the next.
    const border = 0.6 + 0.4 * smooth(0.45, 0.9, w[zi] / Math.max(livew, 1e-6));
    // Three size classes: stubs, the bulk, a few tall ones.
    const c = unitAt(key, site.id, 4), j = unitAt(key, site.id, 5);
    const patch = sizePatch(site.at.px, site.at.py, site.at.pz);
    // The size class follows the patch: tall ones gather where the patch swells, stubs where it thins.
    const cp = Math.min(Math.max(c + 0.18 * patch, 0), 1);
    const size = (cp < organs.stubs ? 0.55 + 0.15 * j : cp > 1 - organs.tall ? 1.3 + 0.35 * j : 0.9 + 0.15 * j * (0.5 + cover.ragged))
      * (1 + 0.28 * patch) * (zone.size ?? 1);
    let width = Math.min(def.fill * site.gap, 0.92 * site.nearest);
    let length: number;
    if (def.stretch) {
      const aspect = (def.stretch[0] + (def.stretch[1] - def.stretch[0]) * (0.25 + 0.6 * reachShare + 0.15 * j)) * size * border;
      length = width * Math.max(aspect, 1.1);
    } else {
      width *= Math.min(size, 1) * border;
      length = width * def.variants[size > 1.25 ? def.variants.length - 1 : 0];
    }
    // Never much wider than the body under it.
    const thin = Math.min(0.45 + 0.55 * slender(site.at.r), (1.5 * site.at.r) / width);
    width *= thin; length *= thin;
    flowAt(site.at.px, site.at.py, site.at.pz, flow);
    lean(site, zone.sweep ?? cover.sweep, zone.lean, zone.leanBy ?? 0, def.stiff, key, axis, flow);
    if (plan.room) {
      // Room before another part, or the far side of a valley: shorter, and thinner if cramped.
      const room = body.room(site.at.px, site.at.py, site.at.pz, axis[0], axis[1], axis[2], length, site.part, 0.35 * width);
      if (room < length) {
        if (room < 0.3 * length) continue;
        const keep = Math.max(room, 0.4 * length);
        if (!def.stretch) width *= keep / length;
        length = keep;
      }
    }
    const role = zone.tones ? zone.tones[Math.floor(unitAt(key, site.id, 10) * zone.tones.length)] : tone[zone.slot] ?? 0;
    const placed = element(site, kind, width, length, zone.slot, role, key, axis);
    placed.motion = zone.motion ?? 0;
    elements.push(placed);
  }
  yield* lap('place');

  plan.rings.forEach((ring, r) => setRing(ring, r, plan, key, tone, elements));
  yield* lap('rings');

  const lengths = elements.map((e) => e.length).sort((a, b) => a - b);
  const tallLength = lengths[Math.floor(lengths.length * 0.9)] ?? unit;
  untangle(elements, Math.max(lengths[Math.floor(lengths.length * 0.75)] ?? unit, unit * 2) * 0.6);
  yield* lap('untangle');
  const alive = elements.filter((e) => e.alive);

  const lens = alive.map((e) => e.length);
  const carpetOk = (at: SurfaceSample, u: number, around: number) => {
    plan.zoneAt(at, u, around, w);
    let no = 0;
    for (let k = 0; k < Z; k++) if (zones[k].carpet === false) no += w[k];
    return no < 0.5;
  };
  const carpetSpacing = (u: number, around: number, at: SurfaceSample) => {
    if (at.r < thinnest || !carpetOk(at, u, around)) return -1;
    if (body.parts.length > 1 && body.buried(at.px, at.py, at.pz, at.part, margin)) return -1;
    plan.zoneAt(at, u, around, w);
    let s = 0, wt = 0;
    for (let k = 0; k < Z; k++) if (zoneSpacing[k] > 0) { s += w[k] * zoneSpacing[k]; wt += w[k]; }
    // Bare skin gets the carpet at the creature's unit spacing.
    s += (1 - wt) * unit;
    return s * (0.75 + 0.25 * slender(at.r));
  };
  return {
    elements: alive,
    carpet: growCarpet(plan, table, genome, key, alive, unit, carpetSpacing, minSpacing),
    meanLength: lens.reduce((s, l) => s + l, 0) / Math.max(lens.length, 1),
    tallLength,
    timings,
  };
}

/** Organs set in a row: each sized and pointed by the ring, keyed by ring and place. */
function setRing(ring: Ring, r: number, plan: Plan, key: number, tone: number[], out: Element[]) {
  const axis: [number, number, number] = [0, 0, 0];
  const step = TAU / ring.count;
  for (let j = 0; j < ring.count; j++) {
    const id = RING_ID + r * 4096 + j;
    const around = ring.phase + step * j + (ring.count > 1 ? (unitAt(key, id, 1) - 0.5) * 0.25 * step : 0);
    const at = plan.body.sample(ring.part, ring.u, around, newSample());
    const site: Site = { id, part: ring.part, u: ring.u, around, at, spacing: ring.width, gap: ring.width, nearest: ring.width };
    ring.axis(at, axis);
    const jit = unitAt(key, id, 4);
    const length = ring.length * (1 - (ring.ragged ?? 0.15) * jit);
    // A small tilt of its own.
    const spin = unitAt(key, id, 8) * TAU, tilt = 0.05 + 0.05 * unitAt(key, id, 9);
    const ax = Math.cos(spin) * at.ax + Math.sin(spin) * at.tx, ay = Math.cos(spin) * at.ay + Math.sin(spin) * at.ty, az = Math.cos(spin) * at.az + Math.sin(spin) * at.tz;
    let x = axis[0] + ax * tilt, y = axis[1] + ay * tilt, z = axis[2] + az * tilt;
    const l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
    axis[0] = x; axis[1] = y; axis[2] = z;
    const placed = element(site, ring.kind, ring.width, length, ring.slot, ring.tone ?? tone[ring.slot] ?? 0, key, axis);
    placed.structural = true;
    placed.motion = ring.motion ?? 0;
    out.push(placed);
  }
}

/**
 * The carpet: grains in what skin the coat leaves, each sized to the free room around it
 * (0.95 of it), so the body almost never shows between elements. A generator, spread over the
 * first frames after birth.
 */
function* growCarpet(plan: Plan, table: AreaTable, genome: Genome, key: number, coat: Element[], unit: number,
  spacingAt: (u: number, around: number, at: SurfaceSample) => number, minSpacing: number): Generator<void, Element[], void> {
  if (plan.zones.every(zone => zone.carpet === false)) return [];
  const room = new Room(coat, unit * 1.5, unit * 3);
  const salt = (key ^ 0x6a09e667) >>> 0;
  const fine = 0.6 * (1.15 - 0.3 * genome.organs.carpet);
  // Grains gather in patches with smooth bare skin between: dense and fine at a patch's heart,
  // sparser and larger towards its edge, none outside.
  const patch = makePatch(key, 0x2545f491, unit * 6);
  const bareBelow = 0.25 - 0.45 * genome.organs.carpet;
  const heart = (at: SurfaceSample) => smooth(bareBelow, bareBelow + 0.9, patch(at.px, at.py, at.pz));
  const carpetAt = (u: number, around: number, at: SurfaceSample) => {
    const h = heart(at);
    if (h <= 0) return -1;
    const g = fine * spacingAt(u, around, at) * (1.6 - 0.6 * h);
    if (g <= 0) return -1;
    const lift = 0.12 * g;
    return room.free(at.px + at.nx * lift, at.py + at.ny * lift, at.pz + at.nz * lift, 0.6 * g) >= 0.27 * g ? g : -1;
  };
  const sites = yield* scatterSteps(plan.body, table, { key: salt, spacing: carpetAt, minSpacing: fine * minSpacing, maxCount: 3800, tries: 2.5, relax: 0 });
  const carpet: Element[] = [];
  const axis: [number, number, number] = [0, 0, 0];
  for (const site of sites) {
    const want = 0.62 * site.gap * (0.9 + 0.2 * unitAt(salt, site.id, 4)) * (0.7 + 0.4 * heart(site.at));
    const a = site.at, lift = 0.2 * want;
    const r = room.free(a.px + a.nx * lift, a.py + a.ny * lift, a.pz + a.nz * lift, want);
    if (r < 0.45 * want) continue;
    const d = Math.min(1.9 * r, want * 1.6);
    lean(site, 0, undefined, 0, 1, salt, axis);
    carpet.push(element(site, 'grain', d, d, -1, 0.2, salt, axis));
  }
  return carpet;
}

/**
 * A smooth field over creature space, about -1..1, in patches about `scale` across: four plane
 * waves in directions and phases keyed by the creature. Used so neighbours agree (sizes, comb,
 * carpet) instead of each element drawing its own noise.
 */
function makePatch(key: number, salt: number, scale: number): (x: number, y: number, z: number) => number {
  const k = TAU / scale, w: number[] = [];
  for (let i = 0; i < 4; i++) {
    const zc = 2 * unitAt(key ^ salt, i, 0) - 1, a = unitAt(key ^ salt, i, 1) * TAU, r = Math.sqrt(1 - zc * zc);
    const f = k * (0.7 + 0.6 * unitAt(key ^ salt, i, 3));
    w.push(r * Math.cos(a) * f, zc * f, r * Math.sin(a) * f, unitAt(key ^ salt, i, 2) * TAU);
  }
  return (x, y, z) => {
    let v = 0;
    for (let i = 0; i < 16; i += 4) v += Math.sin(w[i] * x + w[i + 1] * y + w[i + 2] * z + w[i + 3]);
    return v * 0.5;
  };
}

/** The direction the coat is combed at a point: a smooth vector field over the body, keyed by the creature. */
function makeFlow(key: number, scale: number): (x: number, y: number, z: number, out: [number, number, number]) => void {
  const fx = makePatch(key, 0x1b873593, scale), fy = makePatch(key, 0xcc9e2d51, scale), fz = makePatch(key, 0x85ebca6b, scale);
  const gz = 2 * unitAt(key, 0x7f4a, 0) - 1, ga = unitAt(key, 0x7f4a, 1) * TAU, gr = Math.sqrt(1 - gz * gz);
  const bias = [gr * Math.cos(ga) * 0.8, gz * 0.8, gr * Math.sin(ga) * 0.8];
  return (x, y, z, out) => { out[0] = fx(x, y, z) + bias[0]; out[1] = fy(x, y, z) + bias[1]; out[2] = fz(x, y, z) + bias[2]; };
}

/** The axis of an organ at a site: the normal, combed along the body's flow, leaning to a direction, tilted a little. */
function lean(site: Site, sweep: number, to: [number, number, number] | undefined, by: number, stiff: number, key: number, out: [number, number, number],
  flow?: [number, number, number]) {
  const a = site.at;
  // Combed along the local flow of the body (a smooth field: neighbours lean together), or
  // along growing u without one; every element a small tilt of its own.
  let cx = a.tx, cy = a.ty, cz = a.tz, combBy = sweep;
  if (flow) {
    const d = flow[0] * a.nx + flow[1] * a.ny + flow[2] * a.nz;
    const px = flow[0] - a.nx * d, py = flow[1] - a.ny * d, pz = flow[2] - a.nz * d, pl = Math.hypot(px, py, pz);
    if (pl > 1e-3) { cx = px / pl; cy = py / pl; cz = pz / pl; combBy = Math.max(Math.abs(sweep), 0.45) * Math.min(pl, 1); }
  }
  const comb = Math.tan(Math.min(Math.max(combBy, -1.2), 1.2)) * (1 - stiff) * 0.6;
  const spin = unitAt(key, site.id, 8) * TAU, tilt = 0.05 + 0.04 * unitAt(key, site.id, 9);
  const ox = a.ax * Math.cos(spin) + a.tx * Math.sin(spin), oy = a.ay * Math.cos(spin) + a.ty * Math.sin(spin), oz = a.az * Math.cos(spin) + a.tz * Math.sin(spin);
  let x = a.nx + cx * comb + ox * tilt, y = a.ny + cy * comb + oy * tilt, z = a.nz + cz * comb + oz * tilt;
  if (to && by > 0) { x += to[0] * by; y += to[1] * by; z += to[2] * by; }
  let l = Math.hypot(x, y, z) || 1;
  x /= l; y /= l; z /= l;
  // Never closer than about 70 degrees to the skin.
  const up = x * a.nx + y * a.ny + z * a.nz;
  if (up < 0.35) {
    const k = 0.35 - up;
    x += a.nx * k; y += a.ny * k; z += a.nz * k;
    l = Math.hypot(x, y, z) || 1;
    x /= l; y /= l; z /= l;
  }
  out[0] = x; out[1] = y; out[2] = z;
}

/** An element at a site along `axis`, root sunk below the skin; its mesh variant the nearest in proportion. */
function element(site: Site, kind: ElementKind, width: number, length: number, slot: number, tone: number, key: number, axis: [number, number, number]): Element {
  const def = ELEMENTS[kind], a = site.at, radius = width / 2;
  let variant = 0;
  if (def.stretch) {
    let best = Infinity;
    def.variants.forEach((v, i) => { const d = Math.abs(Math.log(length / width / v)); if (d < best) { best = d; variant = i; } });
  } else {
    variant = length / width > def.variants[0] * 1.2 ? def.variants.length - 1 : 0;
  }
  // The equator of an eye sits just below the skin. A free bead would
  // expose its base at a grazing view and obscure the pupil from the side.
  const sink = (tone === 4 ? 0.72 : def.sink) * radius;
  return {
    kind, variant, def, site,
    root: [a.px - a.nx * sink, a.py - a.ny * sink, a.pz - a.nz * sink],
    axis: [axis[0], axis[1], axis[2]],
    normal: [a.nx, a.ny, a.nz],
    length, radius,
    rand: unitAt(key, site.id, 6),
    rank: unitAt(key, site.id, 7),
    look: [tone, slot < 0 ? 0.3 : 1, def.stiff, a.f],
    motion: 0,
    alive: true,
  };
}

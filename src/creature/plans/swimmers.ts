import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import { skinPart, sweep } from '../anatomy';
import { Body, type Part } from '../parts';
import { BARE, bare, bump, carried, clamp01, curve, dyed, ease, eye, grafted, laid, lerp, limb, nearest, spot, sprung, thicket, turned, turnTo, type Dye, type LimbSpec, type Place, type Stem } from './kit';
import { isopod, radiodont } from './crust';
import { TAU, V } from './shared';
import { lie, spineOf, trunk, type Made, type Make } from './spine';
import type { Plan, Ring } from './types';

/**
 * Natantia: animals that swim head first (docs/FAUNA-NOTES.md, part 7). Seven body plans of
 * open water and the deep sea floor. Each one is built round a spine from head (+x) to tail;
 * whatever a segment carries (scales, paddles, legs, gills) moves with its place on the spine
 * and beats in turn, tail to head or head to tail, as the animal does.
 */
type Form = 'scaleworm' | 'glassworm' | 'radiodont' | 'slug' | 'comb' | 'isopod' | 'cucumber';
const FORMS: Form[] = ['slug', 'radiodont', 'scaleworm', 'comb', 'isopod', 'glassworm', 'cucumber'];

const DYES: Record<Form, Dye[]> = {
  // See DANCER and DRAGON.
  slug: [],
  radiodont: [
    [[0.7, 0.09, 45], [0.38, 0.09, 30], [0.92, 0.05, 80], [0.78, 0.15, 65], [0.6, 0.16, 28]],
    [[0.6, 0.06, 205], [0.3, 0.05, 225], [0.93, 0.03, 120], [0.78, 0.15, 45], [0.58, 0.13, 30]],
    [[0.78, 0.07, 95], [0.42, 0.08, 75], [0.95, 0.03, 95], [0.62, 0.17, 25], [0.62, 0.13, 40]],
    [[0.58, 0.17, 25], [0.32, 0.13, 15], [0.95, 0.04, 70], [0.86, 0.13, 85], [0.6, 0.18, 30]],
    [[0.6, 0.13, 300], [0.34, 0.14, 290], [0.94, 0.03, 310], [0.84, 0.13, 180], [0.6, 0.16, 335]],
    [[0.86, 0.03, 80], [0.3, 0.03, 60], [0.98, 0.01, 90], [0.72, 0.18, 45], [0.68, 0.14, 40]],
  ],
  scaleworm: [
    [[0.62, 0.05, 55], [0.3, 0.04, 40], [0.9, 0.04, 85], [0.85, 0.14, 88], [0.55, 0.13, 30]],
    [[0.75, 0.08, 20], [0.42, 0.12, 12], [0.95, 0.02, 60], [0.88, 0.13, 90], [0.6, 0.16, 18]],
    [[0.55, 0.06, 285], [0.28, 0.06, 290], [0.9, 0.04, 300], [0.8, 0.13, 180], [0.55, 0.14, 350]],
  ],
  comb: [
    [[0.85, 0.02, 220], [0.68, 0.12, 15], [0.97, 0.01, 200], [0.85, 0.12, 190], [0.7, 0.13, 20]],
    [[0.82, 0.05, 15], [0.6, 0.17, 20], [0.97, 0.01, 60], [0.86, 0.12, 150], [0.62, 0.18, 22]],
    [[0.84, 0.04, 300], [0.55, 0.14, 310], [0.96, 0.02, 280], [0.86, 0.13, 100], [0.66, 0.15, 340]],
  ],
  isopod: [
    [[0.82, 0.035, 60], [0.55, 0.07, 45], [0.95, 0.02, 80], [0.72, 0.13, 40], [0.65, 0.12, 30]],
    [[0.62, 0.05, 235], [0.36, 0.06, 250], [0.92, 0.02, 220], [0.78, 0.13, 55], [0.6, 0.11, 25]],
    [[0.68, 0.1, 38], [0.4, 0.12, 28], [0.94, 0.03, 70], [0.85, 0.12, 85], [0.58, 0.16, 25]],
  ],
  glassworm: [
    [[0.74, 0.09, 50], [0.58, 0.19, 32], [0.97, 0.02, 80], [0.84, 0.17, 85], [0.66, 0.18, 28]],
    [[0.72, 0.08, 215], [0.5, 0.14, 235], [0.97, 0.01, 200], [0.8, 0.17, 60], [0.62, 0.17, 20]],
    [[0.7, 0.12, 345], [0.52, 0.2, 350], [0.97, 0.01, 60], [0.88, 0.15, 95], [0.6, 0.2, 15]],
  ],
  cucumber: [
    [[0.66, 0.15, 20], [0.42, 0.15, 18], [0.9, 0.05, 30], [0.8, 0.13, 50], [0.45, 0.13, 30]],
    [[0.7, 0.11, 340], [0.42, 0.14, 335], [0.93, 0.03, 340], [0.84, 0.1, 70], [0.45, 0.14, 20]],
    [[0.82, 0.03, 80], [0.55, 0.08, 40], [0.96, 0.02, 90], [0.76, 0.15, 30], [0.5, 0.13, 25]],
  ],
};

/** A row of hairs or bristles as one flat tuft: ridges that split towards the tip. */
const tuft = (base: Vector3, tip: Vector3, w: number, up: Vector3, g: number, paint: LimbSpec['paint']) => limb({
  points: [base, base.clone().lerp(tip, 0.5).addScaledVector(up, w * 0.2), tip], dorsal: up, oval: [0.35, 1], rows: 9, sides: 16, close: 'end', g, paint,
  r: (u) => w * lerp(0.5, 1, u), form: (u, a) => 1 - 0.45 * u * (0.5 + 0.5 * Math.cos(a * 10)),
});

// ---------------------------------------------------------------------------------------

/** Hexabranchus, Glossodoris, Chromodoris in the water: crimson, violet, amber, lagoon, ivory. */
const DANCER: Dye[] = [
  [[0.58, 0.21, 25], [0.4, 0.17, 18], [0.96, 0.03, 60], [0.8, 0.16, 62], [0.6, 0.2, 28]],
  [[0.6, 0.17, 315], [0.4, 0.17, 300], [0.97, 0.02, 320], [0.86, 0.16, 90], [0.62, 0.2, 340]],
  [[0.78, 0.15, 62], [0.6, 0.19, 38], [0.98, 0.02, 90], [0.62, 0.21, 22], [0.72, 0.18, 45]],
  [[0.6, 0.11, 220], [0.36, 0.11, 255], [0.96, 0.03, 200], [0.84, 0.16, 85], [0.58, 0.13, 230]],
  [[0.93, 0.03, 60], [0.68, 0.17, 25], [0.99, 0.01, 90], [0.62, 0.22, 20], [0.74, 0.15, 30]],
];
/** Glaucus atlanticus, Flabellina iodinea, Coryphella, a deep green one. */
const DRAGON: Dye[] = [
  [[0.82, 0.05, 235], [0.36, 0.17, 264], [0.97, 0.015, 220], [0.56, 0.19, 258], [0.6, 0.14, 250]],
  [[0.52, 0.19, 305], [0.36, 0.17, 295], [0.95, 0.04, 320], [0.74, 0.2, 48], [0.56, 0.2, 320]],
  [[0.92, 0.02, 40], [0.5, 0.2, 18], [0.99, 0.01, 90], [0.62, 0.22, 28], [0.7, 0.16, 25]],
  [[0.72, 0.1, 180], [0.34, 0.09, 200], [0.97, 0.03, 130], [0.84, 0.16, 92], [0.56, 0.12, 180]],
];

/** Nudibranchs that leave the ground: the Spanish dancer, all mantle, and the blue dragon, all fingers. */
const slug = (m: Make): Made => (m.U(1) < 0.42 ? dragon(m) : dancer(m));

/** A horn of a sea slug: a stalk and a club of close leaves. */
function horn(parts: Part[], skin: Part, b: Vector3, d: Vector3, back: Vector3, len: number, r: number, leaves: number, g: number) {
  parts.push(sprung(limb({
    points: curve([b.clone().addScaledVector(d, -0.05), b.clone().addScaledVector(d, len * 0.5), b.clone().addScaledVector(d, len).addScaledVector(back, len * 0.25)]), rows: 80, sides: 18, g,
    r: (u) => r * (1 + 0.5 * ease(0.34, 0.5, u) - 0.95 * ease(0.6, 1, u) + 0.5 * bump(u, 0.1)),
    form: (u, a) => 1 + 0.4 * ease(0.34, 0.42, u) * (1 - ease(0.93, 1, u)) * (Math.abs(((u * leaves * 1.6 + 0.12 * Math.cos(a)) % 1) - 0.5) * 2 - 0.5),
    paint: (u, _a, _s, p) => { const on = ease(0.32, 0.4, u); p.tip = on * 0.95; p.deep = 0.4 * on * Math.abs(((u * leaves * 1.6) % 1) - 0.5); p.pale = 0.5 * ease(0.92, 1, u); p.thin = 0.3; },
  }), skin, { blend: 0.2 }));
}

function dancer({ parts, P, U }: Make): Made {
  // A broad oval of flesh, thick along the middle and thin as cloth at the rim. The whole body
  // bends up and down as it swims, and the rim, longer than the body it hems, falls into folds.
  const Q = lie(0.16 + 0.3 * U(2), 0.78 + 0.25 * U(3)), A = 1.22 + 0.2 * P.size, B = 0.72 + 0.2 * P.flare, m = 7 + Math.round(4 * U(4)), fine = 2 * m + 3 + Math.floor(5 * U(5)), deep = 0.13 + 0.1 * P.skirt, bend = 0.2 + 0.14 * P.curve, ph = U(6) * TAU, hemp = U(7) * TAU, design = Math.floor(U(8) * 4);
  const swell = (x: number, z: number) => (0.17 + 0.07 * P.tall) * bump(z, 0.3) * Math.sqrt(Math.max(0, 1 - (x * 0.98) ** 4));
  const wave = (x: number) => bend * Math.sin(x * 2.5 + ph) - 0.12 * x * x;
  // The mantle at rho (0 middle, 1 rim), round from the tail; over is 1 on the back, -1 below.
  const skin = (q: number, a: number, over: number) => {
    const c = Math.cos(a), sn = Math.sin(a), lap = q ** 3, hem = q ** 7, f = m * a + hemp + 0.7 * Math.sin(2 * a + ph);
    const k = q * (1 + 0.05 * lap * Math.cos(f * 2) + 0.035 * hem * Math.cos(fine * a)), x = k * c, z = k * sn * (1 - 0.16 * c), y = wave(x) + lap * deep * Math.sin(f) + hem * 0.045 * Math.sin(fine * a + hemp) - 0.16 * q * q * sn * sn + 0.1 * lap;
    const body = swell(x, z * B), pile = over > 0 ? body : -0.55 * body;
    return Q.put(-x * A, y + pile + over * (0.012 + 0.022 * (1 - q)), z * B);
  };
  const turn = 0.6, rim = 0.99, sweepBack = (p: import('../parts').Paint, q: number, a: number) => { const h = 0.06 + 0.17 * q ** 2; p.fx = Q.up.x * h; p.fy = Q.up.y * h; p.fz = Q.up.z * h; p.phase = -Math.cos(a) * q * 2.4 - 0.7 * q * q; };
  const balls: number[] = []; for (let i = -4; i <= 4; i++) { const c = Q.put(-i * 0.21 * A, wave(i * 0.21), 0); balls.push(c.x, c.y, c.z, 0.16); }
  const mantle = skinPart({
    rows: 84, sides: 340, selfRoom: true, balls, g: 0.4, thick: (u) => (u < turn ? 0.2 - 0.17 * (u / turn) : 0.1),
    at: (u, a, o) => { const v = u < turn ? skin(rim * (u / turn) ** 0.85, a, 1) : skin(rim * (1 - (u - turn) / (1 - turn)) ** 0.85, a, -1); o[0] = v.x; o[1] = v.y; o[2] = v.z; },
    core: (u, a, o) => { const q = u < turn ? rim * (u / turn) ** 0.85 : rim * (1 - (u - turn) / (1 - turn)) ** 0.85, v = Q.put(-q * Math.cos(a) * A * 0.94, wave(q * Math.cos(a)), q * Math.sin(a) * B * 0.9); o[0] = v.x; o[1] = v.y; o[2] = v.z; },
    paint: (u, a, _s, p) => {
      const back = u < turn, q = back ? (u / turn) ** 0.85 : (1 - (u - turn) / (1 - turn)) ** 0.85, x = q * Math.cos(a), z = q * Math.sin(a), hemOn = ease(0.86, 0.9, q + 0.018 * Math.sin(fine * a + 1)), line = bump(q - 0.985, 0.022);
      const veins = 0.5 + 0.5 * Math.cos(a * (m * 4) + 3 * Math.sin(q * 7 + a * 3)), cloud = Math.sin(x * 9 + 2 * Math.sin(z * 7 + hemp)) * Math.sin(z * 10 + 2 * Math.sin(x * 6 + ph)), mid = bump(z, 0.24);
      p.thin = 0.15 + 0.75 * ease(0.35, 0.95, q); sweepBack(p, q, a);
      if (design === 0) { p.mark = 0.8 * ease(0.05, 0.5, cloud) * (1 - hemOn); p.pale = 0.5 * ease(0.35, 0.75, -cloud) * (1 - hemOn); }
      else if (design === 1) { const sx = x * 11, sz = z * 8 + (Math.floor(sx) % 2) * 0.5, i = Math.floor(sx), j = Math.floor(sz), rnd = Math.abs(Math.sin(i * 41.3 + j * 17.7)); p.pale = 0.95 * ease(0.34, 0.24, Math.hypot(sx - i - 0.5, sz - j - 0.5) / (0.45 + 0.75 * rnd)) * (1 - hemOn); p.mark = 0.5 * mid; }
      else if (design === 2) p.mark = 0.9 * ease(0.45, 0.9, veins) * ease(0.18, 0.5, q) * (1 - hemOn) + 0.5 * mid * (1 - hemOn);
      else { p.mark = 0.85 * ease(0.72, 0.62, q) * ease(-0.5, 0.35, cloud + 0.4); p.pale = 0.45 * bump(q - 0.76, 0.05); }
      p.pale = Math.max(p.pale, 0.9 * hemOn * (1 - line)); p.tip = 0.95 * line; p.hollow = 0.22 * (1 - veins) * ease(0.3, 0.8, q);
      if (!back) { p.mark *= 0.5; p.pale = Math.max(p.pale, 0.3); }
    },
  });
  parts.push(mantle);
  const top = (x: number, z: number) => { const q = Math.hypot(x, z), v = skin(q, Math.atan2(z, x), 1); return v; };
  // Horns, two flaps by the mouth, and six gills like small trees round the vent.
  for (const z of [-1, 1]) {
    horn(parts, mantle, top(-0.74, z * 0.17), Q.put(0.32, 1, z * 0.3).normalize(), Q.back, 0.3 + 0.12 * U(9), 0.044, 9 + Math.round(6 * U(10)), 0.4);
    const under: Place = { host: mantle, u: turn + (1 - turn) * (1 - (0.8 / rim) ** (1 / 0.85)), a: Math.PI - z * 0.2 }, b = spot(mantle, under.u, under.a).p; parts.push(grafted(limb({ points: curve([b, b.clone().add(Q.put(0.1, -0.06, z * 0.04)), b.clone().add(Q.put(0.26, -0.03, z * 0.1)), b.clone().add(Q.put(0.36, 0.05, z * 0.19))], 10), dorsal: Q.up, oval: [0.4, 1], rows: 18, sides: 16, g: 0.4, r: (u) => 0.05 + 0.035 * u, form: (u, a) => 1 + 0.12 * u * Math.cos(9 * a), paint: (u, a, _s, p) => { p.tip = 0.8 * ease(0.8, 1, u); p.thin = 0.4; sweepBack(p, lerp(0.8, 0.95, u), Math.PI); void a; } }), under, { flare: 0.6, from: 0.14 }));
  }
  const vent = top(0.52, 0), gl = 0.3 + 0.14 * P.reach;
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU + 0.52, out = Q.side.clone().multiplyScalar(Math.sin(a)).addScaledVector(Q.back, Math.cos(a)), p1 = vent.clone().addScaledVector(out, 0.05).addScaledVector(Q.up, -0.03), len = gl * (0.85 + 0.3 * U(40 + j));
    feather(parts, [p1, p1.clone().addScaledVector(Q.up, len * 0.45).addScaledVector(out, len * 0.35), p1.clone().addScaledVector(Q.up, len * 0.8).addScaledVector(out, len * 0.95)], out, len * 0.36, 10, 0.4, a, (u, side, p) => { p.tip = side ? 0.8 * ease(0.3, 1, side) : 0.5; p.pale = side ? 0.2 : 0.6 * (1 - u); p.thin = side ? 0.6 : 0.2; }, 0.12, mantle);
  }
  return { mode: 'swim', dyes: DANCER, tissue: { soft: 'mantle', scale: 0.5, print: 0.05, stain: 0.3, rate: 1.9, relief: 0.6 } };
}

function dragon({ parts, P, U }: Make): Made {
  // Glaucus: a tapering body that hangs at the surface on three pairs of arms, each arm a fan of
  // fingers. Half the animal is fingers.
  const Q = lie(0.12 + 0.3 * U(2), 0.95 + 0.25 * U(3)), L = 2.5, sw = 0.16 + 0.22 * P.curve, w = (u: number) => (0.17 + 0.05 * P.size) * (0.62 + 0.42 * ease(0, 0.1, u)) * (1 - 0.93 * ease(0.22, 1, u) ** 0.8), h = (u: number) => w(u) * 0.85;
  const s = spineOf([Q.put(L / 2, 0.05, 0), Q.put(L / 4, 0.08, -sw), Q.put(0, 0, -sw * 0.35), Q.put(-L / 4, 0, sw * 0.8), Q.put(-L / 2, 0.1, -sw * 0.6)], h, w, Q.up);
  const beat = (p: import('../parts').Paint, u: number, k: number, z: number) => { const b = 0.13 * k; p.fx = Q.up.x * b; p.fy = Q.up.y * b; p.fz = Q.up.z * b; p.phase = -u * 5 + 0.25 * z; };
  const body = trunk(s, {
    rows: 150, sides: 34, form: (u, a) => 1 + 0.05 * Math.sin(u * 60) * ease(0.2, 0.8, Math.abs(Math.sin(a))),
    paint: (u, a, _s, p) => { const top = Math.abs(turnTo(a, 0)); p.mark = 0.97 * bump(top - 0.95, 0.24) * ease(0.01, 0.06, u); p.pale = 0.85 * bump(top, 0.5) + 0.4 * ease(2, 2.8, top); p.tip = 0.6 * bump(top - 1.5, 0.12); p.thin = 0.2 + 0.4 * ease(0.6, 1, u); beat(p, u, 0.25 * u, 0); },
  });
  parts.push(body);
  const fingers: Stem[] = [], home: [number, number][] = [], pairs = 3 + (U(4) < 0.35 ? 1 : 0), long = 0.62 + 0.32 * P.reach;
  for (let g = 0; g < pairs; g++) for (const z of [-1, 1]) {
    const u = [0.2, 0.42, 0.6, 0.75][g], f = s.at(u), size = [1, 0.74, 0.5, 0.34][g], arm = (0.3 + 0.14 * P.flare) * size, b = s.off(u, z * 0.6, 0), e = b.clone().addScaledVector(f.side, z * (arm + w(u) * 0.5)).addScaledVector(f.t, 0.05 * size).addScaledVector(f.up, 0.04);
    const limbs = sprung(limb({ points: curve([b, b.clone().lerp(e, 0.55).addScaledVector(f.up, 0.03), e], 10), dorsal: f.up, oval: [0.8, 1.15], rows: 24, sides: 18, g: u, r: (q) => (0.1 - 0.012 * q) * size ** 0.6 * (1 - 0.25 * Math.sin(Math.PI * q)), paint: (q, a, _s, p) => { p.pale = 0.6 * ease(0, 1, Math.cos(a)); p.mark = 0.85 * bump(Math.abs(turnTo(a, 0)) - 1.1, 0.3); beat(p, u, 0.25 + 0.35 * q, z); } }), body, { blend: 0.4 });
    parts.push(limbs);
    const n = Math.round((15 + 7 * P.count) * size ** 0.55);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), an = lerp(-1.75, 1.85, k), rank = i % 2, l = long * size ** 0.8 * (0.42 + 0.62 * Math.cos((an - 0.1) * 0.72)) * (0.9 + 0.2 * U(20 + g, i * 2 + (z > 0 ? 1 : 0))) * (rank ? 0.8 : 1), d = f.side.clone().multiplyScalar(z * Math.cos(an)).addScaledVector(f.t, Math.sin(an)).addScaledVector(f.up, 0.1 + 0.34 * rank).normalize(), from = e.clone().addScaledVector(d, 0.03 * size), bow = f.up.clone().multiplyScalar(0.16 * l).addScaledVector(f.t, 0.1 * l);
      fingers.push({ on: nearest(limbs, from), from, via: from.clone().addScaledVector(d, l * 0.55).add(bow), to: from.clone().addScaledVector(d, l).addScaledVector(f.t, 0.12 * l), r: 0.036 * size ** 0.45 * (0.85 + 0.3 * U(24 + g, i)), g: u, dorsal: f.up }); home.push([u, z]);
    }
  }
  parts.push(thicket(fingers, {
    rows: 16, sides: 10, solid: true, foot: { rings: 2, flare: 0.5, rise: 0.8, blend: 0.12 }, r: (q) => 0.62 + 0.62 * Math.sin(Math.PI * clamp01(0.1 + 0.62 * q)) ** 1.4 - 0.95 * ease(0.72, 1, q) ** 1.5,
    paint: (q, a, k, p) => { const top = Math.abs(turnTo(a, 0)); p.tip = 0.9 * ease(0.22, 0.45, q) * (1 - ease(0.84, 0.9, q)); p.mark = 0.95 * Math.max(bump(q - 0.8, 0.1), 0.8 * bump(top - 1.3, 0.3) * (1 - q)); p.pale = 0.95 * ease(0.89, 0.95, q) + 0.65 * (1 - ease(0.05, 0.3, q)); p.tip *= 1 - p.mark; p.thin = 0.35; beat(p, home[k][0], 0.6 + 0.55 * q, home[k][1]); },
  }));
  for (const z of [-1, 1]) { horn(parts, body, s.off(0.09, z * 0.4, 0.8), s.dir(0.09, z * 0.4, 1, -0.25).normalize(), s.at(0.09).t, 0.17, 0.028, 5, 0.09); parts.push(sprung(limb({ points: curve([s.off(0.02, z * 0.4, 0), s.off(0.02, z * 1, 0.2, -0.1), s.off(0.02, z * 1.7, 0.5, -0.13)]), rows: 20, sides: 12, g: 0.02, r: (u) => 0.04 * (1 - 0.65 * u), paint: (u, _a, _s, p) => { p.pale = 0.6 * u; p.mark = 0.7 * bump(u - 0.5, 0.18); } }), body)); }
  return { mode: 'swim', dyes: DRAGON, tissue: { soft: 'mantle', scale: 0.4, print: 0.04, stain: 0.25, rate: 1.5, relief: 0.6 } };
}

/** A feather: a rachis and two combs of leaflets, each comb one pleated sheet. */
export function feather(parts: Part[], line: Vector3[], out: Vector3, wide: number, leaflets: number, g: number, phase: number,
  paint: (u: number, side: number, p: import('../parts').Paint) => void, sway = 0.12, skin?: Part) {
  const pts = curve(line, 16), L = line[0].distanceTo(line[line.length - 1]), r = wide * 0.12;
  const move = (u: number, p: import('../parts').Paint) => { const m = L * sway * u * u; p.fx = out.x * m; p.fy = out.y * m + m * 0.2; p.fz = out.z * m; p.phase = phase * 2 - u * 1.5; };
  const rachis = limb({ points: pts, dorsal: out, rows: 14, sides: 7, g, r: (u) => r * (1.2 - 0.9 * u), paint: (u, _a, _s, p) => { paint(u, 0, p); move(u, p); } });
  parts.push(skin ? sprung(rachis, skin) : rachis);
  parts.push(laid(sweep({
    points: pts, dorsal: out, rows: leaflets * 6, sides: 14, g, radius: () => wide * 0.3,
    section: (u, a, w) => {
      // Leaflets: the width saws in and out, the sheet bends up on both sides of the rachis.
      const env = Math.sin(Math.PI * Math.min(0.04 + u * 1.02, 1)) ** 0.7 * (1 - 0.45 * u), tooth = 0.5 + 0.5 * Math.cos(u * leaflets * TAU), c = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** 0.6;
      const reach = wide * env * lerp(0.22, 1, tooth ** 0.6);
      w[1] = x * reach; w[0] = Math.cos(a) * wide * 0.045 * env + wide * 0.5 * env * (Math.abs(x) * lerp(0.3, 1, tooth)) ** 2 * 0.7; w[2] = Math.abs(x) * reach * 0.55;
    },
    paint: (u, a, _s, p) => { paint(u, Math.abs(Math.sin(a)), p); p.hollow = 0.35 * (1 - (0.5 + 0.5 * Math.cos(u * leaflets * TAU))); move(u, p); },
  }), rachis));
}

function scaleworm({ parts, rings, P, U }: Make): Made {
  // Polynoid worms (Eunoe, Branchipolynoe, Iphione): pairs of overlapping scales down the back,
  // each on a stalk, and under them paddles that carry fans of golden bristles.
  const n = 13 + Math.round(9 * P.count), L = 2.4 + 0.4 * P.size, stout = 0.72 + 0.6 * P.tall;
  const w = (u: number) => 0.33 * stout * (0.45 + 0.6 * Math.sin(Math.PI * clamp01(0.12 + 0.8 * u)) ** 0.7), h = (u: number) => w(u) * 0.6;
  const arch = (U(1) - 0.35) * 0.35, Q = lie(0.2 + 0.3 * U(10), 0.85 + 0.25 * U(11)), sw = 0.5 * (U(12) - 0.5);
  const s = spineOf([Q.put(L / 2, -arch * 0.4, sw), Q.put(L / 5, arch, -sw * 0.8), Q.put(-L / 5, arch * 0.7, -sw * 0.4), Q.put(-L / 2, -arch * 0.6, sw)], h, w, Q.up);
  const body = trunk(s, { rows: 130, sides: 26, form: (u) => 0.9 + 0.12 * Math.abs(Math.sin(u * n * Math.PI)), paint: (u, a, _s, p) => { p.hollow = 0.6 * (1 - Math.abs(Math.sin(u * n * Math.PI))) ** 3; p.pale = 0.45 * ease(0, 1, -Math.cos(a)); p.mark = 0.4 * ease(0.2, 1, Math.cos(a)); } });
  parts.push(body);
  const stalks: Stem[] = [], long = 0.55 + 0.75 * P.fringe, frill = U(2) < 0.5, eyelet = Math.floor(U(3) * 3);
  for (let j = 0; j < n; j++) for (const z of [-1, 1]) {
    const u = 0.05 + (0.92 * (j + 0.5)) / n, f = s.at(u), W = w(u), ph = -j * 0.7;
    // The paddle, its cirrus and its two fans of bristles.
    const b = s.off(u, z * 0.75, -0.25), out = f.side.clone().multiplyScalar(z), tip = b.clone().addScaledVector(out, W * 0.75).addScaledVector(f.t, W * 0.1);
    const beat = (k: number, p: import('../parts').Paint) => { p.fx = 0.05 * k; p.fy = 0.035 * k; p.phase = ph; };
    parts.push(sprung(limb({ points: [b, b.clone().lerp(tip, 0.5), tip], dorsal: f.up, oval: [1.1, 0.7], rows: 9, sides: 10, g: u, r: (q) => W * lerp(0.36, 0.2, q), form: (q) => 1 + 0.06 * Math.sin(q * 20), paint: (q, _a, _s, p) => { p.pale = 0.4; p.mark = 0.4 * q; p.hollow = 0.4 * bump(q, 0.15); beat(q, p); } }), body, { blend: 0.4, most: 0.8 }));
    const paddle = parts[parts.length - 1];
    for (const [lift, k] of [[0.45, 1], [-0.25, 0.75]] as const) {
      const d = out.clone().addScaledVector(f.up, lift).addScaledVector(f.t, 0.35).normalize(), t2 = tip.clone().addScaledVector(d, W * 1.5 * long * k);
      parts.push(carried(tuft(tip.clone().addScaledVector(d, -W * 0.12), t2, W * 0.34 * k, f.up.clone().addScaledVector(out, -lift), u, (q, _a, _s, p) => { p.shell = 1; p.tip = 0.55 + 0.45 * q; p.hollow = 0.3 * (1 - q); beat(1 + q, p); }), { host: paddle, u: 1, a: 0 }));
    }
    parts.push(sprung(limb({ points: curve([tip.clone().addScaledVector(out, -W * 0.06), tip.clone().addScaledVector(out, W * 0.7).addScaledVector(f.up, W * 0.35), tip.clone().addScaledVector(out, W * 1.35 * (0.7 + long)).addScaledVector(f.up, W * 0.1)], 10), rows: 16, sides: 7, g: u, r: (q) => 0.02 * (1 - 0.6 * q) + 0.014 * bump(q - 0.8, 0.08), paint: (q, _a, _s, p) => { p.mark = 0.8 * bump(q - 0.62, 0.12); p.pale = 0.5; beat(1 + q, p); } }), paddle, { blend: 0.15 }));
    // The scale: a dished plate, overlapping the next one back, with its own eyespot and fringe.
    const R = Math.max(W * 0.98, (L / n) * 0.95), c = s.off(u, z * 0.52, 1.05), slope = f.side.clone().multiplyScalar(z * 0.5).addScaledVector(f.up, 1).addScaledVector(f.t, 0.28).normalize();
    const back = f.t.clone().addScaledVector(f.up, 0.24 + 0.1 * U(50 + j)).normalize();
    // The scale stands on a short stalk of the back (elytrophore), under its middle.
    const mid = c.clone().addScaledVector(back, R * 0.12), root = nearest(body, s.off(u, z * 0.42, 0.85));
    stalks.push({ on: root, from: c, to: mid.addScaledVector(slope, R * 0.05), r: R * 0.17, g: u });
    parts.push(carried(limb({
      points: [c.clone().addScaledVector(back, -R * 0.55), c.clone().addScaledVector(slope, R * 0.1), c.clone().addScaledVector(back, R * 1.05)], dorsal: slope, oval: [0.09, 1], rows: 18, sides: 28, g: u, spread: 'ends',
      r: () => R * 0.84, form: (q, a) => 1 + (frill ? 0.06 * Math.max(0, Math.sin(a * 14)) * ease(0.4, 0.9, q) : 0) + 0.9 * bump(Math.cos(a) - 1, 0.5) * Math.max(0, Math.sin(q * 26 + Math.sin(a * 6))) * 0.3,
      paint: (q, a, _s, p) => {
        const x = Math.sin(a), rr = Math.hypot(2 * q - 1, x * Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 2))), top = Math.cos(a) > -0.2;
        p.shell = 1; p.thin = 0.55 * ease(0.55, 1, rr); if (!top) { p.pale = 0.5; p.hollow = 0.5; return; }
        p.pale = 0.75 * ease(0.8, 0.97, rr);
        if (eyelet === 0) { p.deep = 0.85 * bump(rr, 0.28); p.tip = 0.85 * bump(rr - 0.42, 0.09); } else if (eyelet === 1) p.mark = 0.9 * ease(0.1, 0.6, Math.sin(rr * 16 + 1)); else { p.mark = 0.85 * ease(0.25, 0.8, q) * (1 - ease(0.85, 0.95, rr)); p.deep = 0.4 * bump(q - 0.75, 0.15); }
      },
    }), root));
  }
  parts.push(thicket(stalks, { rows: 4, sides: 9, tip: 0, foot: { rings: 3, flare: 0.9, rise: 0.5, blend: 0.5 }, r: (q) => 1 + 0.35 * q * q, paint: (_q, _a, _k, p) => { p.pale = 0.4; } }));
  // Head: palps, three antennae, four eyes.
  const wh = w(0.02);
  for (const [z, up, len, r] of [[-1, 0, 0.55, 0.05], [1, 0, 0.55, 0.05], [0, 0.6, 0.6, 0.026], [-0.6, 0.5, 0.42, 0.022], [0.6, 0.5, 0.42, 0.022]]) parts.push(sprung(limb({
    points: curve([s.off(0.03, z * 0.45, up), s.off(0.02, z * 0.8, up + 0.2, -len * 0.5), s.off(0.01, z * 1.5, up * 1.4 + 0.1, -len)], 12), rows: 26, sides: 10, g: 0.02, r: (u) => r * (1 - 0.65 * u) * (0.9 + 0.35 * bump(u - 0.75, 0.1)), paint: (u, _a, _s, p) => { p.mark = 0.7 * bump(u - 0.5, 0.15); p.pale = 0.4; p.fy = 0.05 * u * u; p.phase = z * 2; } }), body, { blend: 0.15 }));
  for (const [q, z] of [[0.045, 0.52], [0.075, 0.62]]) for (const e of [-1, 1]) parts.push(eye(rings, parts.length, s.off(q, e * z, 0.75), s.dir(q, e * 0.7, 0.8, -0.35), wh * 0.16, { g: q, stalk: 0.5, on: body }));
  return { mode: 'swim', tissue: { soft: 'mantle', hard: U(4) < 0.5 ? 'carapace' : 'nacre', scale: 0.4, hardScale: 0.5, print: 0.2, stain: 0.5, rate: 3.4, nacre: 0.45 + 0.5 * U(5), relief: 0.9 } };
}

function glassworm({ parts, rings, P, U }: Make): Made {
  // Tomopteris: a clear worm that rows with forked paddles, each fork ending in a round fin, and
  // carries two long cirri back from its head. The gut and the blood show through.
  const n = 19 + Math.round(8 * P.count), L = 2.5 + 0.4 * P.size, swing = 0.14 + 0.26 * P.curve, Q = lie(0.15 + 0.3 * U(10), 0.95 + 0.25 * U(11));
  const w = (u: number) => 0.17 * (0.8 + 0.5 * P.tall) * (0.6 + 0.5 * Math.sin(Math.PI * clamp01(0.1 + 0.75 * u))) * (1 - 0.86 * ease(0.62, 1, u));
  const s = spineOf([Q.put(L / 2, 0.1, 0), Q.put(L / 4, 0.08, -swing), Q.put(0, 0, 0), Q.put(-L / 4, 0, swing), Q.put(-L / 2, 0.08, -swing * 0.8)], w, w, Q.up);
  parts.push(limb({ points: s.line, rows: n * 10, sides: 16, g: (u) => u, r: (u) => w(u) * 0.36, form: (u) => 1 + 0.28 * Math.sin(u * n * TAU), paint: (u, _a, _s, p) => { p.mark = 0.75; p.deep = 0.4 * Math.max(0, Math.sin(u * n * TAU)); p.glow = 0.05; } }));
  const body = trunk(s, { rows: 130, sides: 28, form: (u) => 0.93 + 0.1 * Math.abs(Math.sin(u * n * Math.PI)), paint: (u, a, _s, p) => { p.thin = 0.97; p.pale = 0.05; p.tip = 0.5 * bump(Math.abs(turnTo(a, 0)), 0.12); p.hollow = 0.3 * (1 - Math.abs(Math.sin(u * n * Math.PI))) ** 4; } });
  parts.push(body);
  const reach = 0.55 + 0.5 * P.reach;
  for (let j = 0; j < n; j++) for (const z of [-1, 1]) {
    const u = 0.12 + (0.86 * j) / n, f = s.at(u), t = j / n, len = reach * (0.55 + 0.6 * Math.sin(Math.PI * clamp01(0.2 + t * 0.7))) * (1 - 0.75 * ease(0.6, 1, t)), ph = -j * 0.55, r = Math.min(0.055 * (1 - 0.6 * t), 0.5 * w(u));
    const b = s.off(u, z * 0.7, -0.1), out = f.side.clone().multiplyScalar(z).addScaledVector(f.up, -0.06).addScaledVector(f.t, 0.3).normalize(), m = b.clone().addScaledVector(out, len * 0.58);
    const beat = (k: number, p: import('../parts').Paint) => { const q = len * 0.26 * k * k; p.fx = f.t.x * q; p.fy = f.t.y * q; p.fz = f.t.z * q; p.phase = ph; };
    const foot = sprung(limb({ points: [b, b.clone().lerp(m, 0.5), m], rows: 12, sides: 12, g: u, r: (q) => r * (1.35 - 0.45 * q), oval: [1, 0.75], dorsal: f.up, paint: (q, _a, _s, p) => { p.thin = 0.75; p.mark = 0.35 * bump(q, 0.3); beat(0.6 * q, p); } }), body, { flare: 0.8, blend: 0.4 });
    parts.push(foot);
    for (const e of [-1, 1]) {
      const d = out.clone().addScaledVector(f.up, e * 0.5).normalize(), R = r * (1.9 + 0.9 * U(6)), c = m.clone().addScaledVector(d, R * 0.75);
      parts.push(sprung(limb({ points: [m.clone().addScaledVector(d, -r * 0.3), c, c.clone().addScaledVector(d, R * 1.15)], dorsal: f.t, oval: [0.16, 1], rows: 14, sides: 18, g: u, r: (q) => R * (0.45 + 0.6 * Math.sin(Math.PI * clamp01(q * 0.72 + 0.12))) * lerp(0.42, 1, ease(0, 0.32, q)), form: (_q, a) => 1 + 0.04 * Math.cos(a * 16),
        paint: (q, a, _s, p) => { const rr = Math.max(Math.abs(Math.sin(a)) * 0.9, Math.abs(q * 2 - 1.05)); p.thin = 0.9; p.tip = 0.9 * bump(q - 0.45, 0.13) * (1 - ease(0.3, 0.6, Math.abs(Math.sin(a)))); p.pale = 0.6 * ease(0.8, 0.98, rr); p.mark = 0.4 * ease(0.8, 0.95, rr); p.glow = 0.25 * p.tip; beat(0.6 + 0.6 * q, p); } }), foot, { flare: 0.4, blend: 0.2 }));
    }
  }
  const cl = 1.3 + 0.9 * U(7);
  for (const z of [-1, 1]) {
    parts.push(sprung(limb({ points: curve([s.off(0.04, z * 0.4, 0.2), s.off(0.02, z * 2.6, 0.6, -0.1), s.off(0.1, z * 4.6, 1.2, cl * 0.3), s.off(0.2, z * 5.2, 0.2, cl * 0.75)]), rows: 50, sides: 9, g: 0.05, r: (u) => 0.034 * (1 - 0.72 * u) + 0.02 * bump(u, 0.12), paint: (u, _a, _s, p) => { p.thin = 0.5; p.pale = 0.5; p.mark = 0.6 * Math.max(0, Math.sin(u * 60)); p.fy = 0.14 * u * u; p.phase = z * 0.7 - u * 2; } }), body, { blend: 0.1 }));
    parts.push(sprung(limb({ points: curve([s.off(0.02, z * 0.3, 0.5), s.off(0.0, z * 0.9, 1, -0.1), s.off(0, z * 1.9, 1.3, -0.12)]), rows: 20, sides: 10, g: 0.02, r: (u) => 0.05 * (1 - 0.6 * u), paint: (u, _a, _s, p) => { p.thin = 0.5; p.tip = 0.6 * u; } }), body));
    parts.push(eye(rings, parts.length, s.off(0.055, z * 0.72, 0.5), s.dir(0.05, z, 0.45, -0.3), w(0.05) * 0.24, { g: 0.05, stalk: 0.55, on: body, paint: (_u, _a, _s, p) => { p.tip = 0.5; } }));
  }
  return { mode: 'swim', tissue: { soft: 'jelly', scale: 0.7, print: 0.1, stain: 0.35, clear: 1.05, rate: 3.6, relief: 0.6 } };
}

function comb({ parts, P, U }: Make): Made {
  // Comb jellies: a clear body, eight rows of beating plates that split the light, the canals and
  // the stomach inside. Beroe is a sack with a wide mouth, Bolinopsis has two great lobes, the
  // sea gooseberry trails two fringed lines.
  const kind = Math.floor(U(1) * 3), L = kind === 0 ? 2.1 + 0.6 * P.tall : kind === 1 ? 1.9 : 1.6, R = (kind === 0 ? 0.62 : kind === 1 ? 0.68 : 0.66) * (0.85 + 0.3 * P.size), flat = kind === 2 ? 0.95 : 0.72;
  const axis = V(-1, 0.18 + 0.3 * U(2), 0).normalize(), base = axis.clone().multiplyScalar(-L / 2), up = V(0, 1, 0);
  // The far pole closes in a dome, with a dimple where the sense organ sits: a sine that starts late leaves it cut open.
  const pole = (u: number) => Math.sqrt(1 - (1 - Math.min(u / 0.25, 1)) ** 2), ph = U(30) * TAU;
  const prof = (u: number) => (kind === 2 ? 1 : pole(u)) * (kind === 0 ? Math.sin(Math.PI * clamp01(0.13 + 0.87 * u) ** 1.15) ** 0.62 * (0.92 + 0.12 * (1 - u)) : kind === 1 ? Math.sin(Math.PI * clamp01(0.05 + 0.95 * u) ** 0.85) ** 0.7 : Math.sin(Math.PI * u) ** 0.62);
  const groove = (a: number) => Math.cos(8 * a);
  /** The lips of a sack are soft and never lie in one plane. */
  const wave = (a: number) => 0.6 * Math.sin(2 * a + ph) + 0.32 * Math.sin(3 * a - 1.7 * ph) + 0.08 * Math.sin(5 * a + 2.3 * ph);
  // Stomach and canals first: seen through the body.
  parts.push(turned({ base, axis, dorsal: up, rows: 40, sides: 26, g: 0.4, ring: (u, a, q) => { q[0] = R * 0.4 * Math.sin(Math.PI * u) ** 0.7 * (1 + 0.16 * Math.cos(2 * a) + 0.05 * Math.sin(u * 30)); q[1] = L * (0.08 + 0.72 * u); }, paint: (u, _a, _s, p) => { p.mark = 0.85; p.deep = 0.4 * u; p.thin = 0.3; p.glow = 0.04; } }));
  const f = (u: number, a: number, k = 1) => { const x = up.clone().addScaledVector(axis, -up.dot(axis)).normalize(), z = new Vector3().crossVectors(axis, x), r = R * prof(u) * k; return base.clone().addScaledVector(axis, L * u).addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r * flat); };
  /**
   * The outside of a Bolinopsis at (t, a): radius and place along the axis. The two lobes are round paddles, neither quite as long
   * as the other, and the skin arrives at their margin going straight inwards, so that the lip rolls over it without an edge.
   */
  const wall = (t: number, a: number, q: number[]) => {
    const c = Math.cos(a) ** 2, k = 1 + 0.06 * Math.cos(a + ph), late = clamp01((t - 0.72) / 0.28), grown = ease(0.32, 1, t);
    q[0] = R * (Math.hypot(prof(t), 0.38 * ease(0.4, 1, t)) * Math.hypot(Math.cos(a), Math.sin(a) * flat) + (0.62 * ease(0.3, 0.92, t) - 0.24 * late ** 2) * c * k);
    q[1] = L * (t - 0.14 * late ** 2 + 0.44 * grown * (0.5 * ease(0, 1, c) + 0.5 * c) * k);
  };
  const body = turned({
    base, axis, dorsal: up, rows: kind === 1 ? 120 : 150, sides: kind === 1 ? 80 : 64, g: 0.4, thick: R * 0.4,
    ring: (u, a, q) => {
      if (kind === 1) {
        const x = u / 0.76, t = x < 0.25 ? 2 * x * x + x / 2 : Math.min(x, 1), roll = clamp01((u - 0.76) / 0.08) * (Math.PI / 2), in2 = clamp01((u - 0.84) / 0.16), e = 0.14 * R;
        wall(t, a, q); q[0] = q[0] * (1 - 0.035 * (1 - groove(a - TAU / 16)) * (1 - ease(0.6, 0.95, t))) - e * Math.sin(roll); q[1] += L * 0.018 * bump(t, 0.04) - e * (1 - Math.cos(roll));
        // From the lip the inside of the lobes runs down to the throat.
        if (in2) { q[0] = lerp(q[0], 0.07 * R, in2 ** 2); q[1] = lerp(q[1], 0.74 * L, 1 - (1 - in2) ** 2); }
        return;
      }
      const x = u / 0.86, t = x < 0.25 ? 2 * x * x + x / 2 : Math.min(x, 1), oval = Math.hypot(Math.cos(a), Math.sin(a) * flat), rib = 1 - 0.035 * (1 - groove(a - TAU / 16));
      if (kind === 2) { q[0] = R * prof(t) * rib * oval; q[1] = L * t; return; }
      // The sack flares to a soft lip, which rolls over and runs back in: its margin is as thick as a finger, never an edge.
      const w = prof(t), roll = clamp01((u - 0.86) / 0.06) * Math.PI, inn = clamp01((u - 0.92) / 0.08), e = 0.045 * R;
      q[0] = R * oval * ((w * w) / Math.hypot(w, 0.14 * ease(0.8, 1, t), 1e-4) * rib + 0.41 * ease(0.86, 1, t)) * (1 + 0.07 * wave(a + 1) * ease(0.84, 1, t)) * (1 - 0.3 * inn ** 2) - e * (1 - Math.cos(roll));
      q[1] = L * (t - 0.2 * inn + 0.018 * bump(t, 0.04)) + 0.13 * R * wave(a) * ease(0.8, 1, t) + e * Math.sin(roll);
    },
    paint: (u, a, _s, p) => { const e = bump(u - (kind === 1 ? 0.79 : 0.86), 0.05); p.thin = 0.95; p.pale = 0.25 * e; p.tip = 0.5 * e; p.mark = 0.4 * bump(u, 0.08) + 0.25 * e; p.hollow = 0.15 * (0.5 - 0.5 * groove(a - TAU / 16)); const m = 0.05 * ease(0.5, 1, u); p.fy = m; p.fz = m * 0.5; p.phase = a * 2; },
  });
  /** A point of the wall of a Bolinopsis, `k` of the way out. */
  const on = (t: number, a: number, k: number) => { const x = up.clone().addScaledVector(axis, -up.dot(axis)).normalize(), z = new Vector3().crossVectors(axis, x), q = [0, 0]; wall(t, a, q); return base.clone().addScaledVector(axis, q[1]).addScaledVector(x, Math.cos(a) * q[0] * k).addScaledVector(z, Math.sin(a) * q[0] * k); };
  // The canals draw in with the wall they run along, or they would come out through it. Drawn before it: they are seen through it.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU, pts: Vector3[] = [];
    for (let k = 0; k <= 20; k++) { const u = k / 20, b = a + 0.05 * Math.sin(k); pts.push(kind === 1 ? on(0.1 + 0.68 * u, b, 0.84) : f(0.1 + 0.8 * u, b, 0.8)); }
    parts.push(laid(limb({ points: pts, rows: 60, sides: 8, g: 0.4, r: (u) => 0.022 * (1 + 0.6 * Math.sin(u * 34 + i)), paint: (_u, _a, _s, p) => { p.mark = 0.8; p.thin = 0.3; } }), body));
  }
  parts.push(body);
  // The comb rows: plates across a raised ridge, each a little prism.
  const plates = 26 + Math.round(16 * P.fringe), from = 0.07, to = kind === 0 ? 0.84 : 0.8;
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU, pts: Vector3[] = [], out: Vector3[] = [];
    for (let k = 0; k <= 40; k++) { const u = lerp(from, to, k / 40);
      if (kind === 1) { const p = on(u, a, 1), c = on(u, a, 0), along = on(u + 0.01, a, 1).sub(on(u - 0.01, a, 1)).normalize(), o = p.clone().sub(c); pts.push(p); out.push(o.addScaledVector(along, -o.dot(along)).normalize()); continue; }
      const c = f(u, a, 0), p = f(u, a, 1.0); pts.push(p); out.push(p.clone().sub(c).normalize()); }
    parts.push(laid(sweep({
      points: pts, dorsal: (k) => out[k], rows: plates * 5, sides: 12, g: 0.4, radius: () => 0.03,
      section: (u, b, w) => { const k = (u * plates) % 1, e = Math.sin(Math.PI * u) ** 0.35, on = k < 0.72 ? Math.sin((Math.PI * k) / 0.72) ** 0.5 : 0; w[1] = Math.sin(b) * e * (0.018 + 0.05 * on); w[0] = Math.cos(b) * e * (0.01 + 0.03 * on) + 0.012 * on; w[2] = 0.015 * on * Math.cos(b); },
      paint: (u, b, _s, p) => { const k = (u * plates) % 1, on = k < 0.72 ? 1 : 0; p.shell = 1; p.pale = 0.75 * on; const hue = 0.5 + 0.5 * Math.sin(u * 17 + i * 0.8); p.tip = 0.8 * on * hue; p.thin = 0.4; p.glow = 0.35 * on * hue ** 3 * ease(0, 1, Math.cos(b)); const m = 0.018 * on; p.fx = m; p.phase = u * plates * 0.5; },
    }), body));
  }
  if (kind === 2) for (const z of [-1, 1]) {
    const len = 1.8 + 1.2 * P.reach, b = f(0.55, z * Math.PI / 2, 0.6), pts = [b, f(0.4, z * Math.PI / 2, 1.3), b.clone().add(V(-len * 0.45, 0.25 + 0.3 * U(4, z + 1), z * 0.5)), b.clone().add(V(-len, -0.2 + 0.4 * U(5, z + 1), z * 0.35))];
    const main = limb({ points: curve(pts, 40), rows: 60, sides: 8, g: 0.7, r: (u) => 0.026 * (1 - 0.6 * u), paint: (u, _a, _s, p) => { p.pale = 0.5; p.tip = 0.5 * u; p.fy = 0.2 * u * u; p.phase = z - u * 3; } });
    parts.push(main);
    for (let k = 0; k < 22; k++) { const u = 0.22 + 0.76 * (k / 22), fr = main.frame(u), l = 0.28 * (0.5 + U(60 + k, z + 1)) * (1.1 - 0.5 * u); parts.push(sprung(limb({ points: curve([fr.point, fr.point.clone().add(V(-0.3 * l, -0.6 * l, 0.1 * l)), fr.point.clone().add(V(-0.75 * l, -1.1 * l, -0.1 * l))], 8), rows: 12, sides: 5, g: 0.7, r: (q) => 0.011 * (1 - 0.6 * q), paint: (q, _a, _s, p) => { p.pale = 0.6; p.tip = 0.8 * q; p.thin = 0.4; p.fy = 0.2 * u * u + 0.05 * q; p.phase = z - u * 3; } }), main, { rings: 2, blend: 0.1 })); }
  }
  return { mode: 'swim', tissue: { soft: 'jelly', hard: 'nacre', scale: 0.9, print: 0, stain: 0.25, clear: 1.2, rate: 4.2, nacre: 1, relief: 0.5 } };
}

function cucumber({ parts, P, U }: Make): Made {
  // Enypniastes, the swimming sea cucumber: a clear wine-red sack with its long gut looped
  // inside, a webbed veil of tube feet in front, a smaller one behind, feeding tentacles below.
  const L = 1.9 + 0.5 * P.tall, R = 0.52 + 0.16 * P.size;
  const h = (u: number) => R * Math.sin(Math.PI * clamp01(0.1 + 0.82 * u)) ** 0.62 * (1 - 0.25 * ease(0.5, 1, u)), s = spineOf([V(L / 2, 0.18, 0), V(L / 6, 0.06, 0), V(-L / 6, -0.04, 0), V(-L / 2, -0.12, 0)], h, (u) => h(u) * 0.92);
  const gut: Vector3[] = [], loops = 2 + Math.round(2 * P.count);
  for (let k = 0; k <= 60; k++) { const t = k / 60, a = t * TAU * loops; gut.push(s.off(0.14 + 0.7 * t + 0.09 * Math.sin(a), 0.42 * Math.cos(a), 0.42 * Math.sin(a) - 0.05)); }
  parts.push(limb({ points: gut, rows: 200, sides: 14, g: 0.4, selfRoom: true, balls: 60, r: (u) => R * (0.15 + 0.05 * Math.sin(u * 9)), form: (u, a) => 1 + 0.12 * Math.sin(u * 90 + a), paint: (u, _a, _s, p) => { p.deep = 0.55; p.tip = 0.4 * Math.max(0, Math.sin(u * 90)); p.mark = 0.5; } }));
  const body = trunk(s, { rows: 80, sides: 40, form: (u, a) => 1 + 0.03 * Math.cos(5 * a) + 0.015 * Math.sin(u * 40 + a * 3), paint: (u, a, _s, p) => { p.thin = 0.85; p.mark = 0.35 * ease(0.6, 1, u) + 0.4 * bump(u, 0.1); p.tip = 0.25 * ease(0.8, 1, Math.cos(5 * a)); p.fy = 0.02; p.phase = u * 6; } });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const pts: Vector3[] = []; for (let k = 0; k <= 16; k++) pts.push(s.off(0.05 + 0.9 * (k / 16), Math.sin(a) * 0.9, Math.cos(a) * 0.9)); parts.push(laid(limb({ points: pts, rows: 40, sides: 7, g: (u) => 0.05 + 0.9 * u, r: () => 0.02, paint: (_u, _a, _s, p) => { p.pale = 0.7; } }), body)); }
  parts.push(body);
  // Veils: a web stretched between long papillae.
  const veil = (u: number, count: number, len: number, from: number, to: number, lean: number, id: number) => {
    const f = s.at(u), span = to - from;
    const dirAt = (t: number) => { const a = lerp(from, to, t); return f.side.clone().multiplyScalar(Math.sin(a)).addScaledVector(f.up, Math.cos(a)).addScaledVector(f.t, lean).normalize(); };
    const seat: Vector3[] = [], outs: Vector3[] = [];
    for (let k = 0; k <= 48; k++) { const t = k / 48, a = lerp(from, to, t); seat.push(s.off(u, Math.sin(a) * 0.9, Math.cos(a) * 0.9)); outs.push(dirAt(t)); }
    const reach = (t: number) => { const c = 0.5 + 0.5 * Math.cos(t * count * TAU); return len * Math.sin(Math.PI * clamp01(0.08 + 0.84 * t)) ** 0.5 * (0.62 + 0.38 * c ** 3); };
    parts.push(laid(sweep({
      points: seat, dorsal: (k) => outs[k], rows: count * 9, sides: 26, g: u, radius: () => 0.03,
      section: (t, a, w) => { const x = (1 - Math.cos(a)) / 2, c = 0.5 + 0.5 * Math.cos(t * count * TAU), r = reach(t); w[0] = x * r - 0.04; w[1] = (a < Math.PI ? 1 : -1) * Math.sin(Math.min(a, TAU - a)) ** 0.5 * (0.008 + 0.028 * c ** 4 * (1 - 0.6 * x)); w[2] = 0; w[1] += 0.1 * r * x * x * Math.sin(t * count * TAU * 0.5 + id); },
      paint: (t, a, at, p) => { const x = (1 - Math.cos(a)) / 2, c = 0.5 + 0.5 * Math.cos(t * count * TAU), d = dirAt(t), m = len * 0.3 * x * x; p.thin = 0.5 + 0.45 * (1 - c ** 4); p.mark = 0.55 * (1 - x); p.tip = 0.8 * ease(0.85, 1, x) + 0.3 * c ** 4; p.fx = -m * d.y - m * 0.4; p.fy = m * d.x; p.fz = m * 0.2 * d.z; p.phase = Math.abs(t - 0.5) * 3 - x * 1.4; void at; },
    }), body)); void span;
  };
  veil(0.14, 11 + Math.round(5 * P.fringe), 0.75 + 0.5 * P.reach, -1.75, 1.75, -0.35, 0);
  veil(0.86, 9, 0.4 + 0.35 * U(3), 1.7, TAU - 1.7, 0.7, 1);
  // The mouth's ring of tentacles, each with a hand of blunt fingers.
  const n = 14, b0 = s.off(0.04, 0, -0.55);
  for (let j = 0; j < n; j++) {
    const a = (j / n) * TAU, d = s.dir(0.04, Math.sin(a) * 0.8, -0.55 + 0.6 * Math.cos(a), -0.8).normalize(), b = b0.clone().addScaledVector(s.dir(0.04, Math.sin(a), Math.cos(a) * 0.7, 0), 0.13), l = 0.24 + 0.14 * U(70 + j);
    parts.push(sprung(limb({ points: curve([b, b.clone().addScaledVector(d, l * 0.6), b.clone().addScaledVector(d, l).add(V(0, -0.06, 0))], 10), rows: 22, sides: 20, g: 0.03, r: (u) => 0.035 + 0.055 * ease(0.6, 0.95, u), form: (u, q) => 1 + 0.4 * ease(0.62, 0.9, u) * Math.cos(q * 6), paint: (u, q, _s, p) => { p.pale = 0.6 * (1 - u); p.tip = 0.8 * ease(0.6, 1, u); p.hollow = 0.4 * ease(0.6, 0.9, u) * (0.5 - 0.5 * Math.cos(q * 6)); p.thin = 0.3; p.fy = 0.05 * u; p.phase = a * 2; } }), body, { blend: 0.3 }));
  }
  return { mode: 'swim', tissue: { soft: 'jelly', scale: 0.8, print: 0.08, stain: 0.5, clear: 0.72, rate: 1.7, relief: 0.8 } };
}

const MAKE: Record<Form, (m: Make) => Made> = { slug, radiodont, scaleworm, glassworm, comb, isopod, cucumber };

export function swimmer(genome: Genome, pk: number): Plan {
  const U = (i: number, j = 0) => unitAt(pk, 500 + i, j), form = FORMS[Math.floor(U(0) * FORMS.length)];
  const parts: Part[] = [], rings: Ring[] = [];
  const made = MAKE[form]({ parts, rings, P: genome.plan, U: (i, j) => U(10 + i, j) });
  const body = new Body(parts, { origin: V(1.3, 0, 0), dir: V(-1, 0, 0), length: 2.6 });
  return {
    kind: 'swimmer', mode: made.mode, body, zones: BARE, zoneAt: bare, rings, frills: [], budget: 200, room: false, family: `swimmer ${form}`, oddity: form, rig: made.rig,
    tissue: { ...made.tissue, dye: dyed(made.dyes ?? DYES[form], U(1), [U(2), U(3)], 0.2) },
  };
}

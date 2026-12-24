import { Fn, If, dot, float, floor, fract, max, modelViewMatrix, normalView, normalize, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import type { N } from '../tsl';
import { cells } from './cells';
import { shared } from './wardrobe';

/**
 * Micro-relief: the fine surface of living tissue seen through a macro lens. Tubercles and soft
 * wrinkles a couple of percent of the animal across, pores and pits between them, pigment pooled
 * in the hollows, the wet film catching light on the tops.
 *
 * A height field over rest coordinates (it never slides as the animal moves), built from value
 * noise whose gradient is worked out in closed form with the value: the normal is bent from that
 * gradient directly, never from screen derivatives (which come per 2x2 block and read as a grid
 * at macro range). Each octave fades out once its features shrink under about two pixels, so a
 * full-frame animal stays clean and the relief appears as the lens closes in.
 *
 * Low skips relief. Medium gains the pore layer on approach. High can also
 * resolve a finer grain. Cull each band by its local pixel footprint.
 */
export const micro = shared({
  /** What the tier affords: 1 two octaves and pores (high), 0.5 one octave (medium), 0 none (low). */
  detail: uniform(1),
  close: uniform(0),
  /** Global gain shared with the flora shaders. */
  on: uniform(1),
  /** Feature size of the tubercles, world units: set per creature from its size and grain. */
  size: uniform(0.03),
  /** Slope of the relief (0 smooth, 0.5 strongly papillate). */
  depth: uniform(0.35),
  /** Share of the skin taken by pores, 0..1. */
  pores: uniform(0.5),
});

/** Tier to detail: the density each tier draws (1, 0.7, 0.42) tells them apart. */
export function setDetail(density: number) {
  micro.detail.value = density > 0.9 ? 1 : density > 0.55 ? 0.5 : 0;
  cells.on.value = density > 0.55 ? 1 : 0;
}

const genes = shared({ reach: 2, grain: 0.5, speck: 0.5, warp: 0.5, glass: false });
function apply() {
  // Features about 1.1 to 2 percent of the reach, finer for a fine-grained livery; glassy animals
  // are almost smooth.
  micro.size.value = genes.reach * (0.015 - genes.grain * 0.006);
  micro.depth.value = genes.glass ? 0.1 : 0.26 + genes.warp * 0.2;
  micro.pores.value = 0.3 + genes.speck * 0.5;
}

/** Per creature, from its pattern genes (0..1 each). */
export function setMicroPattern(grain: number, speck: number, warp: number, glass: boolean) {
  Object.assign(genes, { grain, speck, warp, glass });
  apply();
}

/** Per creature, from its size (world units). */
export function setMicroReach(reach: number) {
  genes.reach = reach;
  apply();
}

/** Hash of a lattice point without sine (precise on large coordinates), 0..1. */
const hash = (p: N): N => {
  const q = fract((p as N).mul(0.1031)).toVar() as N;
  q.addAssign(dot(q, q.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
};

/** Value noise and its gradient: (value 0..1, d/dx, d/dy, d/dz). Quintic, so the gradient is smooth. */
const noised = Fn(([x]: N[]) => {
  const i = floor(x).toVar() as N, f = fract(x).toVar() as N;
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar() as N;
  const du = f.mul(f).mul(30).mul(f.mul(f.sub(2)).add(1));
  const a = hash(i).toVar() as N, b = hash(i.add(vec3(1, 0, 0))).toVar() as N, c = hash(i.add(vec3(0, 1, 0))).toVar() as N, d = hash(i.add(vec3(1, 1, 0)));
  const e = hash(i.add(vec3(0, 0, 1))).toVar() as N, g = hash(i.add(vec3(1, 0, 1))), h = hash(i.add(vec3(0, 1, 1))), k = hash(i.add(vec3(1, 1, 1)));
  const k1 = b.sub(a).toVar() as N, k2 = c.sub(a).toVar() as N, k3 = e.sub(a).toVar() as N;
  const k4 = a.sub(b).sub(c).add(d).toVar() as N, k5 = a.sub(c).sub(e).add(h).toVar() as N, k6 = a.sub(b).sub(e).add(g).toVar() as N;
  const k7 = b.add(c).sub(a).sub(d).add(e).sub(g).sub(h).add(k).toVar() as N;
  const value = a.add(k1.mul(u.x)).add(k2.mul(u.y)).add(k3.mul(u.z)).add(k4.mul(u.x).mul(u.y)).add(k5.mul(u.y).mul(u.z)).add(k6.mul(u.z).mul(u.x)).add(k7.mul(u.x).mul(u.y).mul(u.z));
  const grad = du.mul(vec3(
    k1.add(k4.mul(u.y)).add(k6.mul(u.z)).add(k7.mul(u.y).mul(u.z)),
    k2.add(k5.mul(u.z)).add(k4.mul(u.x)).add(k7.mul(u.z).mul(u.x)),
    k3.add(k6.mul(u.x)).add(k5.mul(u.y)).add(k7.mul(u.x).mul(u.y)),
  ));
  return vec4(value, grad);
}).setLayout({ name: 'microNoise', type: 'vec4', inputs: [{ name: 'x', type: 'vec3' }] });

// A fixed rotation (orthonormal columns) for the second octave, so the two lattices never line up.
const C0 = vec3(0, 0.8, 0.6), C1 = vec3(-0.8, 0.36, -0.48), C2 = vec3(-0.6, -0.48, 0.64);

/** Share of a feature of size `s` that survives a pixel of size `px`: gone under about two pixels. */
const keep = (px: N, s: N): N => float(1).sub(smoothstep(0.3, 0.6, (px as N).div(s)));

/**
 * Relief at rest point `p` (world units), `px` the size of a pixel there (world units), `pores`
 * how much of the pore octave to keep (organs are smoother than the skin they grow from).
 * Returns (height about -1..1, slope vector in the same space): tubercles up, pores down.
 */
export const relief = Fn(([p, px, pores]: N[]) => {
  const out = vec4(0).toVar() as N;
  const level = micro.detail.mul(micro.on);
  If(level.greaterThan(0.01).and(px.lessThan(micro.size.mul(.6))), () => {
    const s = micro.size;
    const f = float(1).div(s);
    // On a turned lattice, so value-noise peaks never line up with the model's axes (on the
    // axes they read as embossed crosses at macro range).
    const q1 = p.mul(f).add(vec3(5.3, 1.9, 7.7));
    const n1 = noised(C2.mul(q1.x).add(C0.mul(q1.y)).add(C1.mul(q1.z)));
    const g1 = vec3(dot(C2, n1.yzw), dot(C0, n1.yzw), dot(C1, n1.yzw));
    const k1 = keep(px, s);
    // Low, soft tubercles where the octave peaks, on a skin that otherwise only undulates
    // softly: real tissue is smooth between its warts, not crumpled or embossed.
    const t1 = n1.x.sub(0.5).div(0.42).clamp(0, 1);
    const dome = t1.mul(t1).mul(float(3).sub(t1.mul(2)));
    const ddome = t1.mul(float(1).sub(t1)).mul(6).div(0.42);
    const h = dome.mul(0.45).add(n1.x.sub(0.5).mul(0.3)).mul(k1).toVar() as N;
    const g = g1.mul(ddome.mul(0.45).add(0.3)).mul(f).mul(k1).toVar() as N;
    const poreGain = level.greaterThan(.75).select(float(1), micro.close);
    If(poreGain.greaterThan(0).and(px.lessThan(s.mul(.222))), () => {
      // Pores: small pits at the peaks of a finer, turned octave, with their own fine wrinkle.
      const s2 = s.mul(0.37), f2 = float(1).div(s2);
      const q = p.mul(f2).add(vec3(17.1, 3.7, 9.2));
      const n2 = noised(C0.mul(q.x).add(C1.mul(q.y)).add(C2.mul(q.z)));
      const back = vec3(dot(C0, n2.yzw), dot(C1, n2.yzw), dot(C2, n2.yzw)).mul(f2);
      const k2 = keep(px, s2).mul(pores).mul(poreGain);
      // Shallow round dimples, not cuts: only the very peaks of the octave (round there), and
      // their walls kept gentle, so a rim never turns into a dark dash. Their depth shows mostly
      // in colour (pigment pooled in them), as in real skin.
      const lo = float(0.86).sub(micro.pores.mul(0.06)), span = float(0.16);
      const t = n2.x.sub(lo).div(span).clamp(0, 1);
      const pit = t.mul(t).mul(float(3).sub(t.mul(2)));
      const dpit = t.mul(float(1).sub(t)).mul(6).div(span);
      // Pits sink 0.7 (slope a fifth of that), the rest of the octave a soft 0.2 ripple.
      h.subAssign(pit.mul(0.7).sub(n2.x.sub(0.5).mul(0.2)).mul(k2));
      g.subAssign(back.mul(dpit.mul(0.14).sub(0.2)).mul(k2));
    });
    // Fine pigment granules nest in the shallows between larger folds.
    // Use a different basis and offset so the three bands never repeat together.
    const spacing = s.mul(.158);
    If(level.greaterThan(.75).and(micro.close.greaterThan(0)).and(px.lessThan(spacing.mul(.6))), () => {
      const q = p.div(spacing).add(vec3(2.17,19.33,7.89));
      const n = noised(C1.mul(q.x).add(C2.mul(q.y)).add(C0.mul(q.z)));
      const gain = keep(px,spacing).mul(micro.close).mul(pores);
      const t = n.x.sub(.68).div(.29).clamp(0,1);
      const pit = t.mul(t).mul(float(3).sub(t.mul(2)));
      const slope = vec3(dot(C1,n.yzw),dot(C2,n.yzw),dot(C0,n.yzw));
      h.subAssign(pit.mul(.54).sub(n.x.sub(.5).mul(.18)).mul(gain));
      g.subAssign(slope.mul(t.mul(float(1).sub(t)).mul(1.3).sub(.09)).mul(gain).div(spacing));
    });
    // Slope: a height of a third of the feature size for unit relief, times the depth.
    out.assign(vec4(h, g.mul(micro.depth.mul(s).mul(0.33))));
  });
  return out;
});

/** Slope from rest space to view space (rest space turns rigidly with the model). */
export const slopeToView = (slope: N): N => {
  const len = (slope as N).length();
  return normalize(modelViewMatrix.mul(vec4(slope, 0)).xyz.add(vec3(0, 0, 1e-6))).mul(len);
};

/** The geometric normal bent by a view-space slope: only its part along the surface counts. */
export const bend = (slopeView: N, by: N | number = 1): N => {
  const n = normalView;
  const along = (slopeView as N).sub(n.mul(dot(n, slopeView)));
  return normalize(n.sub(along.mul(by)));
};

/** Hollow share (0 on flat skin and tops, up to 1 in pits) and top share from a relief height. */
export const hollow = (h: N): N => smoothstep(0, 0.9, (h as N).negate());
export const crest = (h: N): N => smoothstep(0.15, 0.9, h);

/** Pigment pooled in a hollow reads darker and richer (a gamma-like lift of saturation). */
export const pool = (colour: N, by: N): N => max(colour, 0).pow(vec3(float(1).add((by as N).mul(0.14)))).mul(float(1).sub((by as N).mul(0.12)));

import { Color, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, abs, cos, dot, float, floor, fract, length, max, min, mix, mx_noise_float, sin, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl';
import { TRIM_FORMS, liveryKind, trimKind, type LiveryKind, type PatternGene, type TrimKind } from '../genome/genome';
import type { N } from '../tsl';
import { shared } from './wardrobe';

/**
 * Liveries after real marine animals (docs/LIVERIES.md): rimmed mantles, broken lines,
 * labyrinths, chromatophores, mottle, and the glass a plan of clear drifters wears as its own.
 * Every family is laid in coordinates the body grows in: rest position for noise (the livery
 * never slides), the angle round each part (lines run the length of a tube and down the radii
 * of a bell), and how far a point stands from its part's axis against the part's thickness (a
 * bell's rim, a disc's edge). One shader holds all families behind a uniform branch, so a new
 * creature compiles nothing and pays only for its own family.
 *
 * Pigment is grown, not printed (owner, 2026-12-11): every mark is built from discrete
 * granules or cells, its edge dissolves into them over a width of its own, its width and
 * density breathe along it, and a faint deep layer under the sharp one reads as colour seen
 * through living tissue. Thin tissue at a margin carries less of it.
 */
export const livery = shared({
  /** Family index (LIVERY_ORDER). */
  kind: uniform(0),
  /** (scale of the pattern space, irregularity 0..1, lines round a part, contrast). */
  shape: uniform(new Vector4(1.5, 0.5, 8, 1)),
  /** (rim width in edge units, speckle 0..1, role switch 0 or 1, softness). */
  edge: uniform(new Vector4(0, 0, 0, 0.03)),
  /** Per-creature offset in pattern space. */
  offset: uniform(new Vector3()),
  /** Organs: (treatment index, ring place below the tip, rings along an organ, clear share). */
  trim: uniform(new Vector4()),
  pale: uniform(new Color()),
  deep: uniform(new Color()),
});

const LIVERY_ORDER: LiveryKind[] = ['rimmed', 'lined', 'maze', 'chromatophore', 'mottle', 'glass', 'leopard'];
const TRIM_ORDER: TrimKind[] = ['tipped', 'subapical', 'banded', 'clear'];

/** `?livery=maze` or `?trim=banded` force a family on any seed (review pages). */
function forced<T extends string>(name: string, options: readonly T[]): T | null {
  const value = new URLSearchParams(location.search).get(name);
  return options.some((kind) => kind === value) ? (value as T) : null;
}

/** A plan's own livery, outside the gene's pool (clear drifters wear glass): set per creature. */
let own: LiveryKind | undefined;
export function planLivery(kind?: LiveryKind) {
  own = kind;
}

export function setLivery(pattern: PatternGene, mark: Color, pale: Color) {
  const kind = forced('livery', LIVERY_ORDER) ?? own ?? liveryKind(pattern);
  const trim = forced('trim', TRIM_FORMS.map(([, k]) => k)) ?? trimKind(pattern);
  livery.kind.value = LIVERY_ORDER.indexOf(kind);
  // Lines round a part: a few on a slug or a column, sixteen-ish on a bell, many fine canals on glass.
  const lines = kind === 'glass' ? 24 + Math.floor(pattern.lines * 40) : 4 + Math.floor(pattern.lines * 12);
  const scale = kind === 'chromatophore' ? 2.4 + pattern.grain * 1.6 : 2.6 + pattern.grain * 3;
  livery.shape.value.set(scale, 0.35 + pattern.warp * 0.65, lines, 0.6 + pattern.contrast * 0.4);
  // Rims are the rule on rimmed mantles and glass, an option elsewhere.
  const rim = kind === 'rimmed' ? 0.1 + pattern.rim * 0.14 : kind === 'glass' ? 0.06 : pattern.rim > 0.55 ? 0.05 + (pattern.rim - 0.55) * 0.2 : 0;
  livery.edge.value.set(rim, pattern.speck, pattern.roles < 0.5 ? 0 : 1, 0.01 + pattern.soft * 0.05);
  livery.offset.value.set(pattern.livery * 97.1, pattern.grain * 61.3 + pattern.warp * 13.7, pattern.rim * 37.9 + pattern.roles * 11.3);
  const clear = kind === 'glass' ? 0.6 : 0;
  livery.trim.value.set(TRIM_ORDER.indexOf(trim), 0.12 + pattern.tips * 0.2, 3 + Math.floor(pattern.lines * 5), clear);
  livery.pale.value.copy(pale);
  livery.deep.value.copy(mark).multiplyScalar(0.28);
}

/** Three values in 0..1 from a lattice cell, with no trigonometry (stable on phones). */
const hash3 = (c: N): N => {
  const p: N = vec3(fract((c as N).mul(vec3(0.1031, 0.103, 0.0973)))).toVar();
  p.addAssign(dot(p, p.yzx.add(33.33)));
  return fract(p.xxy.add(p.yxx).mul(p.zyx));
};

/**
 * Discrete pigment cells on a jittered lattice (one cell per unit of `q`), as chromatophores
 * and pigment spots are: each cell has its own size (most small, a few large), is present
 * where its draw is under `live`, and swells with `grow` (0 contracted to a speck, 1 a disc).
 * `rag` (about 1) bends every outline a little, `px` the cell-space size of a pixel. Returns
 * (cover, dense core, cover of the marked one cell in six), each 0..1.
 * The cells are balls in rest space and the skin a slice through them, so what shows is a disc
 * of every size up to the ball's: radii are large against the lattice to give the skin enough
 * of them. Only the eight cells round the point are visited: centres keep a quarter cell from
 * their cell's sides, so no ball (radius at most 0.7) can reach a point from further away.
 */
const cells = (q: N, grow: N, live: N, rag: N, px: N): N => {
  const base = floor((q as N).sub(0.5));
  const cover = float(0).toVar(), core = float(0).toVar(), marked = float(0).toVar();
  for (let i = 0; i < 8; i++) {
    const c = base.add(vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1));
    const h = hash3(c);
    const d = length((q as N).sub(c.add(h.mul(0.5).add(0.25)))).mul(rag);
    const r = h.x.mul(h.x).mul(0.18).add(0.26).mul((grow as N).mul(0.7).add(0.85));
    const s = max(r.mul(0.32), px);
    const on = step(h.y, live);
    const disc = float(1).sub(smoothstep(r.sub(s), r.add(s.mul(0.6)), d)).mul(on);
    cover.assign(max(cover, disc));
    core.assign(max(core, float(1).sub(smoothstep(r.mul(0.15), r.mul(0.7).add(px), d)).mul(on)));
    marked.assign(max(marked, disc.mul(step(0.84, h.z))));
  }
  return vec3(cover, core, marked);
};

/** 1 inside a soft band `x < w`, its edge `s` wide: pigment fading into tissue, not a cut. */
const under = (x: N, w: N, s: N): N => float(1).sub(smoothstep((w as N).sub(s), (w as N).add(s), x));

/**
 * Leopard (deep-sea reference 36, a clear cobalt cephalopod): two populations of round spots
 * over translucent flesh. Many soft opaque white spots of mixed sizes, everywhere, veils too;
 * fewer saturated cobalt spots, larger, on the trunk, never on a white one. The underside pales
 * towards white. Spots are discrete cells (`cells`), so their edges dissolve and no two match.
 * `q` pattern space, `up` rest normal height (pass 0.5 where unknown), `px` pixel size.
 * Returns (mark, deep, pale), 0..1 each.
 */
export const leopardAt = (q: N, up: N, px: N): N => {
  // Where the flesh pales below, the spots turn cobalt; on the blue back they are white.
  const belly = smoothstep(0.5, -0.15, up);
  const white = cells((q as N).mul(1.6).add(vec3(11, 3, 7)), float(0.4), float(0.7).mul(float(1).sub(belly.mul(0.85))), float(1.05), (px as N).mul(1.6));
  const blue = cells((q as N).mul(0.7).add(vec3(5, 19, 2)), float(0.45), float(0.15).add(belly.mul(0.7)), float(1.15), (px as N).mul(0.7));
  const cobalt = blue.x.mul(float(1).sub(white.x));
  return vec3(cobalt, blue.y.mul(0.3).mul(float(1).sub(white.x)), max(white.x.mul(0.95), belly.mul(0.8)).mul(float(1).sub(cobalt)));
};

/**
 * The livery at a point: (mark, deep, accent, pale) shares, 0..1 each.
 * `p` rest position, `around` angle round its part, `ratio` distance from the part's axis over
 * its thickness (1 on a tube, near 3 on a bell's rim), `up` the rest normal's height,
 * `px` the pattern-space size of a pixel (0 where it is not known), for clean edges far away.
 */
export const liveryAt = Fn(([p, around, ratio, up, px]: N[]) => {
  const q = (p as N).mul(livery.shape.x).add(livery.offset).toVar();
  const warp = livery.shape.y, role = livery.edge.z;
  // Slow fields live at the body's scale, not the pattern's: widths breathe, lines bend, fork and
  // end a few times across the animal, never in every spot.
  const b = (p as N).add(livery.offset.mul(0.1));
  const slow = mx_noise_float(b.mul(0.9)).toVar();
  const bend = mx_noise_float(b.mul(1.7).add(vec3(17.3, 5.1, 9.7))).toVar();
  // Pigment granules: every edge dissolves into them instead of ending on a line.
  const grain = mx_noise_float(q.mul(9.5).add(vec3(3.1, 7.7, 1.3))).toVar();
  const soft = livery.edge.w.add(px).toVar();
  // 1 at the rim of a bell, a disc or a frill, 0 on a tube; lines fade where a part closes on its axis.
  const edge = smoothstep(1.9, 2.85, ratio).toVar();
  const tubey = float(1).sub(smoothstep(1.05, 1.4, ratio));
  const apex = smoothstep(0.25, 0.75, ratio);
  // A marginal band whose width breathes along the margin, thins and breaks here and there on
  // irregular animals, and whose inner edge is ragged at the scale of the granules.
  const thin = mix(float(1), smoothstep(-0.62, -0.22, bend), warp);
  const w = livery.edge.x.mul(slow.mul(0.6).add(1)).mul(thin).toVar();
  const e = edge.add(grain.mul(0.045));
  const rimSoft = soft.add(w.mul(0.22));
  const rim = smoothstep(float(1).sub(w).sub(rimSoft), float(1).sub(w).add(rimSoft.mul(0.5)), e).mul(step(0.004, w)).toVar();
  const out = vec4(0, 0, rim, 0).toVar();
  const kind = livery.kind;

  If(kind.lessThan(0.5), () => {
    // Rimmed mantle (Chromodoris): the rim (accent), then an opaque white submarginal band
    // that diffuses inward and spills into a scatter of white flecks, then a field of a few
    // pigment spots of mixed sizes. On a tube the mantle edges run as a pair of flank lines
    // that thin, break and feather the same way.
    const sw = w.mul(2.2);
    const band = smoothstep(float(1).sub(sw).sub(rimSoft.mul(2.2)), float(1).sub(sw).add(rimSoft), e);
    const spill = smoothstep(float(1).sub(sw.mul(2.4)), float(1).sub(sw), e).mul(smoothstep(0.18, 0.42, grain));
    const sub = max(band.mul(grain.mul(0.25).add(0.8)), spill.mul(0.75)).sub(rim).max(0);
    const side = abs(sin((around as N).add(bend.mul(warp).mul(0.8))));
    const lw = slow.mul(0.4).add(1).mul(0.13).mul(thin);
    const ls = soft.add(lw.mul(0.3));
    const sideRim = under(side.add(grain.mul(0.03)), lw, ls).mul(tubey).mul(step(0.004, lw));
    const sideSub = under(side, lw.mul(2.3), ls.mul(1.6)).mul(tubey).mul(grain.mul(0.3).add(0.75)).sub(sideRim).max(0);
    const spots = cells(q.mul(2.2), slow.mul(0.25).add(0.3), livery.edge.y.mul(0.3).add(0.12).mul(float(1).sub(edge.mul(0.8))), grain.mul(0.15).add(1), px.mul(2.2));
    out.assign(vec4(spots.x.mul(0.8), spots.y.mul(0.35), max(rim, sideRim), max(sub, sideSub)));
  }).ElseIf(kind.lessThan(1.5), () => {
    // Broken lines (Hypselodoris, Chrysaora) down the growth axis: phase warped, forking where
    // the slow field rises. Each line has a dense core and a faint halo of diffused pigment,
    // its width breathes, it tapers to a point before it ends, and in stretches it breaks into
    // a row of dashes and dots; an apical ring where a bell closes, broken the same way.
    const ph = (around as N).mul(livery.shape.z).add(bend.mul(warp).mul(2.2)).add(slow.mul(0.5));
    const spread = smoothstep(0.05, 0.35, slow).mul(warp).mul(0.75);
    const x = float(1).sub(max(cos(ph.sub(spread)), cos(ph.add(spread))));
    const cut = mx_noise_float(b.mul(2.6).add(vec3(41, 3, 7))).toVar();
    const taper = mix(float(1), smoothstep(-0.55, -0.28, cut), warp);
    const wid = bend.mul(0.45).add(1).mul(0.15).mul(taper).mul(grain.mul(0.18).add(1));
    const core = under(x, wid, soft.mul(3).add(wid.mul(0.3))).mul(step(0.01, wid));
    const halo = under(x, wid.mul(3.2), wid.mul(1.4)).mul(0.3).mul(taper);
    const dots = mx_noise_float(q.mul(4.2).add(vec3(9, 2, 5)));
    const dashed = smoothstep(0.22, 0.5, cut).mul(warp);
    const line = max(core.mul(mix(float(1), smoothstep(-0.12, 0.12, dots), dashed)), halo).mul(apex).mul(grain.mul(0.15).add(0.88));
    const ring = under(ratio.add(bend.mul(0.08)).add(grain.mul(0.03)), float(0.36), float(0.06)).mul(smoothstep(-0.5, -0.2, cut));
    const beads = core.mul(smoothstep(0.42, 0.6, dots)).mul(apex).mul(0.85);
    out.assign(vec4(max(line.mul(float(1).sub(role)), ring), halo.mul(role).mul(0.5), max(rim, beads.mul(float(1).sub(role))), line.mul(role)));
  }).ElseIf(kind.lessThan(2.5), () => {
    // Labyrinth (Phyllidiella, reticulate polyclads, cowries): the zero set of a warped noise
    // band, with T junctions and dead ends. Walls thicken and thin over the body, their edges
    // ragged with granules and softened by the tissue; ridges carry tubercles with coloured caps.
    // Role 0: a dark net round tinted ridges. Role 1: a pale net on a dark, clouded ground.
    const wq = q.mul(2).add(vec3(bend, slow, bend.negate()).mul(warp).mul(0.9));
    const f = abs(mx_noise_float(wq).add(grain.mul(0.022)));
    const thick = mx_noise_float(q.mul(0.75).add(vec3(5, 11, 2)));
    const wid = smoothstep(-0.45, 0.5, thick).mul(0.085).add(0.04).add(slow.mul(0.015));
    const open = mix(float(1), smoothstep(-0.52, -0.34, thick.add(bend.mul(0.6))), warp.mul(0.8));
    const net = under(f, wid, soft.add(wid.mul(0.35))).mul(open);
    const heart = smoothstep(0.16, 0.4, f);
    const knobs = cells(q.mul(3.4), float(0.3), float(0.75), grain.mul(0.12).add(1), px.mul(3.4)).x.mul(heart);
    const dark = vec4(heart.mul(0.5).add(0.08), net, max(rim, knobs.mul(0.8)), knobs.mul(0.15));
    const pale = vec4(float(1).sub(net).mul(slow.mul(0.2).add(0.75)), float(1).sub(net).mul(smoothstep(0.2, 0.5, f)).mul(0.35), rim, net.mul(0.95));
    out.assign(mix(dark, pale, role));
  }).ElseIf(kind.lessThan(3.5), () => {
    // Chromatophores (cephalopods, pigmented medusae): discrete cells in two size classes and
    // three colours. Fine cells everywhere, most contracted to specks, swelling into discs where
    // a slow field opens them, so blotches are clusters of expanded cells, never a fill; a
    // coarser layer of dark cells under them; one cell in six warm. Denser on the back, sparse
    // towards thin margins.
    const blot = mx_noise_float(b.mul(3.2).add(vec3(7, 1, 3)));
    const grow = smoothstep(-0.2, 0.45, blot).toVar();
    const back = smoothstep(-0.3, 0.9, up);
    const live = float(1).sub(edge.mul(0.7)).mul(back.mul(0.35).add(0.65));
    const rag = grain.mul(0.2).add(1);
    const fine = cells(q.mul(5), grow, live.mul(livery.edge.y.mul(0.15).add(0.8)), rag, px.mul(5));
    const coarse = cells(q.mul(2).add(vec3(31, 17, 5)), grow.mul(0.6), live.mul(0.45), rag, px.mul(2));
    const dark = fine.x.sub(fine.z).max(0);
    out.assign(vec4(max(dark.mul(0.9), back.mul(0.14)), max(coarse.x.mul(0.78), fine.y.mul(grow).mul(0.6)), max(fine.z.mul(fine.y.mul(0.3).add(0.3)), rim), 0));
  }).ElseIf(kind.lessThan(4.5), () => {
    // Mottle (anemone columns, cowries, holothurians): layers. A broad soft cloud deep in the
    // tissue; blotches over it, ragged, with pigment pooled in a rim of varying width; a second
    // set of smaller deep blotches overlapping them; small spots of mixed sizes, dark ones and
    // pale ones on the bumps, thinning inside the blotches.
    const cloud = smoothstep(-0.25, 0.5, mx_noise_float(q.mul(0.55).add(vec3(3, 7, 1)))).mul(0.4);
    const m = mx_noise_float(q.mul(1.5).add(vec3(bend, bend.negate(), slow).mul(warp).mul(0.8))).add(slow.mul(0.4)).add(grain.mul(0.05));
    const s = soft.add(0.035);
    const blot = smoothstep(float(0.06).sub(s), float(0.06).add(s), m);
    const pw = bend.mul(0.07).add(0.13);
    const pool = blot.sub(smoothstep(float(0.06).add(pw).sub(s), float(0.06).add(pw).add(s.mul(1.5)), m)).max(0);
    const spots = cells(q.mul(2.8), slow.mul(0.3).add(0.3), livery.edge.y.mul(0.35).add(0.25), grain.mul(0.15).add(1), px.mul(2.8));
    // A second, smaller set of blotches in the deep colour, half seen where it overlaps the first.
    const over = smoothstep(float(0.18).sub(s), float(0.18).add(s), mx_noise_float(q.mul(2.7).add(vec3(13, 2, 29)).add(grain.mul(0.08)))).mul(0.4);
    const thinIn = blot.mul(-0.55).add(1);
    out.assign(vec4(max(cloud, blot.mul(0.72)), max(max(pool.mul(0.8), over), spots.x.sub(spots.z).max(0).mul(thinIn).mul(0.6)), rim, spots.z.mul(thinIn).mul(0.9)));
  }).ElseIf(kind.lessThan(5.5), () => {
    // Glass (a drifter plan's own): thin radial canals with pale beads strung along them,
    // colour gathered at the rim.
    const ph = (around as N).mul(livery.shape.z).add(bend.mul(warp).mul(0.6));
    const canal = smoothstep(float(0.93).sub(soft), float(0.965).add(soft), cos(ph)).mul(apex);
    const beads = canal.mul(smoothstep(0.12, 0.38, mx_noise_float(q.mul(3.5).add(vec3(2, 9, 4)))));
    const ring = smoothstep(0.9, 0.97, edge).sub(smoothstep(0.985, 1, edge).mul(0.5));
    out.assign(vec4(canal.mul(0.85), 0, max(rim, ring), beads));
  }).Else(() => {
    const s = leopardAt(q.add(grain.mul(0.09)), up, px);
    out.assign(vec4(s.x, s.y, rim, s.z));
  });
  // Thin tissue at a margin carries less pigment (the rim is laid on it on purpose).
  return out.mul(vec4(float(1).sub(edge.mul(0.3)), float(1).sub(edge.mul(0.3)), 1, 1));
});

/** How much pigment lies at a point (0 bare tissue, 1 a dense patch), from livery shares. */
export const pigment = (masks: N): N => max(max((masks as N).x, (masks as N).y), (masks as N).z.mul(0.5)).mul(livery.shape.w);

/**
 * Colour from livery shares, mixed in a gamma-like space so edges keep their weight under the
 * lights. `skin` and `mark` are the flesh's two colours, `accent` the saturated role.
 */
export function wear(masks: N, skin: N, mark: N, accent: N): N {
  const k = livery.shape.w;
  const g = (c: N) => (c as N).pow(vec3(0.45));
  // Glass lifts its ground towards the pale role: tissue with little pigment.
  let c = mix(g(skin), g(livery.pale), livery.trim.w.mul(0.45));
  c = mix(c, g(mark), masks.x.mul(k));
  c = mix(c, g(livery.deep), masks.y.mul(k));
  c = mix(c, g(livery.pale), min(masks.w.mul(k).mul(1.15), 1));
  c = mix(c, g(accent), masks.z.mul(k));
  return c.pow(vec3(2.2));
}

import { Color, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, abs, cos, float, max, min, mix, mx_noise_float, select, sin, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { LIVERY_FORMS, TRIM_FORMS, liveryKind, trimKind, type LiveryKind, type PatternGene, type TrimKind } from '../genome/genome';
import type { N } from '../tsl';

/**
 * Liveries after real marine animals (docs/LIVERIES.md): rimmed mantles, broken lines, ocellate
 * spots and warts, labyrinths, chromatophore speckle, glass with canals, mottle. Every family is
 * laid in coordinates the body grows in: rest position for noise (the livery never slides),
 * the angle round each part (lines run the length of a tube and down the radii of a bell),
 * and how far a point stands from its part's axis against the part's thickness (a bell's rim,
 * a disc's edge). One shader holds all families behind a uniform branch, so a new creature
 * compiles nothing and pays only for its own family: two to four noise lookups.
 */
export const livery = {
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
};

const LIVERY_ORDER: LiveryKind[] = ['rimmed', 'lined', 'ocellate', 'maze', 'chromatophore', 'glass', 'mottle'];
const TRIM_ORDER: TrimKind[] = ['tipped', 'subapical', 'banded', 'clear'];

/** `?livery=maze` or `?trim=banded` force a family on any seed (review pages). */
function forced<T extends string>(name: string, options: readonly [number, T][]): T | null {
  const value = new URLSearchParams(location.search).get(name);
  return options.some(([, kind]) => kind === value) ? (value as T) : null;
}

export function setLivery(pattern: PatternGene, mark: Color, pale: Color) {
  const kind = forced('livery', LIVERY_FORMS) ?? liveryKind(pattern);
  const trim = forced('trim', TRIM_FORMS) ?? trimKind(pattern);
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

/**
 * The livery at a point: (mark, deep, accent, pale) shares, 0..1 each.
 * `p` rest position, `around` angle round its part, `ratio` distance from the part's axis over
 * its thickness (1 on a tube, near 3 on a bell's rim), `up` the rest normal's height,
 * `px` the pattern-space size of a pixel (0 where it is not known), for clean edges far away.
 */
export const liveryAt = Fn(([p, around, ratio, up, px]: N[]) => {
  const q = (p as N).mul(livery.shape.x).add(livery.offset);
  const warp = livery.shape.y, role = livery.edge.z;
  // Slow fields live at the body's scale, not the pattern's: widths breathe, lines bend, fork and
  // end a few times across the animal, never in every spot.
  const b = (p as N).add(livery.offset.mul(0.1));
  const slow = mx_noise_float(b.mul(0.9)).toVar();
  const bend = mx_noise_float(b.mul(1.7).add(vec3(17.3, 5.1, 9.7))).toVar();
  const soft = livery.edge.w.add(px).toVar();
  // 1 at the rim of a bell, a disc or a frill, 0 on a tube; lines fade where a part closes on its axis.
  const edge = smoothstep(1.9, 2.85, ratio).toVar();
  const tubey = float(1).sub(smoothstep(1.05, 1.4, ratio));
  const apex = smoothstep(0.25, 0.75, ratio);
  // A marginal band whose width breathes, interrupted here and there on irregular animals.
  const w = livery.edge.x.mul(slow.mul(0.7).add(1));
  const gate = mix(float(1), smoothstep(-0.5, -0.32, bend), warp);
  const rim = smoothstep(float(1).sub(w).sub(soft), float(1).sub(w).add(soft), edge).mul(select(livery.edge.x.greaterThan(0), float(1), float(0))).mul(gate).toVar();
  const out = vec4(0, 0, rim, 0).toVar();
  const kind = livery.kind;

  If(kind.lessThan(0.5), () => {
    // Rimmed mantle: rim (accent), pale submarginal band inside it, sparse speckle in the field.
    // On a tube, the mantle edges run as a pair of lines down the flanks.
    const sub = smoothstep(float(1).sub(w.mul(2.1)).sub(soft), float(1).sub(w.mul(2.1)).add(soft), edge).sub(rim);
    const side = abs(sin((around as N).add(bend.mul(warp).mul(0.8))));
    const lw = slow.mul(0.4).add(1).mul(0.14);
    const sideRim = float(1).sub(smoothstep(lw.sub(soft), lw.add(soft), side)).mul(tubey).mul(gate);
    const sideSub = float(1).sub(smoothstep(lw.mul(2.2).sub(soft), lw.mul(2.2).add(soft), side)).mul(tubey).sub(sideRim).max(0);
    const t = float(0.66).sub(livery.edge.y.mul(0.2));
    const speck = smoothstep(t.sub(0.03), t.add(0.03), mx_noise_float(q.mul(7)));
    out.assign(vec4(speck.mul(0.8), 0, max(rim, sideRim), max(sub, sideSub)));
  }).ElseIf(kind.lessThan(1.5), () => {
    // Broken lines down the growth axis: phase warped, width breathing, forking where the slow
    // field rises, ending where a third field falls; an apical ring where a bell closes.
    const ph = (around as N).mul(livery.shape.z).add(bend.mul(warp).mul(2.2));
    const spread = smoothstep(0.05, 0.35, slow).mul(warp).mul(0.75);
    const l = max(cos(ph.sub(spread)), cos(ph.add(spread)));
    const wid = bend.mul(0.5).add(1).mul(0.16);
    const cut = mx_noise_float(b.mul(2.6).add(vec3(41, 3, 7)));
    const ends = mix(float(1), smoothstep(-0.38, -0.18, cut), warp);
    const line = smoothstep(float(1).sub(wid).sub(soft.mul(3)), float(1).sub(wid).add(soft.mul(3)), l).mul(ends).mul(apex);
    const ring = float(1).sub(smoothstep(0.3, 0.42, ratio.add(bend.mul(0.08))));
    out.assign(vec4(max(line.mul(float(1).sub(role)), ring), 0, rim, line.mul(role)));
  }).ElseIf(kind.lessThan(2.5), () => {
    // Ocellate spots: level sets of one warped band of noise, smaller towards margins.
    // Role 0: dark ring with a saturated centre and a pale halo (Phyllidia). Role 1: plain warts.
    const f = mx_noise_float(q.mul(2.4).add(bend.mul(warp).mul(0.8)));
    const t = slow.mul(0.1).add(0.28).add(edge.mul(0.12));
    const spot = smoothstep(t.sub(soft), t.add(soft), f);
    const core = smoothstep(t.add(0.13).sub(soft), t.add(0.13).add(soft), f);
    const halo = smoothstep(t.sub(0.09).sub(soft), t.sub(0.09).add(soft), f).sub(spot);
    const ringed = vec4(0, spot.sub(core), max(core, rim), halo.mul(0.6));
    const warts = vec4(spot, 0, rim, halo.mul(0.3));
    out.assign(mix(ringed, warts, role));
  }).ElseIf(kind.lessThan(3.5), () => {
    // Labyrinth: the zero set of a warped noise band, a meander with T junctions and dead ends.
    // Role 0: a dark net round tinted ridges (Phyllidiella). Role 1: a pale net on a dark ground (cowries).
    const f = abs(mx_noise_float(q.mul(2).add(bend.mul(warp).mul(0.9))));
    const wid = slow.mul(0.04).add(0.08);
    const net = float(1).sub(smoothstep(wid.sub(soft), wid.add(soft), f));
    const heart = smoothstep(0.22, 0.42, f);
    const dark = vec4(heart.mul(0.6), net, rim, 0);
    const pale = vec4(float(1).sub(net).mul(0.85), 0, rim, net);
    out.assign(mix(dark, pale, role));
  }).ElseIf(kind.lessThan(4.5), () => {
    // Chromatophores: fine specks everywhere, expanded in blotches, darker on the back, sparse at margins.
    const blot = mx_noise_float(b.mul(3.2).add(vec3(7, 1, 3)));
    const fine = mx_noise_float(q.mul(9));
    const t = float(0.52).sub(smoothstep(-0.1, 0.4, blot).mul(0.24)).sub(livery.edge.y.mul(0.12));
    const dots = smoothstep(t.sub(soft.mul(2)), t.add(soft.mul(2)), fine).mul(float(1).sub(edge.mul(0.7)));
    const back = smoothstep(-0.3, 0.9, up);
    const warm = smoothstep(0.62, 0.66, fine).mul(smoothstep(0.3, 0.45, bend));
    out.assign(vec4(max(dots.mul(back.mul(0.45).add(0.55)), back.mul(0.22)), dots.mul(smoothstep(-0.05, 0.4, blot)), max(warm, rim), 0));
  }).ElseIf(kind.lessThan(5.5), () => {
    // Glass: thin radial canals with pale beads strung along them, colour gathered at the rim.
    const ph = (around as N).mul(livery.shape.z).add(bend.mul(warp).mul(0.6));
    const canal = smoothstep(float(0.93).sub(soft), float(0.965).add(soft), cos(ph)).mul(apex);
    const beads = canal.mul(smoothstep(0.12, 0.38, mx_noise_float(q.mul(3.5).add(vec3(2, 9, 4)))));
    const ring = smoothstep(0.9, 0.97, edge).sub(smoothstep(0.985, 1, edge).mul(0.5));
    out.assign(vec4(canal.mul(0.85), 0, max(rim, ring), beads));
  }).Else(() => {
    // Mottle: blotches with darker rims where pigment pools, pale specks on the bumps.
    const b = mx_noise_float(q.mul(1.5).add(bend.mul(warp).mul(0.8))).add(slow.mul(0.4));
    const blot = smoothstep(float(0.08).sub(soft), float(0.08).add(soft), b);
    const pool = blot.sub(smoothstep(float(0.22).sub(soft), float(0.22).add(soft), b));
    const t = float(0.62).sub(livery.edge.y.mul(0.15));
    const specks = smoothstep(t, t.add(0.04), mx_noise_float(q.mul(7))).mul(blot.mul(-0.5).add(1));
    out.assign(vec4(blot.mul(0.75), pool, rim, specks));
  });
  return out;
});

/**
 * Colour from livery shares, mixed in a gamma-like space so edges keep their weight under the
 * lights. `skin` and `mark` are the flesh's two colours, `accent` the saturated role.
 */
export function wear(masks: N, skin: N, mark: N, accent: N): N {
  const k = livery.shape.w;
  const g = (c: N) => (c as N).pow(vec3(0.45));
  // Glass families lift their ground towards the pale role: tissue with little pigment.
  let c = mix(g(skin), g(livery.pale), livery.trim.w.mul(0.45));
  c = mix(c, g(mark), masks.x.mul(k));
  c = mix(c, g(livery.deep), masks.y.mul(k));
  c = mix(c, g(livery.pale), min(masks.w.mul(k).mul(1.15), 1));
  c = mix(c, g(accent), masks.z.mul(k));
  return c.pow(vec3(2.2));
}

import { Fn, If, cameraPosition, dot, float, floor, fract, length, max, mix, modelWorldMatrixInverse, normalize, positionLocal, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl';
import type { N } from '../tsl';
import { shared } from './wardrobe';

/**
 * Colour cells of the skin, in two layers under the clear outer one, as in squid and slugs:
 * chromatophores (small sacs of pigment, wide open here and points there) and, deeper,
 * iridophores (stacks of plates that each mirror one colour at one angle, so they light up and go
 * out one by one as the view moves). The layers lie at different depths: each is read where the
 * line of sight reaches it, so they slide over each other when the camera goes round.
 *
 * Seen only from near: under a few pixels a cell they fade out, and the lookup is skipped.
 */
export const cells = shared({
  /** Side of a cell, world units: set per creature from its size. */
  size: uniform(0.02),
  /** Strength of both layers: 0 where the tier cannot pay for them. */
  on: uniform(1),
});

const hash3 = (p: N): N => {
  const q = fract((p as N).mul(vec3(0.1031, 0.103, 0.0973))) as N;
  const r = q.add(dot(q, q.yxz.add(33.33))) as N;
  return fract(r.xxy.add(r.yxx).mul(r.zyx));
};

/** Direction from the surface to the eye in the model's frame. */
export const sightLine = (): N => normalize((modelWorldMatrixInverse as N).mul(vec4(cameraPosition, 1)).xyz.sub(positionLocal));

/**
 * (cover of pigment, glint red, green, blue) at rest point `p`; `px` a pixel there, `open` 0..1 how
 * far the sacs are drawn out. They crowd in some fields and leave others bare, most are small and a
 * few large, and each is pulled to a side of its own: one round dot in every cell reads as print.
 */
export const colourCells = (p: N, px: N, open: N): N => Fn(() => {
  const out = vec4(0).toVar() as N, size = cells.size as N;
  const near = float(1).sub(smoothstep(0.12, 0.34, px.div(size))).mul(cells.on).toVar() as N;
  If(near.greaterThan(0.004), () => {
    const sight = sightLine();
    const q = p.sub(sight.mul(size.mul(0.35))).div(size), i = floor(q), f = fract(q);
    const h = hash3(i) as N, own = fract(h.x.add(h.y.mul(7.3)).add(h.z.mul(3.1))) as N;
    const other = fract(own.mul(57.31).add(h.y)) as N, crowd = open.mul(open).mul(0.85).add(0.05);
    const r = open.mul(own.mul(own).mul(own).mul(0.34).add(0.1)).add(0.045), soft = max(px.div(size), 0.06);
    const d = length(f.sub(h.mul(0.5).add(0.25)).mul(h.zxy.mul(0.8).add(0.6)));
    out.x.assign(float(1).sub(smoothstep(r.sub(soft), r.add(soft), d)).mul(step(other, crowd)).mul(near));
    // Plates: larger cells further down, each with a lean of its own.
    const q2 = p.sub(sight.mul(size.mul(1.6))).div(size.mul(1.7)), i2 = floor(q2), f2 = fract(q2);
    const g = hash3(i2.add(19.7)) as N, lean = normalize(g.sub(0.5));
    const flash = smoothstep(0.8, 0.98, dot(lean, sight).abs()).mul(float(1).sub(smoothstep(0.2, 0.46, length(f2.sub(0.5)))));
    const hue = mix(vec3(0.1, 0.55, 0.5), vec3(0.75, 0.5, 0.18), step(0.62, g.y)) as N;
    out.yzw.assign(hue.mul(flash).mul(near));
  });
  return out;
})();

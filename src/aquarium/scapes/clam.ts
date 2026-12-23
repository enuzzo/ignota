import { Color, Vector3 } from 'three/webgpu';
import { PI, abs, cos, max, noise, sin, step } from '../nature/field';
import type { Kit } from './kit';

/** Folds of the rim: five waves that both valves share, so that they would close. */
const fold = (s: number) => cos(s * PI * 9);
/** The rim of one valve, -1 to 1 along the hinge line; `side` is -1 or 1. Lengths in shell lengths. */
const rim = (s: number, side: number, out: Vector3) => {
  const a = PI * s, belly = max(0, sin(a)) ** 0.62, f = fold(s) * belly;
  return out.set(-0.5 * cos(a), 0.4 + 0.055 * f + 0.06 * belly, side * (0.13 * belly + 0.045 * f + 0.004));
};

/**
 * A giant clam as it lives: hinge down in the sand, valves open to the sun, the mantle spread over both rims.
 * `turn` is round the vertical and `lean` towards the glass, in radians. The two colours are those of the mantle, middle and margin.
 */
export function clam(kit: Kit, x: number, z: number, size: number, turn: number, middle: string, margin: string, key = 6100, lean = 0.62) {
  const y = kit.bed(x, z) + (0.1 * sin(lean) - 0.09) * size, c = cos(turn), d = sin(turn), e = cos(lean), f = sin(lean), p = new Vector3();
  const put = (v: Vector3) => { const up = v.y * e - v.z * f, out = v.z * e + v.y * f; return v.set(x + size * (v.x * c - out * d), y + size * up, z + size * (v.x * d + out * c)); };
  kit.rock({ dark: [0.34, 0.31, 0.26], pale: [0.82, 0.78, 0.7], relief: 'scallop', scale: 0.5, bump: 1.6, sea: true, film: [[0.3, 0.2, 0.26], 0.3] }, (r) => {
    for (const side of [-1, 1]) r.sheet(110, 26, (s, t, out) => {
      rim(s, side, out);
      // From the hinge the shell swells outwards, then climbs. Its ribs grow with it, and the scutes with them.
      const q = max(0, t) ** 0.85, bulge = sin(PI * (0.08 + 0.75 * t)) * 0.17 * max(0, sin(PI * s)) ** 0.8;
      out.set(out.x * (0.42 + 0.58 * q), out.y * q, out.z * (0.25 + 0.75 * t) + side * (bulge + 0.02 * step(0.6, 1, abs(sin(t * 19))) * t));
      put(out);
    }, 0.012, side > 0);
  }, false, key);
  const dark = new Color(middle), pale = new Color(margin), gold = new Color('#d8c46a'), ink = new Color('#0a1626'), tint = new Color();
  kit.coral(({ branches }) => {
    for (const side of [-1, 1]) branches.rings(26, 200, (row, _a, u) => {
      const t = row / 26, wave = fold(u);
      rim(u, side, p);
      // From the slit in the middle over the rim, and a little down the outside, in ruffles.
      const wide = p.z * side, reach = t * 1.42, ruffle = 0.02 * sin(u * PI * 34 + side) * t * t;
      p.z = side * (wide * reach + 0.004 + ruffle);
      p.x *= 0.96 + 0.05 * t;
      p.y += -0.035 * (1 - t) - 0.055 * step(0.68, 1, t) ** 2 + 0.018 * sin(PI * t) + 0.012 * wave * t + ruffle * 0.6;
      const spot = noise(u * 21 + side * 9 + 1.5 * t, t * 4.5 + 1.2 * sin(u * 40)), vein = abs(noise(u * 37 + t * 3, t * 5 + side * 4));
      tint.copy(dark).lerp(pale, step(0.35, 0.95, t + 0.25 * noise(u * 20, t * 4)));
      if (spot > 0.28) tint.lerp(gold, 0.75 * step(0.28, 0.5, spot));
      tint.lerp(ink, 0.7 * step(0.16, 0.02, vein) * (1 - t) + 0.6 * step(0.06, 0, t));
      branches.vertex(put(p), tint, 0.7 + 0.5 * t, u, t, 0.012 * t);
    });
    // Two mouths of the mantle: one takes the water in, the other gives it back.
    for (const [at, r, h] of [[-0.17, 0.045, 0.035], [0.12, 0.03, 0.075]]) branches.rings(6, 18, (row, a, u) => {
      const t = row / 6, q = r * (1.3 - 0.5 * t + 0.25 * max(0, t - 0.8));
      p.set(at + q * cos(a) * 1.5, 0.43 + h * t, q * sin(a) * 0.8);
      tint.copy(dark).lerp(pale, t * 0.8);
      branches.vertex(put(p), tint, 0.55 + 0.6 * t, u, t, 0.006 * t);
    });
  });
}

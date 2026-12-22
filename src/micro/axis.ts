import { clamp, cos, floor, lerp, max, min, sin, sqrt, type Point } from './life';

/** A body drawn round a bent axis: u runs from the tail (-1) to the mouth (+1), v across. */
export class Axis {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly a: Float32Array;
  readonly w: Float32Array;
  constructor(readonly n = 32) { this.x = new Float32Array(n + 1); this.y = new Float32Array(n + 1); this.a = new Float32Array(n + 1); this.w = new Float32Array(n + 1); }
  /** Grows the axis from a point: heading and half width against u, and how much each part is stretched. */
  set(x: number, y: number, length: number, heading: (u: number) => number, width: (u: number) => number, stretch?: (u: number) => number) {
    for (let j = 0; j <= this.n; j++) {
      const u = 2 * j / this.n - 1, a = heading(u), d = j ? length / this.n * (stretch ? stretch(u) : 1) : 0;
      x += cos(a) * d; y += sin(a) * d;
      this.x[j] = x; this.y[j] = y; this.a[j] = a; this.w[j] = width(u);
    }
    return this;
  }
  /** Side q in half widths, from -1 to 1. Returns the half width there. */
  at(u: number, q: number, out: Point & { a?: number }) {
    const f = clamp((u + 1) / 2) * this.n, j = min(this.n - 1, floor(f)), k = f - j;
    const a = lerp(this.a[j], this.a[j + 1], k), w = lerp(this.w[j], this.w[j + 1], k);
    out.x = lerp(this.x[j], this.x[j + 1], k) - sin(a) * q * w; out.y = lerp(this.y[j], this.y[j + 1], k) + cos(a) * q * w; out.a = a;
    return w;
  }
  /** The unit disc to the slide, for a skin. Returns the half thickness. */
  readonly skin = (u: number, v: number, out: Point) => { const end = sqrt(max(.0009, 1 - u * u)); return this.at(u, v / end, out) / end * .9; };
}

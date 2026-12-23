import { PI, cos, noise, sin } from '../nature/field';
import type { Brush } from './horizon';

/** Shapes for the world behind the pane (`horizon.ts`), in decimetres, y up. */
const grey = (v: number) => `rgb(${Math.round(255 * v)},${Math.round(255 * v)},${Math.round(255 * v)})`;
export const ink = (c: Brush, v: number) => void (c.fillStyle = c.strokeStyle = grey(v));

/** Ground or ceiling: everything below `height`, or above it with `up`. */
export function ridge(c: Brush, height: (x: number) => number, up = false) {
  c.beginPath();
  c.moveTo(-12, up ? 4 : -3.2);
  for (let x = -12; x <= 12; x += 0.05) c.lineTo(x, height(x));
  c.lineTo(12, up ? 4 : -3.2);
  c.fill();
}

/** A limb that tapers and may fork: trunks, roots, veins. */
export function limb(c: Brush, x: number, y: number, angle: number, length: number, width: number, forks: number, random: (i: number, k?: number) => number, key = 0, spread = 0.5) {
  const steps = 14;
  let px = x, py = y, a = angle;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    a += 0.16 * noise(key * 7.3 + t * 3, 4.1);
    const nx = px + (cos(a) * length) / steps, ny = py + (sin(a) * length) / steps;
    c.lineWidth = Math.max(0.012, width * (1 - 0.6 * t));
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(nx, ny);
    c.stroke();
    px = nx;
    py = ny;
  }
  if (forks > 0) for (let k = 0; k < 2 + (random(key, 1) > 0.6 ? 1 : 0); k++) limb(c, px, py, a + spread * (k - 0.5) * (0.8 + 0.7 * random(key, k + 2)) * 2, length * (0.6 + 0.25 * random(key, k + 5)), width * 0.42, forks - 1, random, key * 3 + k + 1, spread);
}

/** An equiangular spiral, ribbed: a shell on its edge. */
export function whorl(c: Brush, x: number, y: number, radius: number, turn: number, solid = 1, ribs = 0.55, flip = 1) {
  const b = 0.1435, end = 19.4, k = radius / Math.exp(b * end), at = (a: number, s = 1): [number, number] => { const q = k * s * Math.exp(b * a); return [x + flip * q * cos(a + turn), y + q * sin(a + turn)]; };
  ink(c, solid);
  c.beginPath();
  for (let a = end - 2 * PI; a <= end; a += 0.05) c.lineTo(...at(a, 1 + 0.02 * sin(a * 21)));
  c.fill();
  ink(c, solid * ribs);
  for (let a = 4; a < end; a += 0.26) { const r = k * Math.exp(b * a); c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(...at(a, 0.56)); c.lineTo(...at(a + 0.12, 0.98)); c.stroke(); }
}

export function disc(c: Brush, x: number, y: number, rx: number, ry = rx, turn = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, 2 * PI);
  c.fill();
}
/** Many small lights, few of them large. */
export function sparks(c: Brush, n: number, random: (i: number, k?: number) => number, place: (i: number) => [number, number] | undefined, size = 0.03) {
  for (let i = 0; i < n; i++) {
    const at = place(i);
    if (!at) continue;
    ink(c, 0.35 + 0.65 * random(i, 8));
    disc(c, at[0], at[1], size * (0.5 + 1.6 * random(i, 9) ** 4));
  }
}

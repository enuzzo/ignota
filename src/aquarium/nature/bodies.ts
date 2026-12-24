import type { Vector3 } from 'three/webgpu';
import { abs, max, min, sin, sqrt } from './field';

// A fish is long, narrow and more or less tall. Between two of them only the shape counts: they may swim
// flank to flank a hand apart, but a snout never enters a side. Each body is a line from the snout to the
// root of the tail with an upright ellipse round it, thinner towards the ends.

/** Half width, half height and how high the middle lies, in body lengths. */
export interface Build { wide: number; deep: number; keel: number }
export interface Body { position: Vector3; velocity: Vector3; length: number; hx: number; hz: number; pitch: number; build: Build }

export function buildOf(form: { upper: readonly number[]; lower: readonly number[]; girth: readonly number[] }): Build {
  const up = max(...form.upper) / 1000, low = min(...form.lower) / 1000;
  return { wide: 0.94 * max(...form.girth) / 1000, deep: (up - low) / 2, keel: (up + low) / 2 };
}

/** What `contact` found: the way apart for the first body, scaled so that `push` times it closes the gap. */
export const apart = { x: 0, y: 0, z: 0, push: 0 };
// The line runs from 0.45 ahead of the centre to 0.33 behind it.
const middle = 0.06, half = 0.39;
const clamp = (x: number, k: number) => min(k, max(-k, x));

/** How far two bodies are inside one another, `lead` seconds from now and with `margin` lengths of water between them. */
export function contact(a: Body, b: Body, lead: number, margin: number) {
  const A = a.length, B = b.length, wa = a.build.wide * A, wb = b.build.wide * B;
  // Squeeze the height until both ellipses are circles.
  const k = (wa + wb) / (a.build.deep * A + b.build.deep * B);
  const ay = sin(a.pitch) * k, by = sin(b.pitch) * k;
  const p = a.position, q = b.position, v = a.velocity, w = b.velocity;
  const rx = p.x - q.x + lead * (v.x - w.x) + middle * (A * a.hx - B * b.hx);
  const ry = (p.y - q.y + lead * (v.y - w.y) + a.build.keel * A - b.build.keel * B) * k + middle * (A * ay - B * by);
  const rz = p.z - q.z + lead * (v.z - w.z) + middle * (A * a.hz - B * b.hz);
  const reach = half * (A + B) + wa + wb + 0.1;
  if (rx * rx + ry * ry + rz * rz > reach * reach) return 0;
  // The two points of the lines that are nearest to one another.
  const aa = 1 + ay * ay, bb = 1 + by * by, ab = a.hx * b.hx + a.hz * b.hz + ay * by;
  const ar = a.hx * rx + a.hz * rz + ay * ry, br = b.hx * rx + b.hz * rz + by * ry;
  const ha = half * A, hb = half * B, det = aa * bb - ab * ab;
  let s = det > 0.002 ? clamp((ab * br - bb * ar) / det, ha) : 0;
  const t = clamp((ab * s + br) / bb, hb);
  s = clamp((ab * t - ar) / aa, ha);
  let x = rx + s * a.hx - t * b.hx, y = ry + s * ay - t * by, z = rz + s * a.hz - t * b.hz;
  let d = sqrt(x * x + y * y + z * z);
  const room = wa * (1 - 0.5 * (s / ha) ** 2) + wb * (1 - 0.5 * (t / hb) ** 2) + margin * (A + B);
  if (d >= room) return 0;
  if (d < 0.004) {
    // One right inside the other: out sideways, each to the side its middle is on.
    const side = rx * b.hz - rz * b.hx >= 0 ? 1 : -1;
    x = side * b.hz; y = 0; z = -side * b.hx; d = 1;
    apart.push = room;
  } else apart.push = room - d;
  x /= d; y = (y / d) * k; z /= d;
  const n = x * x + y * y + z * z;
  // A tall flat body slides off sideways rather than climb over.
  apart.x = x / n; apart.y = clamp(y / n, 1.6); apart.z = z / n;
  return apart.push;
}

/** How much of the way the first of two gives: the small one makes room, and nobody shoves a fish that sits. */
export const yields = (a: { length: number }, b: { length: number }, sits: boolean, other: boolean) => {
  const share = b.length ** 2 / (a.length ** 2 + b.length ** 2);
  return sits === other ? share : sits ? 0.25 * share : 1 - 0.25 * abs(1 - share);
};

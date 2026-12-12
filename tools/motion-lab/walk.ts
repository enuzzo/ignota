import { unitAt } from '../../src/genome/hash';

// A seekable 20 second shot. Coordinates and footprints stay in world space.
// The path, bouts and stepping zones are designed for this one pebble.
// Swing clearance samples its height directly. This model does not sense
// collisions, handle arbitrary terrain or simulate leg forces. The companion
// check rejects a track outside the rig's joint limits before it is shown.
const seed = 2102206390;
export type Vec = { x: number; y: number; z: number };
export const pebble = { x: 0, z: .78, rx: .96, rz: 1.4, height: .42 };
export const femur = .51, tibia = .78;

export function ground(x: number, z: number): number {
  const r2 = ((x - pebble.x) / pebble.rx) ** 2 + ((z - pebble.z) / pebble.rz) ** 2;
  return pebble.height * Math.max(0, 1 - r2) ** 2;
}

// +X forward, +Z right. Facing a positive yaw turns the nose towards +Z.
function path(x: number) {
  const z = .78 - .108 * Math.cos(1.48 * x) + .018 * Math.sin(.81 * x);
  const yaw = Math.atan(.108 * 1.48 * Math.sin(1.48 * x) + .018 * .81 * Math.cos(.81 * x));
  return { x, z, yaw };
}

// Half strides. Shorter stances and slightly longer strides on the flat.
// The last two steps of a bout land under the resting pose before a pause.
const bouts = [
  { start: .40, end: 3.62, from: -3.32, to: -1.7, count: 8 },
  { start: 4.42, end: 9.34, from: -1.7, to: 0, count: 10 },
  { start: 10.64, end: 15.55, from: 0, to: 1.7, count: 10 },
  { start: 16.54, end: 19.64, from: 1.7, to: 3.32, count: 8 },
];

const steps = bouts.flatMap(({ start, end, from, to, count }, bout) => {
  const stride = (to - from) / count;
  const ticks = [0];
  for (let i = 0; i < count; i++) {
    const jitter = .06 * (unitAt(seed, i, 101 + bout) - .5);
    const length = 1 + .08 * Math.sin(i * 1.1 + bout * 2.8) + jitter +
      (i === 0 || i === count - 1 ? .14 : 0);
    ticks.push(ticks[i] + length);
  }
  const at = ticks.map(tick => start + (end - start) * tick / ticks[count]);
  const speed = (i: number) => i === 0 || i === count ? 0 : 2 * stride / (at[i + 1] - at[i - 1]);
  return ticks.slice(0, -1).map((_, i) => ({
    start: at[i], end: at[i + 1], x: from + i * stride, stride,
    v0: speed(i), v1: speed(i + 1),
    landing: i >= count - 2 ? to : from + (i + 1.38) * stride,
  }));
});

// LF, LM, LH, RF, RM, RH. The two tripods have even and odd indices.
function placement(i: number, x: number) {
  const { z, yaw } = path(x);
  const fore = (1 - i % 3) * .85, lateral = (i < 3 ? -1 : 1) * (fore ? .74 : .86);
  const X = x + fore * Math.cos(yaw) - lateral * Math.sin(yaw);
  const Z = z + fore * Math.sin(yaw) + lateral * Math.cos(yaw);
  return { x: X, y: ground(X, Z), z: Z };
}

// Touchdown is decided once, not recomputed from a moving hip. In each
// tripod the hind foot leads slightly and the other tripod waits for all three.
const tracks = Array.from({ length: 6 }, (_, leg) => {
  let last = placement(leg, bouts[0].from);
  return steps.filter((_, i) => i % 2 === leg % 2).map(step => {
    const from = last, to = placement(leg, step.landing);
    const rise = to.y - from.y;
    const duration = .246 + .16 * Math.abs(rise);
    const mid = (step.start + step.end) / 2 + .017 * (1 - leg % 3);
    last = to;
    return { from, to, start: mid - duration / 2, duration, lift: .148 + .25 * Math.abs(rise) };
  });
});

function contact(t: number, leg: number) {
  const track = tracks[leg];
  let anchor = track[0].from;
  for (const swing of track) {
    if (t <= swing.start) break;
    if (t >= swing.start + swing.duration) {
      anchor = swing.to;
      continue;
    }
    const u = (t - swing.start) / swing.duration;
    const v = Math.max(0, Math.min(1, (u - .08) / .81));
    const ease = v * v * (3 - 2 * v);
    const x = anchor.x + ease * (swing.to.x - anchor.x);
    const z = anchor.z + ease * (swing.to.z - anchor.z);
    const y = ground(x, z) + swing.lift * Math.sin(Math.PI * u) ** 2 * (1.2 - .4 * u);
    return { foot: { x, y, z }, anchor: { ...anchor }, stance: false };
  }
  return { foot: { ...anchor }, anchor: { ...anchor }, stance: true };
}

// The knee lies on the intersection circle of the two bone spheres.
// Its pole points up and out, and fans the fore and hind legs apart.
function kneeAt(hip: Vec, foot: Vec, px: number, pz: number) {
  const dx = foot.x - hip.x, dy = foot.y - hip.y, dz = foot.z - hip.z;
  const d2 = dx * dx + dy * dy + dz * dz;
  const along = (d2 + femur ** 2 - tibia ** 2) / (2 * d2);
  const dot = (px * dx + dy + pz * dz) / d2;
  const nx = px - dot * dx, ny = 1 - dot * dy, nz = pz - dot * dz;
  const radial = Math.sqrt(Math.max(0, femur ** 2 - along ** 2 * d2)) / Math.hypot(nx, ny, nz);
  return {
    x: hip.x + along * dx + radial * nx,
    y: hip.y + along * dy + radial * ny,
    z: hip.z + along * dz + radial * nz,
  };
}

export function walk(t: number) {
  const index = steps.findIndex(step => step.end >= t);
  const step = steps[index < 0 ? steps.length - 1 : index];
  const dt = step.end - step.start;
  const u = Math.min(1, Math.max(0, (t - step.start) / dt));
  // Hermite interpolation keeps speed continuous through stance changes.
  const x = step.x + step.stride * u * u * (3 - 2 * u) +
    dt * u * (1 - u) * ((1 - u) * step.v0 - u * step.v1);
  const { z, yaw } = path(x);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const front = ground(x + .43 * c, z + .43 * s), rear = ground(x - .43 * c, z - .43 * s);
  const pitch = .76 * Math.atan2(front - rear, .86);
  const weight = Math.sin(Math.PI * u) ** 2;
  const body = {
    x, y: .54 + .78 * ground(x, z) + .11 * (front + rear) - .009 * weight,
    z: z + .012 * weight * (index % 2 === 0 ? 1 : -1),
  };
  const legs = tracks.map((_, i) => {
    const fore = 1 - i % 3, side = i < 3 ? -1 : 1;
    const h = .43 * fore * Math.cos(pitch) + .05 * Math.sin(pitch);
    const hip = {
      x: x + h * c - .19 * side * s,
      y: body.y + .43 * fore * Math.sin(pitch) - .05 * Math.cos(pitch),
      z: body.z + h * s + .19 * side * c,
    };
    const state = contact(t, i);
    const knee = kneeAt(hip, state.foot, .5 * fore * c - .16 * side * s, .5 * fore * s + .16 * side * c);
    return { hip, knee, ...state };
  });
  return { body, yaw, pitch, legs };
}

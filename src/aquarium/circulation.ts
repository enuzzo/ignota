import { type Vector3 } from 'three/webgpu';

// Decimetres, seconds. A face belongs to the cell on its negative side.
// The one-cell frame has zero permeability. Hardscape inserted in the
// domain acts just like an internal wall.
export const nx = 48,
  ny = 22,
  nz = 20;
const w = nx + 2,
  d = nz + 2,
  plane = w * d,
  size = plane * (ny + 2);
const { min, max, round, sin, cos, exp, abs } = Math;
const speed = 0.52;
const squash = (n: number) => min(0.495, max(-0.495, (n / speed) * 0.49));
export interface Obstacle {
  bed(x: number, z: number): number;
  gap(x: number, y: number, z: number, r: number): number;
}
export interface Wake {
  group: { position: Vector3; visible: boolean; scale: Vector3 };
  velocity?: Vector3;
}
const row = nx * nz;
const area = row * ny;

function solve(open: Uint8Array, source: (x: number, y: number, z: number, out: number[]) => void) {
  const faces = [new Float32Array(size), new Float32Array(size), new Float32Array(size)];
  const cell = [0, 0, 0];
  const steps = [1, plane, w];
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const a = i + 1 + w * (k + 1) + (j + 1) * plane;
        if (!open[a]) continue;
        source((i + 0.5) / 4 - 6, (j + 0.5) / 4 - 2.75, (k + 0.5) / 4 - 2.5, cell);
        for (let f = 0; f < 3; f++) {
          const u = steps[f];
          if (open[a - u]) faces[f][a - u] += cell[f] * 0.5;
          if (open[a + u]) faces[f][a] += cell[f] * 0.5;
        }
      }
  const [x, y, z] = faces;
  const div = new Float32Array(size),
    pressure = new Float32Array(size);
  const inv = new Float32Array(size);
  const active = new Uint32Array(area);
  let n = 0;
  for (let j = plane; j < size - plane; j++) {
    if (!open[j]) continue;
    const count = open[j - 1] + open[j + 1] + open[j - w] + open[j + w] + open[j - plane] + open[j + plane];
    if (!count) continue;
    inv[j] = 1 / count;
    div[j] = x[j] - x[j - 1] + y[j] - y[j - plane] + z[j] - z[j - w];
    active[n++] = j;
  }
  // Neumann pressure projection. The factors of h cancel between the
  // divergence and gradient for this cubic grid. Solve once per mode,
  // then combine the projected modes without repeating the Poisson solve.
  for (let pass = 0; pass < 104; pass++) {
    for (let k = 0; k < n; k++) {
      const j = active[k];
      const around =
        pressure[j - 1] + pressure[j + 1] + pressure[j - w] + pressure[j + w] + pressure[j - plane] + pressure[j + plane];
      pressure[j] += 1.763 * ((around - div[j]) * inv[j] - pressure[j]);
    }
  }
  for (let k = 0; k < n; k++) {
    const j = active[k];
    if (open[j + 1]) x[j] += pressure[j] - pressure[j + 1];
    if (open[j + plane]) y[j] += pressure[j] - pressure[j + plane];
    if (open[j + w]) z[j] += pressure[j] - pressure[j + w];
  }
  let residual = 0,
    divergence = 0;
  const field = new Float32Array(area * 3);
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const a = i + 1 + w * (k + 1) + (j + 1) * plane,
          b = (i + nx * k + row * j) * 3;
        if (!open[a]) continue;
        field[b] = 0.5 * (x[a] + x[a - 1]);
        field[b + 1] = 0.5 * (y[a] + y[a - plane]);
        field[b + 2] = 0.5 * (z[a] + z[a - w]);
        const e = x[a] - x[a - 1] + y[a] - y[a - plane] + z[a] - z[a - w];
        residual += e * e;
        divergence += div[a] * div[a];
      }
  return { field, residual: Math.sqrt(residual / max(1e-10, divergence)) };
}

export function circulation(
  obstacle: Obstacle,
  marine: boolean,
  jet: readonly [number, number],
  skimmer: readonly [number, number]
) {
  const open = new Uint8Array(size);
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const x = (i + 0.5) / 4 - 6,
          y = (j + 0.5) / 4 - 2.75,
          z = (k + 0.5) / 4 - 2.5;
        const a = i + 1 + w * (k + 1) + (j + 1) * plane;
        if (y > obstacle.bed(x, z) + 0.021 && obstacle.gap(x, y, z, 0.106) > 0.087) open[a] = 1;
      }
  const main = solve(open, (x, y, z, v) => {
    const across = cos(x * 0.259),
      turn = sin(x * 0.259),
      top = sin(y * 0.57);
    const from = z - jet[1];
    const lateral = x - jet[0] - 0.18 * from;
    const bell = exp(-(lateral ** 2 + (y - 2.39) ** 2) * 5.9 - (from - 1.1) ** 2 * 0.38);
    const pull = exp(-((x - skimmer[0]) ** 2 + (z - skimmer[1]) ** 2 + (y - 2.41) ** 2) * 5);
    const run = 0.171 * across * (0.68 + 0.32 * cos(z * 1.263));
    v[0] = run * top + 0.078 * bell + 0.18 * pull;
    v[1] = -0.082 * turn * cos(y * 0.57) - 0.037 * bell - 0.21 * pull;
    v[2] = 0.083 * sin(x * 1.05) * top * cos(z * 0.614) + 0.66 * bell - 0.081 * pull;
  });
  const waves = [0, Math.PI / 2].map((phase) =>
    solve(open, (x, y, z, v) => {
      const a = phase - x * 1.24 + z * 1.94 + y * 0.426;
      const b = phase + x * 0.838 + z * 1.467 - y * 1.153;
      const c = phase + x * 2.563 - z * 1.114 + y * 1.971;
      const scale = marine ? 0.182 : 0.104;
      v[0] = scale * (sin(a) + 0.457 * cos(b) + 0.31 * sin(c));
      v[1] = scale * (0.323 * sin(b) - 0.248 * cos(c));
      v[2] = scale * (0.696 * sin(a) - 0.411 * cos(b) + 0.386 * sin(c));
    })
  );
  const v = main.field,
    u = waves[0].field,
    wave = waves[1].field;
  const field = new Float32Array(area * 3),
    trail = new Float32Array(area * 3);
  const wake = new Float32Array(area * 3);
  const pixels = new Uint8Array(area * 8);
  let primed = false;
  // A swimmer entrains a little water just behind its tail. Deposit a
  // smooth compact impulse into nearby cells, then let it dissipate.
  function disturb(fish: Wake, dt: number) {
    if (!fish.velocity || !fish.group.visible) return;
    const { x, y, z } = fish.group.position,
      vel = fish.velocity;
    const L = fish.group.scale.x;
    const force = min(0.29, vel.length() * 0.122) * min(1, dt * 6.81);
    if (force < 0.00001) return;
    const r = 1 / max(0.03, vel.length());
    const cx = 4 * (x - 0.35 * L * vel.x * r) + 23.5,
      cy = 4 * (y - 0.35 * L * vel.y * r) + 10.5,
      cz = 4 * (z - 0.35 * L * vel.z * r) + 9.5;
    const ax = round(cx),
      ay = round(cy),
      az = round(cz);
    for (let j = max(0, ay - 1); j <= min(ny - 1, ay + 1); j++)
      for (let k = max(0, az - 1); k <= min(nz - 1, az + 1); k++)
        for (let i = max(0, ax - 1); i <= min(nx - 1, ax + 1); i++) {
          const r2 = (i - cx) ** 2 + (j - cy) ** 2 + (k - cz) ** 2;
          if (r2 >= 2.25) continue;
          const a = 3 * (i + j * row + k * nx),
            f = force * r * (1 - r2 / 2.25) ** 2;
          wake[a] += vel.x * f;
          wake[a + 1] += vel.y * f;
          wake[a + 2] += vel.z * f;
        }
  }
  function update(dt: number, seconds: number, swimmers: Wake[]) {
    const t = (marine ? 1.584 : 0.974) * seconds + 0.257 * sin(seconds * 0.73) + 0.179 * sin(seconds * 0.374);
    const surge = 1 + 0.19 * cos(seconds * 0.726) + 0.121 * sin(seconds * 1.672);
    const crest = sin(t),
      trough = cos(t),
      decay = exp(-dt * 4.31);
    const response = primed ? 1 - exp(-dt * 2.42) : 1;
    primed = true;
    for (const f of swimmers) disturb(f, dt);
    for (let i = 0, k = 0; i < area; i++, k += 3) {
      const index = i * 4;
      for (let j = 0; j < 3; j++) {
        const id = k + j;
        const f = v[id] * surge + crest * u[id] + trough * wave[id] + wake[id];
        wake[id] *= decay;
        field[id] = f;
        trail[id] += (f - trail[id]) * response;
        pixels[index + j] = 128 + round(squash(f) * 255);
        pixels[index + 4 * area + j] = 128 + round(squash(trail[id]) * 255);
      }
    }
  }
  function at(x: number, y: number, z: number, out: Vector3) {
    const xx = min(nx - 1.00001, max(0, x * 4 + 23.5)),
      yy = min(ny - 1.00001, max(0, y * 4 + 10.5)),
      zz = min(nz - 1.00001, max(0, z * 4 + 9.5));
    const i = xx | 0,
      j = yy | 0,
      k = zz | 0;
    out.set(0, 0, 0);
    for (let b = 0; b <= 1; b++)
      for (let c = 0; c <= 1; c++)
        for (let a = 0; a <= 1; a++) {
          const frac = abs(1 - a - xx + i) * abs(1 - b - yy + j) * abs(1 - c - zz + k);
          const index = 3 * (i + a + (j + b) * row + (k + c) * nx);
          out.x += field[index] * frac;
          out.y += field[index + 1] * frac;
          out.z += field[index + 2] * frac;
        }
    return out;
  }
  update(0, 0, []);
  return { at, pixels, update, errors: [main.residual, ...waves.map((m) => m.residual)] };
}

// The loader's drawing: a naturalist's ink, made from how far each point of the subject lies from
// the lens (render/survey.ts). A line goes where one thing passes in front of another, and short
// hatches lie on the form where the light falls. The picture that follows is the same view, so it
// arrives exactly under the lines.

export type Relief = {
  /** Distance from the lens, rows from the top, 0 where there is nothing. */
  depth: Float32Array; w: number; h: number;
  /** World size of a pixel in the middle of the subject. */
  pixel: number;
};
type Line = { p: number[]; width: number; alpha: number; colour?: number; weight?: number };

const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

function soften(source: Float32Array, w: number, h: number, r: number, times = 2) {
  let a = source;
  for (let k = 0; k < times; k++) for (const [step, count, rows, row] of [[1, w, h, w], [w, h, w, 1]]) {
    const b = new Float32Array(a.length);
    for (let q = 0; q < rows; q++) {
      const o = q * row, at = (i: number) => a[o + Math.max(0, Math.min(count - 1, i)) * step];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += at(i);
      for (let i = 0; i < count; i++) { b[o + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); }
    }
    a = b;
  }
  return a;
}

/** Follows the marked pixels into lines, keeping on in the direction it was going. */
function follow(mark: Float32Array, w: number, h: number, shortest: number) {
  const used = new Uint8Array(w * h), lines: { p: number[]; strength: number }[] = [];
  const walk = (x: number, y: number) => {
    const p: number[] = [];
    let dx = 0, dy = 0;
    for (;;) {
      let best = -1, score = -9;
      AROUND.forEach(([ax, ay], k) => {
        const nx = x + ax, ny = y + ay;
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1 || !mark[ny * w + nx] || used[ny * w + nx]) return;
        const l = Math.hypot(ax, ay), s = (ax * dx + ay * dy) / l - l * 0.15;
        if (s > score) { score = s; best = k; }
      });
      if (best < 0 || (score < -0.35 && p.length > 8)) return p;
      const [ax, ay] = AROUND[best];
      x += ax; y += ay;
      used[y * w + x] = 1;
      p.push(x, y);
      dx = dx * 0.7 + ax * 0.3; dy = dy * 0.7 + ay * 0.3;
    }
  };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (!mark[y * w + x] || used[y * w + x]) continue;
    used[y * w + x] = 1;
    const ahead = walk(x, y), behind = walk(x, y), p: number[] = [];
    for (let k = behind.length - 2; k >= 0; k -= 2) p.push(behind[k], behind[k + 1]);
    p.push(x, y, ...ahead);
    if (p.length / 2 < shortest) continue;
    let sum = 0, count = 0;
    for (let k = 0; k < p.length; k += 8) { sum += Math.min(200, mark[p[k + 1] * w + p[k]]); count++; }
    for (let k = 0; k < 4; k++) {
      const q = p.slice();
      for (let i = 2; i < p.length - 2; i++) p[i] = (q[i - 2] + 2 * q[i] + q[i + 2]) / 4;
    }
    lines.push({ p, strength: sum / count });
  }
  return lines;
}

function contours({ depth, w, h, pixel }: Relief, farthest: number): Line[] {
  const mark = new Float32Array(w * h);
  // About three pixels of depth for a small subject, five for a wide one.
  const step = w * h > 700000 ? 5 : 3;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, z = depth[i];
    if (!z) continue;
    let jump = 0;
    // How much further the next point is than the slope of the surface leads to expect.
    for (const j of [1, -1, w, -w]) jump = Math.max(jump, (depth[i + j] || farthest * 4) - z - Math.max(0, z - (depth[i - j] || z)));
    if (jump > step * pixel) mark[i] = jump / pixel;
  }
  return follow(mark, w, h, step * 3.3).map(({ p, strength }) => ({
    p, weight: p.length * Math.min(strength, 60), alpha: Math.min(1, 0.38 + strength / 45),
    width: 0.55 + Math.min(1.5, strength / 60) + Math.min(0.55, p.length / 700),
  })).sort((a, b) => b.weight - a.weight);
}

function hatches({ depth, w, h, pixel }: Relief, farthest: number): Line[] {
  const z = soften(depth.map((v) => v || farthest * 1.02), w, h, 2);
  const chance = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
  const wide = w * h > 700000, gap = wide ? 7 : 6.5, reach = wide ? 9 : 15, lines: Line[] = [];
  let k = 0;
  for (let gy = gap; gy < h - gap; gy += gap) for (let gx = gap; gx < w - gap; gx += gap * 1.6) {
    k++;
    let x = gx + (chance(k) - 0.5) * gap, y = gy + (chance(k + 0.5) - 0.5) * gap, tx = 0, ty = 0;
    const p: number[] = [], length = reach * (0.5 + chance(k + 0.3));
    for (let j = 0; j < length && x > 4 && y > 4 && x < w - 5 && y < h - 5; j++) {
      const i = (y | 0) * w + (x | 0);
      if (!depth[i]) break;
      const sx = (z[i + 2] - z[i - 2]) / (4 * pixel), sy = (z[i + 2 * w] - z[i - 2 * w]) / (4 * pixel), slope = Math.hypot(sx, sy);
      if (slope > 2.2 || slope < 0.12) break;
      if ((0.6 + 0.35 * sx - 0.7 * sy) / Math.hypot(slope, 1) < 0.42 + chance(k + 0.7) * 0.3) break;
      // Along the form: neither nearer nor farther.
      let nx = -sy / slope, ny = sx / slope;
      if (j ? nx * tx + ny * ty < 0 : nx < 0) { nx = -nx; ny = -ny; }
      if (j && nx * tx + ny * ty < 0.75) break;
      p.push(x, y);
      tx = nx; ty = ny;
      x += tx * 2; y += ty * 2;
    }
    if (p.length >= 10) lines.push({ p, width: 0.62, alpha: 0.5, weight: chance(k + 0.9) });
  }
  return lines.sort((a, b) => a.weight! - b.weight!);
}

/**
 * The lines in the order they are drawn, packed for the loader in index.html.
 * Header: width, height and the fit (0 fills the screen's height, 1 follows the framing of the tanks), 16 bits each.
 * A line: points, first x and y (16 bits, in sixteenths of a pixel), width, opacity, colour, 0, then steps of 8 bits.
 */
export function etch(relief: Relief, given: Line[] = [], fit = 0) {
  const seen = relief.depth.filter((v) => v > 0).sort(), farthest = seen[Math.floor(seen.length * 0.99)] ?? 1;
  const outline = contours(relief, farthest), form = hatches(relief, farthest), all = [...given];
  // Outlines first, the strongest before the others: the subject is there at once. The hatching
  // starts when a third of them are down.
  let used = 0;
  outline.forEach((line, i) => {
    all.push(line);
    for (const due = (i / outline.length - 0.35) / 0.65 * form.length; used < due; used++) all.push(form[used]);
  });
  all.push(...form.slice(used));
  const parts: ArrayBuffer[] = [Int16Array.of(relief.w, relief.h, fit).buffer];
  for (const { p, width, alpha, colour = 0 } of all) {
    const steps: number[] = [];
    let x = Math.round(p[0] * 16), y = Math.round(p[1] * 16);
    const head = [0, x, y];
    for (let i = 2; i < p.length; i += 2) {
      const last = i === p.length - 2;
      if (!last && Math.hypot(p[i] * 16 - x, p[i + 1] * 16 - y) < 36) continue;
      const dx = Math.round(p[i] * 16) - x, dy = Math.round(p[i + 1] * 16) - y, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 120) || 1;
      for (let s = 1; s <= n; s++) steps.push(Math.round(dx * s / n) - Math.round(dx * (s - 1) / n), Math.round(dy * s / n) - Math.round(dy * (s - 1) / n));
      x += dx; y += dy;
    }
    head[0] = steps.length / 2;
    parts.push(Int16Array.from(head).buffer, Uint8Array.of(Math.round(width * 40), Math.round(alpha * 255), colour, 0).buffer, Int8Array.from(steps).buffer);
  }
  const drawing = new Uint8Array(parts.reduce((n, b) => n + b.byteLength, 0));
  let at = 0;
  for (const part of parts) { drawing.set(new Uint8Array(part), at); at += part.byteLength; }
  return drawing.buffer;
}

/** The glass box and the water of a tank, for a lens at `distance` that sees `height` of the front pane. */
export function vessel(w: number, h: number, distance: number, height: number, look = 0): Line[] {
  const X = 6, Y = 2.7, Z = 2.5, W = 2.46;
  const run = (...corners: [number, number, number][]) => corners.flatMap(([x, y, z]) => {
    const s = h / height * (distance - Z) / (distance - z);
    return [w / 2 + (x - look) * s, h / 2 - y * s];
  });
  return [
    { p: run([-X, Y, Z], [X, Y, Z], [X, -Y, Z], [-X, -Y, Z], [-X, Y, Z]), width: 1.5, alpha: 0.9 },
    { p: run([-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z], [X, -Y, -Z]), width: 0.8, alpha: 0.5 },
    { p: run([-X, Y, Z], [-X, Y, -Z]), width: 0.8, alpha: 0.5 },
    { p: run([X, Y, Z], [X, Y, -Z]), width: 0.8, alpha: 0.5 },
    { p: run([-X, W, -Z], [-X, W, Z], [X, W, Z], [X, W, -Z]), width: 0.9, alpha: 0.8, colour: 1 },
  ];
}

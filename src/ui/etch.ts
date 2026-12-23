// The loader's drawing: the subject sounded like a sea floor, made from how far each point of it
// lies from the lens (render/survey.ts). Every line joins points at the same distance: pale in
// front, deep blue behind. The picture that follows is the same view, so it arrives exactly under
// the lines.

export type Relief = {
  /** Distance from the lens, rows from the top, 0 where there is nothing. */
  depth: Float32Array; w: number; h: number;
  /** Where the subject begins and ends, when it stands on a ground that goes on behind it. */
  span?: [near: number, far: number];
};
/** `away` colours a line: 0 the nearest, 1 the farthest. */
type Line = { p: number[]; width: number; alpha: number; away: number };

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

/** Follows the marked pixels into lines, keeping on in the direction it was going. A pixel is used once. */
function follow(mark: Uint8Array, start: number[], w: number, h: number, shortest: number) {
  const lines: number[][] = [];
  const walk = (x: number, y: number) => {
    const p: number[] = [];
    let dx = 0, dy = 0;
    for (;;) {
      let best = -1, score = -9;
      AROUND.forEach(([ax, ay], k) => {
        const nx = x + ax, ny = y + ay;
        if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1 || !mark[ny * w + nx]) return;
        const l = Math.hypot(ax, ay), s = (ax * dx + ay * dy) / l - l * 0.15;
        if (s > score) { score = s; best = k; }
      });
      if (best < 0 || (score < -0.35 && p.length > 8)) return p;
      const [ax, ay] = AROUND[best];
      x += ax; y += ay;
      mark[y * w + x] = 0;
      p.push(x, y);
      dx = dx * 0.7 + ax * 0.3; dy = dy * 0.7 + ay * 0.3;
    }
  };
  for (const i of start) {
    if (!mark[i]) continue;
    mark[i] = 0;
    const x = i % w, y = (i - x) / w, ahead = walk(x, y), behind = walk(x, y), p: number[] = [];
    for (let k = behind.length - 2; k >= 0; k -= 2) p.push(behind[k], behind[k + 1]);
    p.push(x, y, ...ahead);
    if (p.length / 2 < shortest) continue;
    for (let k = 0; k < 4; k++) {
      const q = p.slice();
      for (let i = 2; i < p.length - 2; i++) p[i] = (q[i - 2] + 2 * q[i] + q[i + 2]) / 4;
    }
    lines.push(p);
  }
  return lines;
}

/** Lines of equal distance, as on a chart of the sea floor. The farthest is the outline. */
function soundings({ depth, w, h, span }: Relief): Line[] {
  const seen = depth.filter((v, i) => v > 0 && i % 7 === 0).sort();
  if (!seen.length) return [];
  const [near, far] = span ?? [seen[Math.floor(seen.length * 0.005)], seen[Math.floor(seen.length * 0.99)]];
  // A tank is drawn wide, and holds more than one body.
  const wide = w * h > 700000, levels = wide ? 26 : 20, scale = (levels + 0.5) / 1.03;
  // In levels. What is empty lies behind the last one.
  const z = soften(depth.map((v) => scale * (v ? Math.min(1.02, Math.max(0, (v - near) / (far - near || 1))) : 1.06)), w, h, wide ? 2 : 1);
  const crossed: number[][] = Array.from({ length: levels + 1 }, () => []);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, last = Math.min(levels, Math.floor(Math.max(z[i + 1], z[i - 1], z[i + w], z[i - w])));
    for (let level = Math.max(1, Math.floor(z[i]) + 1); level <= last; level++) crossed[level].push(i);
  }
  const mark = new Uint8Array(w * h);
  return crossed.flatMap((start, level) => {
    for (const i of start) mark[i] = 1;
    return follow(mark, start, w, h, 14).map((p) => ({ p, away: level / levels, width: level % 5 ? 0.75 : 1.45, alpha: 0.85 }));
  }).sort((a, b) => Math.round(b.away * 9) - Math.round(a.away * 9) || b.p.length - a.p.length);
}

/**
 * The lines in the order they are drawn, packed for the loader in index.html.
 * Header: width, height and the fit (0 fills the screen's height, 1 follows the framing of the tanks), 16 bits each.
 * A line: points, first x and y (16 bits, in sixteenths of a pixel), width, opacity, how far away, 0, then steps of 8 bits.
 */
export function etch(relief: Relief, given: Line[] = [], fit = 0) {
  // The outline first, then nearer and nearer: the subject is there at once.
  const all = [...given, ...soundings(relief)];
  const parts: ArrayBuffer[] = [Int16Array.of(relief.w, relief.h, fit).buffer];
  for (const { p, width, alpha, away } of all) {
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
    parts.push(Int16Array.from(head).buffer, Uint8Array.of(Math.round(width * 40), Math.round(alpha * 255), Math.round(away * 255), 0).buffer, Int8Array.from(steps).buffer);
  }
  const drawing = new Uint8Array(parts.reduce((n, b) => n + b.byteLength, 0));
  let at = 0;
  for (const part of parts) { drawing.set(new Uint8Array(part), at); at += part.byteLength; }
  return drawing.buffer;
}

/** The glass box of a tank, for a lens at `distance` that sees `height` of the front pane. */
export function vessel(w: number, h: number, distance: number, height: number, look = 0): Line[] {
  const X = 6, Y = 2.7, Z = 2.5;
  const run = (...corners: [number, number, number][]) => corners.flatMap(([x, y, z]) => {
    const s = h / height * (distance - Z) / (distance - z);
    return [w / 2 + (x - look) * s, h / 2 - y * s];
  });
  return [
    { p: run([-X, Y, Z], [X, Y, Z], [X, -Y, Z], [-X, -Y, Z], [-X, Y, Z]), width: 1.3, alpha: 0.9, away: 1 },
    { p: run([-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z], [X, -Y, -Z]), width: 0.8, alpha: 0.6, away: 1 },
    { p: run([-X, Y, Z], [-X, Y, -Z]), width: 0.8, alpha: 0.6, away: 1 },
    { p: run([X, Y, Z], [X, Y, -Z]), width: 0.8, alpha: 0.6, away: 1 },
  ];
}

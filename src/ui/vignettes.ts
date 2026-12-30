import { blob, clamp, mix, smooth, TAU, type Pen, type Point } from '../story/flat';
import type { Trial } from './tries';

/**
 * A little scene for every tip of the guide, in one ink: it shows the gesture and what answers to it. Each is a loop
 * drawn from `p`, 0 to 1, in a box of 150 by 104, and holds a pose that already says what it is about.
 */
export const BOX = [150, 104] as const;
type Scene = (x: Pen, p: number, ink: string, page: string) => void;
/** Rises between a and b, falls between c and d. */
const stay = (p: number, a: number, b: number, c: number, d: number) => smooth(a, b, p) * (1 - smooth(c, d, p));
const wave = (p: number, turns = 1, late = 0) => Math.sin((p * turns + late) * TAU);

function disc(x: Pen, a: number, b: number, r: number) { x.beginPath(); x.arc(a, b, Math.max(0, r), 0, TAU); x.fill(); }
function ringAt(x: Pen, a: number, b: number, r: number, w = 3) { x.lineWidth = w; x.beginPath(); x.arc(a, b, Math.max(0, r), 0, TAU); x.stroke(); }
function line(x: Pen, w: number, ...pts: Point[]) { x.lineWidth = w; x.beginPath(); pts.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.stroke(); }
function at(x: Pen, a: number, b: number, sx: number, sy: number, draw: () => void, turn = 0) { x.save(); x.translate(a, b); x.rotate(turn); x.scale(sx, sy); draw(); x.restore(); }

/** A nautilus one unit in radius: the shell, its last whorl, the arms and the eye. */
function shell(x: Pen, page: string, p: number, arms = 1) {
  const r = (a: number) => 1.16 * Math.exp(-0.178 * a), turn = -0.35;
  x.beginPath();
  for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU, q = r(a); x[i ? 'lineTo' : 'moveTo'](Math.cos(a + turn) * q, -Math.sin(a + turn) * q); }
  x.closePath();
  x.fill();
  x.lineWidth = 0.17;
  for (let i = 0; i < 6; i++) {
    const a = -0.5 + i * 0.2, l = (0.62 + 0.1 * (i % 3)) * arms, s = 0.1 * wave(p, 2, i * 0.17);
    x.beginPath(); x.moveTo(0.72, 0.12 + i * 0.07); x.quadraticCurveTo(0.95 + l * 0.4, 0.2 + a * 0.5 + s, 0.98 + l * Math.cos(a), 0.3 + a * 0.9 - s * 1.6); x.stroke();
  }
  const ink = x.strokeStyle;
  x.strokeStyle = x.fillStyle = page;
  x.lineWidth = 0.075;
  x.beginPath();
  for (let i = 0; i <= 60; i++) { const a = TAU + i / 60 * TAU * 1.5, q = r(a) * 1.02; x[i ? 'lineTo' : 'moveTo'](Math.cos(a + turn) * q, -Math.sin(a + turn) * q); }
  x.stroke();
  for (let i = 0; i < 7; i++) { const a = 1.5 + i * 0.62, q = r(a); line(x, 0.06, [Math.cos(a + turn) * q * 0.94, -Math.sin(a + turn) * q * 0.94], [Math.cos(a + turn + 0.22) * q * 0.5, -Math.sin(a + turn + 0.22) * q * 0.5]); }
  disc(x, 0.74, 0.3, 0.13);
  x.strokeStyle = x.fillStyle = ink;
  disc(x, 0.76, 0.3, 0.055);
}
/** A fish from the side, one unit long, its head towards +x. */
function fish(x: Pen, page: string, beat: number, coat: '' | 'bars' | 'dots' | 'both' = '') {
  const tail = 0.72 + 0.28 * Math.cos(beat);
  const body: Point[] = [[0.5, 0.02], [0.36, -0.13], [0.1, -0.2], [-0.16, -0.13], [-0.32, -0.035], [-0.32, 0.045], [-0.16, 0.14], [0.1, 0.19], [0.36, 0.14]];
  blob(x, body); x.fill();
  blob(x, [[-0.27, 0], [-0.3 - 0.2 * tail, -0.2], [-0.32 - 0.22 * tail, -0.16], [-0.3 - 0.1 * tail, 0], [-0.32 - 0.22 * tail, 0.17], [-0.3 - 0.2 * tail, 0.2]]); x.fill();
  blob(x, [[0.16, -0.14], [0.02, -0.3], [-0.12, -0.28], [-0.14, -0.1]]); x.fill();
  const ink = x.fillStyle;
  x.fillStyle = x.strokeStyle = page;
  disc(x, 0.32, -0.03, 0.036);
  if (coat === 'bars' || coat === 'both') for (const a of [0.16, 0.02, -0.12]) line(x, 0.05, [a, -0.15 + Math.abs(a) * 0.16], [a - 0.02, 0.15 - Math.abs(a) * 0.16]);
  if (coat === 'dots' || coat === 'both') for (const [a, b] of [[0.09, -0.06], [0.09, 0.07], [-0.05, 0.005], [-0.18, -0.03], [-0.05, 0.1], [0.2, 0.03], [-0.05, -0.09]]) disc(x, a, b, coat === 'both' ? 0.021 : 0.03);
  x.fillStyle = x.strokeStyle = ink;
}
/** A medusa one unit across; `beat` 1 is the bell closed. */
function bell(x: Pen, p: number, beat: number) {
  const w = 0.5 - 0.11 * beat, h = 0.44 + 0.1 * beat;
  x.lineWidth = 0.05;
  for (let i = 0; i < 6; i++) { const a = mix(-w * 0.76, w * 0.76, i / 5), s = 0.05 * wave(p, 2, i * 0.13); x.beginPath(); x.moveTo(a, 0); x.bezierCurveTo(a + s, 0.24, a - s * 2, 0.4, a * 0.8 + s, 0.62 + 0.09 * (i % 2)); x.stroke(); }
  x.beginPath(); x.moveTo(-w, 0.03); x.bezierCurveTo(-w * 1.06, -h * 1.3, w * 1.06, -h * 1.3, w, 0.03); x.quadraticCurveTo(w * 0.66, -0.06, w * 0.34, 0.04); x.quadraticCurveTo(0, -0.06, -w * 0.34, 0.04); x.quadraticCurveTo(-w * 0.66, -0.06, -w, 0.03); x.fill();
}
/** The visitor's finger; `down` 0 to 1. A ring stays where it touches. */
function finger(x: Pen, page: string, a: number, b: number, down = 1) {
  const r = 7.5 - 1.5 * down, ink = x.fillStyle;
  x.fillStyle = page; disc(x, a, b, r + 4);
  x.fillStyle = ink; disc(x, a, b, r);
  if (down > 0) { x.save(); x.globalAlpha = down; ringAt(x, a, b, 11.5, 2.4); x.restore(); }
}
/** The glass, and the water in it. */
function glass(x: Pen, p: number, l = 22, t = 22, r = 128, b = 94) {
  line(x, 4, [l, t], [l, b], [r, b], [r, t]);
  x.lineWidth = 3; x.beginPath();
  for (let i = 0; i <= 24; i++) { const a = mix(l, r, i / 24); x[i ? 'lineTo' : 'moveTo'](a, t + 13 + 1.8 * Math.sin(i * 0.8 + p * TAU * 2)); }
  x.stroke();
}
function weed(x: Pen, a: number, b: number, h: number, p: number, late = 0) { x.lineWidth = 4; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a - 5, b - h * 0.5, a + 5 * wave(p, 1, late), b - h); x.stroke(); }
function corners(x: Pen, a: number, b: number, w: number, h: number, l = 9) { for (const i of [-1, 1]) for (const j of [-1, 1]) line(x, 3.4, [a + i * w, b + j * (h - l)], [a + i * w, b + j * h], [a + i * (w - l), b + j * h]); }

export const scenes: Record<Trial | 'birth', Scene> = {
  turn(x, p, _ink, page) {
    const a = wave(p), c = Math.cos(a * Math.PI * 0.94);
    at(x, 72, 43, 31 * (Math.abs(c) < 0.24 ? 0.24 * (c < 0 ? -1 : 1) : c), 31, () => shell(x, page, p));
    line(x, 2.4, [30, 92], [120, 92]);
    finger(x, page, 75 + 40 * a, 92);
  },
  near(x, p, _ink, page) {
    const t = stay(p, 0.12, 0.45, 0.72, 0.95), k = 21 * 5.4 ** t;
    x.save(); x.beginPath(); x.arc(75, 52, 46, 0, TAU); x.clip();
    at(x, 75 - k * 0.74 * t, 52 - k * 0.3 * t, k, k, () => shell(x, page, p));
    x.restore();
    ringAt(x, 75, 52, 47, 3.4);
    finger(x, page, 75 - 24 - 28 * t, 72 + 14 * t); finger(x, page, 75 + 24 + 28 * t, 72 + 14 * t);
  },
  touch(x, p, _ink, page) {
    const shut = smooth(0.3, 0.36, p) * (1 - smooth(0.55, 0.96, p)), near = stay(p, 0.05, 0.28, 0.4, 0.55);
    blob(x, [[48, 98], [54, 70], [75, 66], [96, 70], [102, 98], [75, 102]]); x.fill();
    x.lineWidth = 6.5;
    for (let i = 0; i < 9; i++) {
      const a = mix(-1.25, 1.25, i / 8), l = mix(46 - 9 * Math.abs(a), 11, shut), s = 4 * wave(p, 2, i * 0.11) * (1 - shut), b = 75 + 21 * Math.sin(a) * 0.95;
      x.beginPath(); x.moveTo(b, 72); x.quadraticCurveTo(b + l * 0.22 * Math.sin(a), 72 - l * 0.6, 75 + 21 * Math.sin(a) + l * Math.sin(a) * 0.95 + s, 72 - l * Math.cos(a * 0.8)); x.stroke();
    }
    finger(x, page, mix(132, 92, near), mix(12, 32, near), smooth(0.28, 0.33, p) * (1 - smooth(0.4, 0.5, p)));
  },
  carry(x, p, _ink, page) {
    const a = 25 * wave(p), b = 9 * wave(p, 2);
    at(x, 73 + a, 38 + b, 25, 25, () => shell(x, page, p));
    finger(x, page, 62 + a, 84 + b); finger(x, page, 90 + a, 84 + b);
  },
  kin(x, p, _ink, page) {
    // One family in its tile, always a fish and never the same.
    const i = Math.floor(p * 3) % 3, q = p * 3 % 1, s = smooth(0, 0.2, q) * (1 - smooth(0.9, 1, q)), press = 1 - smooth(0, 0.12, q) + smooth(0.92, 1, q);
    x.lineWidth = 3.4; x.beginPath(); x.roundRect(19, 10, 112, 80, 9); x.stroke();
    at(x, 72, 53, [70, 56, 78][i] * s, [96, 60, 44][i] * s, () => fish(x, page, p * TAU * 9, (['bars', 'dots', ''] as const)[i]));
    finger(x, page, 122, 84, press);
  },
  another(x, p, _ink, page) {
    const i = Math.floor(p * 3) % 3, q = p * 3 % 1, s = smooth(0, 0.16, q) * (1 - smooth(0.88, 1, q)) * (1 + 0.14 * Math.sin(smooth(0.1, 0.34, q) * Math.PI));
    at(x, 75, 40, s, s, () => [() => at(x, -4, 0, 32, 32, () => shell(x, page, p)), () => at(x, 0, -4, 66, 66, () => bell(x, p, 0.5 + 0.5 * wave(p, 6))), () => at(x, 3, 2, 82, 82, () => fish(x, page, p * TAU * 9, 'bars'))][i]());
    const press = 1 - smooth(0, 0.1, q) + smooth(0.9, 1, q);
    x.beginPath(); x.roundRect(52, 88 + press * 2, 46, 13, 6.5); x.fill();
  },
  cross(x, p, _ink, page) {
    const t = smooth(0.06, 0.36, p), child = smooth(0.4, 0.52, p) * (1 - smooth(0.9, 1, p)), old = 1 - smooth(0.34, 0.44, p) + smooth(0.94, 1, p) * (p > 0.5 ? 1 : 0), beat = p * TAU * 8;
    if (old > 0) {
      const d = p > 0.5 ? 0 : t;
      at(x, mix(36, 66, d), 52, 52 * old, 52 * old, () => fish(x, page, beat, 'bars'));
      at(x, mix(114, 84, d), 52, -52 * old, 52 * old, () => fish(x, page, beat + 1, 'dots'));
    }
    at(x, 77, 52, 92 * child, 92 * child, () => fish(x, page, beat, 'both'));
  },
  lens(x, p, _ink, page) {
    const t = 0.5 - 0.5 * Math.cos(p * TAU), r = mix(9, 30, t);
    x.globalAlpha = mix(1, 0.5, t);
    for (const [a, b, k] of [[22, 26, 1], [131, 20, 0.8], [126, 82, 1.1], [26, 84, 0.8]]) disc(x, a, b, mix(3, 15, t) * k);
    x.globalAlpha = 1;
    x.fillStyle = page; disc(x, 75, 52, 46);
    x.fillStyle = x.strokeStyle; disc(x, 75, 52, 42);
    x.fillStyle = page;
    const turn = 0.9 * t, hex = Array.from({ length: 7 }, (_v, i): Point => [75 + r * Math.cos(i / 7 * TAU + turn), 52 + r * Math.sin(i / 7 * TAU + turn)]);
    x.beginPath(); hex.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q))); x.closePath(); x.fill();
    x.save(); x.strokeStyle = page;
    hex.forEach(([a, b], i) => { const n = hex[(i + 1) % 7], l = Math.hypot(n[0] - a, n[1] - b); line(x, 2.2, [a, b], [a - (n[0] - a) / l * 44, b - (n[1] - b) / l * 44]); });
    x.restore();
    x.save(); x.lineWidth = 5; ringAt(x, 75, 52, 43, 4); x.restore();
  },
  record(x, p, _ink, page) {
    at(x, 30, 50, 23, 23, () => shell(x, page, p));
    [[24, 62], [44, 44], [60, 54], [76, 30]].forEach(([b, l], i) => { const t = p < 0.86 ? smooth(0.06 + i * 0.11, 0.2 + i * 0.11, p) : 1 - smooth(0.88, 1, p); if (t > 0.02) line(x, i ? 4 : 8, [86, b], [86 + l * 0.8 * t, b]); });
  },
  micro(x, p) {
    x.save(); x.beginPath(); x.arc(75, 52, 46, 0, TAU); x.clip();
    for (let i = 0; i < 4; i++) {
      const q = (p + i / 4) % 1, b = mix(-34, 138, q), sharp = 1 - clamp(Math.abs(b - 52) / 56), a = 75 + [-13, 14, -8, 17][i], k = 21;
      x.globalAlpha = mix(0.16, 1, sharp ** 1.6);
      at(x, a, b, 1, 1, () => {
        if (i % 2) { x.lineWidth = 3; blob(x, [[0, -k * 1.4], [k * 0.52, 0], [0, k * 1.4], [-k * 0.52, 0]]); x.stroke(); line(x, 2.4, [0, -k * 0.86], [0, k * 0.86]); for (let j = -3; j <= 3; j++) line(x, 2, [-6 + Math.abs(j), j * 5.4], [6 - Math.abs(j), j * 5.4]); }
        else { ringAt(x, 0, 0, k, 3.4); ringAt(x, 0, 0, k * 0.36, 2.4); for (let j = 0; j < 14; j++) { const c = j / 14 * TAU; line(x, 2, [Math.cos(c) * k * 0.5, Math.sin(c) * k * 0.5], [Math.cos(c) * k * 0.86, Math.sin(c) * k * 0.86]); } }
      }, p * TAU * (i % 2 ? 1 : -1) + i);
    }
    x.restore(); x.globalAlpha = 1;
    ringAt(x, 75, 52, 47, 3.4);
  },
  tank(x, p, _ink, page) {
    glass(x, p);
    weed(x, 40, 92, 38, p); weed(x, 50, 92, 24, p, 0.3); weed(x, 112, 92, 30, p, 0.6);
    x.save(); x.beginPath(); x.rect(24, 24, 102, 68); x.clip();
    at(x, mix(0, 150, p), 58 + 4 * wave(p), 34, 34, () => fish(x, page, p * TAU * 8, 'bars')); at(x, mix(160, -20, (p + 0.4) % 1), 76, -22, 22, () => fish(x, page, p * TAU * 10));
    x.restore();
  },
  others(x, p, _ink, page) {
    // Three tanks go by, one at a time, and the first comes round again.
    const s = [0, 1, 2].reduce((sum, k) => sum + smooth(k / 3 + 0.12, k / 3 + 0.3, p), 0);
    for (let i = -1; i < 5; i++) {
      const a = 75 + (i - s) * 96, kind = (i + 3) % 3;
      if (a < -50 || a > 200) continue;
      glass(x, p, a - 40, 24, a + 40, 86);
      if (kind === 0) { at(x, a - 6, 58 + 3 * wave(p, 3), 34, 34, () => fish(x, page, p * TAU * 12, 'bars')); weed(x, a + 26, 84, 26, p); }
      if (kind === 1) { weed(x, a - 24, 84, 36, p); weed(x, a - 14, 84, 24, p, 0.3); at(x, a + 12, 62, -26, 26, () => fish(x, page, p * TAU * 12)); }
      if (kind === 2) at(x, a, 56 - 3 * wave(p, 3), 34, 34, () => bell(x, p, 0.5 + 0.5 * wave(p, 3)));
    }
  },
  feed(x, p, _ink, page) {
    line(x, 3, [14, 14], [136, 14]);
    [[42, 0], [79, 0.14], [116, 0.07]].forEach(([a, late], i) => {
      const q = (p + 1 - late) % 1, eaten = 0.5, b = mix(14, 52, clamp(q / eaten)), up = stay(q, 0.16, eaten, 0.6, 0.98);
      if (q < eaten) disc(x, a + 3 * wave(q, 3), b, 4);
      at(x, a - 12 * mix(1, 1, up), mix(86, 60, up), 34, 34, () => fish(x, page, p * TAU * (up > 0 ? 12 : 6) + i, i === 1 ? 'bars' : ''), -0.75 * stay(q, 0.12, 0.34, 0.5, 0.66));
    });
  },
  eyes(x, p, _ink, page) {
    for (let i = 0; i < 4; i++) { const a = (((i * 48 - p * 48 * 4) % 192) + 192) % 192 - 20; weed(x, a, 104, 26 + 14 * (i % 2), p, i * 0.3); }
    const b = 46 + 6 * wave(p);
    at(x, 77, b, 66, 66, () => fish(x, page, p * TAU * 7, 'dots'));
    corners(x, 75, b, 50, 32);
  },
  dusk(x, p, _ink, page) {
    const a = Math.PI * (1 + (p * 2) % 1), cx = 75 + 54 * Math.cos(a), cy = 74 + 56 * Math.sin(a), moon = p >= 0.5;
    x.save(); x.beginPath(); x.rect(0, 0, 150, 74); x.clip();
    disc(x, cx, cy, 14);
    if (moon) { x.fillStyle = page; disc(x, cx + 7, cy - 4, 12); x.fillStyle = x.strokeStyle; for (const [q, w] of [[36, 20], [104, 14], [122, 44], [70, 40]]) disc(x, q, w, 1.9); }
    else for (let i = 0; i < 9; i++) { const c = i / 9 * TAU + p * 3; line(x, 3, [cx + 19 * Math.cos(c), cy + 19 * Math.sin(c)], [cx + 24 * Math.cos(c), cy + 24 * Math.sin(c)]); }
    x.restore();
    line(x, 4, [10, 76], [140, 76]);
    at(x, moon ? 62 : mix(40, 84, smooth(0, 0.5, p)), moon ? 95 : 91, 26, 26, () => fish(x, page, moon ? 1 : p * TAU * 10));
  },
  shelf(x, p, _ink, page) {
    const out = smooth(0.08, 0.34, p), into = smooth(0.42, 0.68, p);
    glass(x, p, 22, 34);
    at(x, 52, 72, 32, 32, () => fish(x, page, p * TAU * 6));
    const next = p > 0.4;
    // The second comes in as the first left: at the end of the loop it is the one that leaves.
    at(x, 100, next ? mix(-20, 74, into) : mix(74, -20, out), -34, 34, () => fish(x, page, p * TAU * 7, 'bars'));
    x.globalAlpha = stay(p, 0.5, 0.56, 0.64, 0.8);
    for (const k of [-1, 0, 1]) line(x, 3, [100 + k * 12, 38 - 5 * into], [100 + k * 18, 27 - 9 * into - (k ? 0 : 5)]);
    x.globalAlpha = 1;
  },
  sound(x, p) {
    for (let i = 0; i < 5; i++) {
      const q = (p + i * 0.2) % 1, a = 50 + [0, 9, -6, 5, -2][i] + 4 * wave(q, 2, i * 0.2), up = 0.82, r = 3 + 6 * q;
      if (q < up) ringAt(x, a, mix(100, 26, q / up), r, 3);
      else { x.globalAlpha = 1 - (q - up) / (1 - up); for (let j = 0; j < 6; j++) { const c = j / 6 * TAU, k = 9 + 40 * (q - up); line(x, 3, [a + Math.cos(c) * k, 26 + Math.sin(c) * k], [a + Math.cos(c) * (k + 5), 26 + Math.sin(c) * (k + 5)]); } x.globalAlpha = 1; }
    }
    for (let i = 0; i < 3; i++) { x.globalAlpha = 0.25 + 0.75 * clamp(0.5 + 0.8 * wave(p, 5, -i * 0.2)); x.lineWidth = 5; x.beginPath(); x.arc(74, 52, 18 + i * 15, -0.72, 0.72); x.stroke(); }
    x.globalAlpha = 1;
  },
  tour(x, p, _ink, page) {
    const way = (q: number): Point => [75 + 58 * Math.cos(q * TAU), 52 + 33 * Math.sin(q * TAU * 2)];
    x.save(); x.setLineDash([1, 9]); x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 90; i++) x[i ? 'lineTo' : 'moveTo'](...way(i / 90)); x.stroke(); x.restore();
    at(x, 34, 54, 26, 26, () => fish(x, page, p * TAU * 6)); at(x, 116, 50, 34, 34, () => bell(x, p, 0.5 + 0.5 * wave(p, 3)));
    const [a, b] = way(p), [c, d] = way(p + 0.01);
    at(x, a, b, 1, 1, () => { x.fillStyle = page; x.beginPath(); x.roundRect(-16, -12, 33, 24, 6); x.fill(); x.fillStyle = x.strokeStyle; x.beginPath(); x.roundRect(-12, -8, 18, 16, 4); x.fill(); x.beginPath(); x.moveTo(8, 0); x.lineTo(15, -7); x.lineTo(15, 7); x.fill(); }, Math.atan2(d - b, c - a));
  },
  night(x, p) {
    const g = 0.5 - 0.5 * Math.cos(p * TAU * 2);
    for (let i = 0; i < 18; i++) { const c = i / 18 * TAU + 0.17, r = 40 + (i % 2 ? 0 : 5); line(x, 3.4, [75 + r * Math.cos(c), 45 + r * Math.sin(c)], [75 + (r + 3 + 10 * g) * Math.cos(c), 45 + (r + 3 + 10 * g) * Math.sin(c)]); }
    at(x, 75, 42 - 3 * g, 50, 50, () => bell(x, p, g));
  },
  link(x, p, _ink, page) {
    const t = smooth(0.22, 0.6, p), there = smooth(0.58, 0.68, p) * (1 - smooth(0.93, 1, p));
    for (const a of [30, 120]) { x.lineWidth = 4; x.beginPath(); x.roundRect(a - 24, 12, 48, 80, 9); x.stroke(); }
    at(x, 27, 52, 11.5, 11.5, () => shell(x, page, p));
    at(x, 117, 52, 11.5 * there, 11.5 * there, () => shell(x, page, p));
    x.save(); x.setLineDash([1, 8]); line(x, 4, [59, 52], [91, 52]); x.restore();
    if (t > 0 && t < 1) disc(x, mix(56, 94, t), 52, 6);
  },
  bare(x, p, _ink, page) {
    const away = stay(p, 0.14, 0.3, 0.72, 0.86), d = 40 * away;
    at(x, 73, 52, 29, 29, () => shell(x, page, p));
    x.lineWidth = 4; x.beginPath(); x.roundRect(3, 3, 144, 98, 9); x.stroke();
    x.save(); x.beginPath(); x.rect(5, 5, 140, 94); x.clip(); x.globalAlpha = 1 - away;
    for (const a of [18, 34]) disc(x, a, 17 - d, 5.6);
    for (const a of [132, 116]) ringAt(x, a, 17 - d, 5, 3);
    for (let i = 0; i < 5; i++) { x.beginPath(); x.roundRect(14 + i * 25, 84 + d, 21, 10, 3); x.fill(); }
    x.restore();
    const tap = stay(p, 0.62, 0.68, 0.76, 0.84);
    if (tap > 0) { x.globalAlpha = tap; finger(x, page, 112, 66, tap); x.globalAlpha = 1; }
  },
  photo(x, p, _ink, page) {
    const t = smooth(0.1, 0.4, p) * (1 - smooth(0.9, 1, p)), flash = stay(p, 0.44, 0.46, 0.48, 0.62), a = mix(48, 78, smooth(0, 0.42, p) * (1 - smooth(0.86, 1, p)));
    at(x, a, 52, 62, 62, () => fish(x, page, Math.min(p, 0.44) * TAU * 8, 'bars'));
    corners(x, 75, 52, mix(66, 52, t), mix(46, 36, t), 12);
    x.globalAlpha = flash; x.beginPath(); x.rect(75 - 52, 52 - 36, 104, 72); x.fill(); x.globalAlpha = 1;
  },
  stock(x, p, _ink, page) {
    const t = smooth(0.12, 0.62, p), a = mix(22, 98, t), b = 40 - 40 * Math.sin(t * Math.PI) + 34 * t;
    glass(x, p, 62, 40, 142, 98);
    at(x, 122, 84, -20, 20, () => fish(x, page, p * TAU * 8));
    at(x, a, b, 14 * (1 - smooth(0.92, 1, p)), 14, () => shell(x, page, p), 0.5 * Math.sin(t * TAU));
    at(x, 22, 40, 14 * smooth(0.9, 1, p), 14 * smooth(0.9, 1, p), () => shell(x, page, p));
    x.globalAlpha = stay(p, 0.5, 0.55, 0.6, 0.76);
    for (const k of [-1, 1]) line(x, 3, [98 + k * 14, 48], [98 + k * 21, 36]);
    x.globalAlpha = 1;
  },
  birth(x, p, _ink, page) {
    const t = smooth(0.42, 0.56, p) * (1 - smooth(0.92, 1, p)), n = [21, 7, 19, 69];
    x.font = "850 40px Anybody, system-ui, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.save(); x.globalAlpha = 1 - t; x.translate(75, 54); x.scale(1 - 0.7 * t, 1 - 0.7 * t);
    n.forEach((v, i) => { const spin = p < 0.4 ? Math.floor((1 - smooth(0, 0.12 + i * 0.07, p)) * 14) : 0; x.fillText(String((v + spin * 7) % (i ? 100 : 31)).padStart(2, '0'), -52.5 + i * 35, 0, 34); });
    x.restore();
    at(x, 72, 52, 36 * t, 36 * t, () => shell(x, page, p, t));
  },
};
/** Where each one waits its turn: the moment that says most. */
export const POSE: Partial<Record<Trial | 'birth', number>> = { carry: 0.12, kin: 0.15, turn: 0.02, near: 0.3, touch: 0.24, another: 0.13, cross: 0.12, lens: 0.36, record: 0.7, tank: 0.45, others: 0.2, feed: 0.4, eyes: 0.1, dusk: 0.2, shelf: 0.55, sound: 0.1, tour: 0.62, night: 0.25, link: 0.42, bare: 0.02, photo: 0.36, stock: 0.34, birth: 0.4, micro: 0.05 };

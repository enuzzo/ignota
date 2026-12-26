import { HEAD_SWING, WAVE_END } from '../aquarium/gaits';

/** Flat drawing for the story page: one ink on a sheet, on plain canvases. */
export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export type Point = [x: number, y: number];
export type Pen = CanvasRenderingContext2D;

export interface Wave { onset: number; lag: number; displacement: number }
/** Where a station of the body stands aside, in body lengths: the wave of the fish in the tanks (swimVertex.ts), on the CPU. */
export function aside(s: number, phase: number, w: Wave): number {
  const beat = Math.cos(phase);
  return beat * 0.02 + beat * HEAD_SWING * (0.5 - s) + Math.cos(phase + (1 - s) * w.lag) * smooth(w.onset, WAVE_END, s) * w.displacement;
}

/** Half width of a slim fish seen from above, snout to tail stalk, as a share of its widest. */
const GIRTH = [0.16, 0.46, 0.68, 0.85, 0.96, 1, 0.96, 0.85, 0.67, 0.46, 0.29, 0.18, 0.11];
const breadth = (s: number) => {
  if (s > 0.93) return mix(0.11, 0.15, smooth(0.93, 1.1, s)) * Math.sqrt(1 - clamp((s - 0.98) / 0.22) ** 2);
  const k = clamp(s / 0.93) * 12, i = Math.min(11, Math.floor(k));
  return mix(GIRTH[i], GIRTH[i + 1], k - i);
};

export interface Fish { mid: Point[]; body: Point[]; oars: Point[][]; eyes: Point[] }
/** A fish from above as closed shapes in its own lengths: snout at the origin, tail towards +x. `n` stations. */
export function fishFrom(phase: number, wave: Wave, wide: number, n = 48): Fish {
  const mid: Point[] = [], left: Point[] = [], right: Point[] = [], last = Math.round(n * 1.2);
  // From above the tail fin is a blade: it only prolongs the body, a beat late.
  for (let i = 0; i <= last; i++) { const s = i / n; mid.push([s, aside(s, phase - Math.max(0, s - 0.9) ** 2 * 3, wave)]); }
  mid.forEach(([x, y], i) => {
    const a = mid[Math.max(0, i - 1)], b = mid[Math.min(last, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = breadth(i / n) * wide;
    const nx = (b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w;
    left.push([x - nx, y + ny]);
    right.push([x + nx, y - ny]);
  });
  const put = (s: number, pts: Point[]): Point[] => {
    const i = Math.round(s * n), p = mid[i], q = mid[Math.max(0, i - Math.max(1, Math.round(n / 16)))], a = Math.atan2(p[1] - q[1], p[0] - q[0]);
    return pts.map(([x, y]) => [p[0] + x * Math.cos(a) - y * Math.sin(a), p[1] + x * Math.sin(a) + y * Math.cos(a)]);
  };
  const open = 0.5 + 0.5 * Math.sin(phase * 0.5), w = wide;
  const oar = (k: number) => put(0.31, [[-0.012, k * w * 0.8], [0.02, k * (w + 0.012 + 0.016 * open)], [0.07, k * (w + 0.026 + 0.034 * open)], [0.112, k * (w + 0.02 + 0.04 * open)], [0.1, k * (w + 0.006 + 0.024 * open)], [0.05, k * w * 0.84]]);
  return { mid, body: [...left, ...right.reverse()], oars: [oar(1), oar(-1)], eyes: [1, -1].map((k) => put(0.125, [[-0.012, k * w * breadth(0.125) * 0.66]])[0]) };
}

/** A soft closed curve through the points. */
export function blob(x: Pen, p: Point[]) {
  const n = p.length, half = (i: number): Point => { const a = p[i % n], b = p[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  x.beginPath();
  x.moveTo(...half(0));
  for (let i = 1; i <= n; i++) x.quadraticCurveTo(...p[i % n], ...half(i));
  x.closePath();
}

/** A canvas that draws only while it is in sight, at the size it has on the page. */
export function canvas(el: HTMLCanvasElement, draw: (x: Pen, w: number, h: number, dt: number) => void) {
  const x = el.getContext('2d')!;
  let on = false, last = 0, w = 0, h = 0;
  const paint = (dt: number) => { x.clearRect(0, 0, w, h); if (w && h) draw(x, w, h, dt); };
  const size = () => {
    const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    w = r.width; h = r.height;
    el.width = Math.round(w * d); el.height = Math.round(h * d);
    x.setTransform(d, 0, 0, d, 0, 0);
  };
  const loop = (t: number) => { if (!on) return; paint(Math.min(0.05, (t - last) / 1000)); last = t; requestAnimationFrame(loop); };
  new ResizeObserver(() => { size(); paint(0); }).observe(el);
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) { last = performance.now(); requestAnimationFrame(loop); } }).observe(el);
  size();
  return { again: () => paint(0) };
}

/**
 * A drag along an element, 0 to 1 across and down. A finger that goes up or down scrolls the page and changes nothing here:
 * it has to go sideways first, or to touch and leave.
 */
export function drag(el: HTMLElement, move: (x: number, y: number) => void) {
  el.style.touchAction = 'pan-y pinch-zoom';
  let from: PointerEvent | null = null, on = false;
  const at = (e: PointerEvent) => { const r = el.getBoundingClientRect(); move(clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)); };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; from = e; on = e.pointerType === 'mouse'; el.setPointerCapture(e.pointerId); if (on) at(e); });
  el.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.pointerId) return;
    const dx = Math.abs(e.clientX - from.clientX);
    if (!on && dx > 7 && dx > Math.abs(e.clientY - from.clientY)) on = true;
    if (on) at(e);
  });
  el.addEventListener('pointerup', (e) => { if (from && !on) at(e); from = null; });
  el.addEventListener('pointercancel', () => { from = null; });
}

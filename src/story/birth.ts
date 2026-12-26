import data from './birth.json';
import { bare, placed, type Ring } from './coil';
import { clamp, smooth, still, type Pen } from './flat';
import { stills, whole } from './stills';

/**
 * The birth of a shell, in five drawings one under the other, all in the same place: a point, a line, the rings, the body, the
 * skin. Each draws itself as it comes up the window and is whole by the time it is in the middle, so that ordinary scrolling
 * tells the story. The rings were measured on the real shell (tools/story-stills.mjs), and its clay and its skin are uncovered
 * along them in the order in which they grew. Nothing here needs the engine.
 */
const RINGS: Ring[] = (data as number[][]).map(([born, x, y, ...points]) => ({ born: born / 1000, x: x / 1000, y: y / 1000, points: points.map((v, i) => (i % 3 === 2 ? v : v / 1000)) }));
type Spot = [x: number, y: number];
/** What lies between a ring and the next, as one closed outline a little larger than both. */
const LINKS = RINGS.slice(1).map((ring, i) => {
  const all: Spot[] = [];
  for (const r of [RINGS[i], ring]) for (let j = 0; j < r.points.length; j += 3) all.push([r.points[j], r.points[j + 1]]);
  all.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Spot[]) => {
    const out: Spot[] = [];
    for (const p of list) {
      while (out.length > 1) { const [a, b] = out.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; out.pop(); }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  const hull = [...half(all), ...half(all.reverse())], mx = hull.reduce((s, p) => s + p[0], 0) / hull.length, my = hull.reduce((s, p) => s + p[1], 0) / hull.length;
  return hull.map(([x, y]): Spot => { const d = Math.hypot(x - mx, y - my) || 1; return [x + (x - mx) / d * 0.008, y + (y - my) / d * 0.008]; });
});
const MOUTH = RINGS[RINGS.length - 1];
/** The shell takes most of the way, and the soft animal comes out of it in the rest. */
const SHELLED = 0.74;

/** One of the two pictures, as far as the body has come. */
function uncovered(x: Pen, img: HTMLImageElement, name: string, cx: number, cy: number, r: number, p: number) {
  const [l, t, right, b] = stills[name].box!;
  x.save();
  x.translate(cx, cy);
  x.scale(r, r);
  if (p < 1) {
    x.beginPath();
    const upto = Math.ceil(p / SHELLED * LINKS.length);
    for (const link of LINKS.slice(0, upto)) { link.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); }
    const soft = smooth(SHELLED - 0.02, 1, p) * 0.75;
    if (soft > 0) { x.moveTo(MOUTH.x + soft, MOUTH.y); x.arc(MOUTH.x, MOUTH.y, soft, 0, Math.PI * 2); }
    x.clip();
  }
  x.drawImage(img, l, t, right - l, b - t);
  x.restore();
}

export function birth(steps: HTMLElement[], ink: () => string) {
  const small = matchMedia('(max-width: 760px)');
  const acts = steps.map((el, k) => {
    const canvas = el.querySelector('canvas')!, pen = canvas.getContext('2d')!, stand = el.querySelector<HTMLElement>('.stand')!;
    const img = (name: string) => el.querySelector<HTMLImageElement>(`[data-still=${name}] img`);
    const act = { near: false, was: -1, draw };
    let w = 0, h = 0, d = 1, rings: Ring[] = [], cx = 0, cy = 0, r = 0;
    function size() {
      const box = canvas.getBoundingClientRect(), s = stand.getBoundingClientRect();
      d = Math.min(2, devicePixelRatio || 1);
      w = box.width; h = box.height; r = s.width / 2; cx = s.left + r - box.left; cy = s.top + r - box.top;
      canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      rings = placed(RINGS, cx, cy, r);
      act.was = -1;
    }
    function draw() {
      const box = stand.getBoundingClientRect(), middle = box.top + box.height / 2;
      // From the foot of the window to a little under its middle.
      const p = still ? 1 : clamp((innerHeight * 0.98 - middle) / (innerHeight * 0.42));
      if (p === act.was && k) return;
      act.was = p;
      pen.setTransform(d, 0, 0, d, 0, 0);
      pen.clearRect(0, 0, w, h);
      pen.strokeStyle = pen.fillStyle = ink();
      const slim = small.matches ? 0.6 : 1;
      if (k === 0) bare(pen, rings, slim, 0, 0, 0, 1);
      if (k === 1) bare(pen, rings, slim, p, 0, 0, 1 - smooth(0.9, 1, p));
      if (k === 2) bare(pen, rings, slim, 1, p);
      if (k < 3) return;
      const clay = img('clay'), skin = img('skin');
      if (k === 3) {
        const there = whole(clay);
        if (!there || p < SHELLED) bare(pen, rings, slim, 1, 1, there ? p / SHELLED : 0);
        if (there) uncovered(pen, clay!, 'clay', cx, cy, r, p);
      } else {
        if (whole(clay) && p < 1) uncovered(pen, clay!, 'clay', cx, cy, r, 1);
        if (whole(skin)) uncovered(pen, skin!, 'skin', cx, cy, r, p); else if (!whole(clay)) bare(pen, rings, slim, 1, 1);
      }
    }
    new ResizeObserver(() => { size(); draw(); }).observe(canvas);
    new IntersectionObserver(([e]) => { act.near = e.isIntersecting; if (act.near) { act.was = -1; ask(); } }, { rootMargin: '10% 0px' }).observe(canvas);
    for (const i of el.querySelectorAll('img')) i.addEventListener('load', () => { act.was = -1; ask(); });
    size();
    return act;
  });
  let asked = 0;
  function ask() {
    if (asked) return;
    asked = requestAnimationFrame(() => {
      asked = 0;
      for (const a of acts) if (a.near) a.draw();
      // The point is alive from the first moment.
      if (acts[0].near && !still) ask();
    });
  }
  addEventListener('scroll', ask, { passive: true });
  ask();
}

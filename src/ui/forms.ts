import { drawer } from './drawer';
import { glyph } from './icons';
import { shade } from './inks';
import { items, tile, tr, type Item, type World } from './worlds';

/**
 * A family in the drawer is not one animal: it is a way of growing, and no two of its children are alike. So its tile
 * is no photograph but a drawing in the hand of the loader, lines of equal distance, that turns from one specimen into
 * the next. Five reliefs of each family were taken by tools/forms.mjs; the lines are drawn here, on the relief as it is
 * at that moment, and so the body itself changes and not only its picture.
 * Touched when it is the present one, it draws another specimen of the same family: the die in its corner says so.
 */
const W = 160, H = 120, still = matchMedia('(prefers-reduced-motion: reduce)');
/** The heights that get a line, from the outline to what comes closest to the lens. */
const levels = [0.1, 0.3, 0.41, 0.51, 0.6, 0.69, 0.78, 0.87, 0.95];
const shelf = import.meta.env.BASE_URL + 'wall/form-';

async function reliefs(id: string) {
  const image = new Image();
  image.src = shelf + id + '.webp';
  await image.decode();
  const paper = document.createElement('canvas'), n = Math.round(image.naturalHeight / H);
  paper.width = W;
  paper.height = n * H;
  const c = paper.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(image, 0, 0);
  const { data } = c.getImageData(0, 0, W, n * H);
  return Array.from({ length: n }, (_, k) => Float32Array.from({ length: W * H }, (_, i) => data[4 * (k * W * H + i)] / 255));
}

/** Draws the lines of a relief: every cell of the paper that a height passes through gives a short stroke of it. */
function contour(canvas: HTMLCanvasElement, field: Float32Array) {
  const ratio = Math.min(2, devicePixelRatio), w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const c = canvas.getContext('2d')!, s = Math.min(w / W, h / H), left = (w - W * s) / 2, top = (h - H * s) / 2;
  // A large drawing has a thicker pen, but not in proportion.
  const bold = ratio * Math.max(1, Math.sqrt(canvas.clientWidth / 150));
  const paths = levels.map(() => new Path2D());
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const i = y * W + x, a = field[i], b = field[i + 1], d = field[i + W], e = field[i + W + 1];
    const low = Math.min(a, b, d, e), high = Math.max(a, b, d, e);
    if (high < levels[0] || low === high) continue;
    for (let k = 0; k < levels.length; k++) {
      const v = levels[k];
      if (v <= low) continue;
      if (v > high) break;
      // Where the height crosses the four sides of the cell: above, right, below, left.
      const p: number[] = [];
      if (a < v !== b < v) p.push(x + (v - a) / (b - a), y);
      if (b < v !== e < v) p.push(x + 1, y + (v - b) / (e - b));
      if (d < v !== e < v) p.push(x + (v - d) / (e - d), y + 1);
      if (a < v !== d < v) p.push(x, y + (v - a) / (d - a));
      for (let q = 0; q + 3 < p.length; q += 4) {
        paths[k].moveTo(left + (p[q] + 0.5) * s, top + (p[q + 1] + 0.5) * s);
        paths[k].lineTo(left + (p[q + 2] + 0.5) * s, top + (p[q + 3] + 0.5) * s);
      }
    }
  }
  c.clearRect(0, 0, w, h);
  c.lineCap = 'round';
  paths.forEach((path, k) => {
    // The ink itself in front, nearer the page behind.
    const away = 1 - k / (levels.length - 1);
    c.strokeStyle = shade(0.42 * away);
    c.globalAlpha = k ? 0.95 - 0.25 * away : 1;
    c.lineWidth = bold * (k ? 0.8 : 1.25);
    c.stroke(path);
  });
}

class Form {
  private maps?: Float32Array[];
  private at = 0;
  private turning = 0;
  seen = false;
  /** `photograph` stands in for a family that has not been drawn yet. One that is `free` does not live in the drawer. */
  constructor(readonly canvas: HTMLCanvasElement, private load: () => Promise<Float32Array[]>, private photograph?: Element, readonly free = false) {}
  async show() {
    if (!this.maps) {
      this.maps = await this.load().catch(() => undefined);
      if (!this.maps && this.photograph) this.canvas.replaceWith(this.photograph);
      // The first to be seen is not always the same one either.
      if (this.maps) this.at = Math.floor(Math.random() * this.maps.length);
    }
    if (this.maps && !this.turning) contour(this.canvas, this.maps[this.at]);
  }
  /** Turns into another specimen. The change passes over the paper from one side to the other. */
  turn(ms = 1300) {
    const { maps } = this;
    if (!maps) return;
    const from = this.turning ? this.now : maps[this.at], to = maps[(this.at = (this.at + 1 + Math.floor(Math.random() * (maps.length - 1))) % maps.length)];
    if (still.matches) return contour(this.canvas, to);
    cancelAnimationFrame(this.turning);
    const now = new Float32Array(W * H), start = performance.now();
    this.now = now;
    let odd = false;
    const step = (time: number) => {
      const t = Math.min(1, (time - start) / ms);
      this.turning = t < 1 ? requestAnimationFrame(step) : 0;
      // Every other frame is enough for a drawing this small.
      if ((odd = !odd) && t < 1) return;
      for (let x = 0; x < W; x++) {
        const u = Math.max(0, Math.min(1, t * 1.6 - (0.6 * x) / W)), e = u * u * (3 - 2 * u);
        for (let i = x; i < W * H; i += W) now[i] = from[i] + (to[i] - from[i]) * e;
      }
      contour(this.canvas, now);
    };
    this.turning = requestAnimationFrame(step);
  }
  private now = new Float32Array(0);
}

const forms = new Set<Form>();
/** One at a time, among those in view: the row is alive, and never restless. */
let clock = 0;
function live() {
  clock ||= window.setInterval(() => {
    for (const f of forms) if (!f.canvas.isConnected) forms.delete(f);
    const free = document.body.classList.contains('choosing');
    if (document.hidden || (drawer.shut && !free) || still.matches) return;
    const seen = [...forms].filter((f) => f.seen && f.free === free);
    seen[Math.floor(Math.random() * seen.length)]?.turn();
  }, 1700);
}

let rolling: HTMLElement | undefined;
addEventListener('arrived', () => rolling?.classList.remove('cast'));

/** A family one can touch, and touch again. */
export function form(item: Item, go: (item: Item) => void) {
  const b = tile(item, (i) => {
    shape.turn(700);
    // Its die rolls until the animal is there (main.ts `change`).
    rolling?.classList.remove('cast');
    (rolling = b).classList.add('cast');
    go(i);
  });
  b.classList.add('form');
  const canvas = document.createElement('canvas'), photograph = b.querySelector('img')!, shape = new Form(canvas, () => reliefs(item.id), photograph);
  photograph.replaceWith(canvas);
  b.insertAdjacentHTML('beforeend', `<i>${glyph('dice')}</i>`);
  watch(shape);
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') shape.turn(900); });
  return b;
}
/** Draws it while it is in view, in the inks and at the size of the moment. */
function watch(shape: Form) {
  const { canvas } = shape;
  forms.add(shape);
  new IntersectionObserver(([e]) => { if ((shape.seen = e.isIntersecting)) void shape.show(); }).observe(canvas);
  new ResizeObserver(() => { if (shape.seen) void shape.show(); }).observe(canvas);
  window.addEventListener('inks', () => { if (shape.seen) void shape.show(); });
  live();
}
/** A whole world in one drawing: five of its families, one becoming the other. */
export function many(canvas: HTMLCanvasElement, world: World) {
  const kin = items.filter((i) => i.world === world).sort(() => Math.random() - 0.5).slice(0, 5);
  const shape = new Form(canvas, () => Promise.all(kin.map(async ({ id }) => (await reliefs(id))[0])), undefined, true);
  watch(shape);
}
/** What a touch does depends on whether the family is already on the screen. */
export const another = (name: string) => tr('Another ' + name, 'Un altro esemplare di ' + name);

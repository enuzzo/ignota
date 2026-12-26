import type { Story } from '../main';
import type { Coil } from './coil';
import { sheetFor, type Sheet } from './colours';
import { still } from './flat';

/**
 * The one living animal of the page. It is the real engine in a frame (`?cutout`, render/cutout.ts; `presenter` in main.ts), and it
 * is a guest: every chapter is whole without it. It comes after the stills, in the background; it takes the place of the still of
 * the chapter on the screen, in the same pose at the same size, once it is ready and the page is at rest; and if it fails, is lost
 * or is too slow for the device, the stills are simply still there.
 *
 * WebKit gives a frame outside the window one animation frame every ten seconds (Chrome does not), and a load that waits for frames
 * then never ends: that is how this page never finished on some tablets. So until the frame has a place it is kept invisible in the
 * corner of the window, never below the page.
 */
export type Born = NonNullable<Awaited<ReturnType<Story['grow']>>>;
interface Circle { x: number; y: number; r: number }
export interface Stage {
  /** The chapter, as tall as the window or more. It gets the class `alive` while the animal stands in it. */
  el: HTMLElement;
  /** The circle the animal fills. Without one it has the whole of `el`, with its photograph. */
  stand?: HTMLElement;
  /** There, the circle it keeps to, in a frame of this size. */
  circle?(w: number, h: number): Circle | undefined;
  seed(): number;
  coil?(): Coil | undefined;
  /** The animal is there, not yet seen. */
  born?(born: Born, sheet: Sheet): void;
  /** It has taken over from the still. */
  alive?(): void;
  /** It goes elsewhere. */
  gone?(): void;
}

/** Height of the frame in radii of the circle: the same as in tools/story-stills.mjs, so that still and animal agree. */
const FRAME = 1.9;
/** How long the engine may take, and how few frames a second are too few to be a living thing. */
const PATIENCE = 40000, TIRED = 14;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function engine(host: HTMLElement, address: (seed: number) => string, told: { live(): void; dead(): void; colours(sheet: Sheet, stage: Stage): void }) {
  let frame: HTMLIFrameElement | null = null, live: Story | null = null, dead = false, seat: Stage | null = null, key = '', asked = 0, losses = 0, watched = false, size = '';
  const keyOf = (s: Stage) => [s.seed(), ...Object.values(s.coil?.() ?? {})].join();
  type Inside = Window & { __ignota?: { story?: Story } };
  const inside = () => frame?.contentWindow as Inside | null | undefined;
  /** The engine once it is there, nothing while it is coming, false if it never will. A frame that could not load holds a page of the browser's own, which may not be looked into. */
  function found(): Story | undefined | false {
    try {
      const page = frame?.contentDocument;
      return inside()?.__ignota?.story ?? (!page || page.querySelector('#genesis.failed, body[data-error]') ? false : undefined);
    } catch { return false; }
  }

  /** Where the frame stands on the page, never upright (the lens would frame the animal otherwise), and the circle inside it. */
  function place(stage: Stage) {
    const from = host.getBoundingClientRect(), box = (stage.stand ?? stage.el).getBoundingClientRect();
    let w = Math.round(box.width), h = Math.round(box.height), x = box.left, y = box.top, circle = stage.circle?.(w, h);
    if (stage.stand) {
      const r = box.width / 2;
      h = Math.round(r * FRAME);
      w = Math.max(h + 2, Math.min(Math.round(h * 1.5), host.clientWidth));
      x = box.left + r - w / 2; y = box.top + r - h / 2;
      circle = { x: w / 2, y: h / 2, r };
    }
    const now = `${w} ${h}`, changed = now !== size;
    size = now;
    Object.assign(frame!.style, { position: 'absolute', left: `${x - from.left}px`, top: `${y - from.top}px`, width: `${w}px`, height: `${h}px` });
    return { circle, changed };
  }
  /** Two frames drawn in there, or a moment if it draws none. */
  const drawn = () => new Promise<void>((done) => {
    const w = inside();
    setTimeout(done, 700);
    w?.requestAnimationFrame(() => w.requestAnimationFrame(() => done()));
  });

  function clear() {
    if (seat) { seat.el.classList.remove('alive'); seat.gone?.(); }
    frame?.classList.remove('here');
    seat = null;
    key = '';
  }
  function stop() {
    asked++;
    clear();
    frame?.remove();
    frame = live = null;
    size = '';
  }
  function fail() { if (dead) return; dead = true; stop(); told.dead(); }

  function start(seed: number) {
    if (frame || dead) return;
    const mine = frame = document.createElement('iframe'), since = performance.now();
    mine.id = 'engine';
    mine.tabIndex = -1;
    mine.title = '';
    mine.setAttribute('aria-hidden', 'true');
    mine.src = address(seed);
    // WebKit tells nobody of a wheel turned over a frame that does not listen, not even the page around it (settle.ts).
    mine.onload = () => { try { inside()?.addEventListener('wheel', () => {}, { passive: true }); } catch { /* It could not load. */ } };
    host.append(mine);
    (function look() {
      if (frame !== mine) return;
      const story = found();
      if (!story) {
        if (story === false || performance.now() - since > PATIENCE) fail(); else setTimeout(look, 90);
        return;
      }
      live = story;
      story.lost(() => {
        // A tablet short of memory takes it back. Once is bad luck, twice is a rule.
        stop();
        if (++losses > 1) { dead = true; told.dead(); } else setTimeout(() => start(seed), 1500);
      });
      told.live();
    })();
  }

  /** Counts its frames for a while: an animal that moves in jerks is worse than its photograph. */
  async function watch() {
    if (watched) return;
    watched = true;
    await wait(5000);
    const w = inside(), stage = seat;
    if (!w || !stage) { watched = false; return; }
    let n = 0, on = true;
    const t0 = performance.now(), count = () => { if (on) { n++; w.requestAnimationFrame(count); } };
    w.requestAnimationFrame(count);
    await wait(4000);
    on = false;
    // Only if it was there and looked at all the time.
    if (seat !== stage || frame?.contentWindow !== w || document.hidden || !seen(stage)) { watched = false; return; }
    if (n / (performance.now() - t0) * 1000 < TIRED) fail();
  }
  const seen = (s: Stage) => { const r = s.el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };

  return {
    start, stop, clear,
    get live() { return live; },
    get dead() { return dead; },
    get seat() { return seat; },
    get frame() { return frame; },
    /** Whether the animal of this chapter is the one it should be now. */
    stands: (s: Stage) => seat === s && key === keyOf(s),
    /** The animal of a chapter comes: the one before goes, the new one is built behind the still, and takes over from it. */
    async show(stage: Stage, coming?: () => void) {
      if (!live || (seat === stage && key === keyOf(stage))) return;
      const mine = ++asked, seed = stage.seed(), moving = !!frame?.classList.contains('here');
      clear();
      seat = stage;
      key = keyOf(stage);
      if (moving && !still) await wait(180);
      if (mine !== asked || !live) return;
      const { circle, changed } = place(stage), w = inside()!;
      live.rest(false);
      if (changed) { await new Promise<void>((done) => { w.addEventListener('resize', () => done(), { once: true }); setTimeout(done, 400); }); if (mine !== asked || !live) return; }
      live.stand(circle);
      live.open(stage.stand ? 0 : 9);
      live.porthole(!stage.stand && !!live.lands(seed));
      let born = await live.grow(seed);
      const coil = stage.coil?.();
      if (born && coil && mine === asked && live) born = await live.grow(seed, coil);
      if (!born || mine !== asked || !live) return;
      const sheet = sheetFor(born.coat, seed);
      live.sheet(sheet.page, sheet.ink);
      told.colours(sheet, stage);
      stage.born?.(born, sheet);
      coming?.();
      await drawn();
      if (mine !== asked) return;
      frame!.classList.add('here');
      await wait(still ? 0 : 320);
      if (mine !== asked) return;
      stage.el.classList.add('alive');
      live.go();
      stage.alive?.();
      void watch();
    },
    /** The same animal with another shell, in its place. */
    async coil(stage: Stage) {
      if (!live || seat !== stage) return false;
      const mine = ++asked;
      key = keyOf(stage);
      return !!(await live.grow(stage.seed(), stage.coil?.())) && mine === asked;
    },
    /** The page changed its shape: the animal keeps its circle. */
    again() {
      if (!live || !seat || !frame) return;
      const { circle, changed } = place(seat), w = inside(), put = () => live?.stand(circle);
      if (changed) w?.addEventListener('resize', put, { once: true }); else put();
    },
    /** Out of sight it stops drawing. */
    sight() { live?.rest(!seat || !seen(seat)); },
  };
}

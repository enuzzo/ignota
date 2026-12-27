import { still } from './flat';

/**
 * The page scrolls like any other. When it comes to rest near the top of a chapter, it settles there; the next scroll lets go at
 * once, however small it is. Only ever towards where the visitor was going, or back over what they just overshot. When the window
 * changes its width (a tablet is turned) the page stays at the point of the chapter where it was.
 *
 * Two ways that need no script were tried first and measured (docs/DECISIONS.md). `scroll-snap-type: y proximity`: Chrome pulls a
 * page back to the chapter it is leaving for any wheel step under a third of the screen, and Safari does not snap at all under a
 * wheel. `scrollTo` with `behavior: 'smooth'`: Chrome goes on to the end whatever the wheel says.
 */
const AHEAD = 0.24, BEHIND = 0.13, REST = 130, GLIDE = 460;

export function settle(stops: HTMLElement[]) {
  let timer = 0, frame = 0, finger = false, last = scrollY, aim = NaN, wide = innerWidth, tall = innerHeight, turned = false;
  let place: { stop: HTMLElement; through: number } | null = null;
  const halt = () => { cancelAnimationFrame(frame); frame = 0; };
  const topOf = (e: HTMLElement) => Math.min(e.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight);

  /** Which chapter the page stands in, and how far through it. */
  function note() {
    const at = stops.filter((e) => e.getBoundingClientRect().top <= innerHeight * 0.1).pop() ?? stops[0], box = at.getBoundingClientRect();
    place = { stop: at, through: Math.max(0, -box.top / box.height) };
    wide = innerWidth;
  }
  function back() {
    if (place) scrollTo(0, topOf(place.stop) + place.through * place.stop.offsetHeight);
    last = scrollY;
    aim = NaN;
  }

  function glide(to: number) {
    const from = scrollY, t0 = performance.now();
    let at = from;
    aim = to;
    (function step() {
      // Off the stretch covered so far: somebody else moved the page, and it is theirs. On that stretch it is an echo: Safari on an
      // iPhone tells a position a frame or two after it was asked for.
      if (scrollY < Math.min(from, at) - 3 || scrollY > Math.max(from, at) + 3) { frame = 0; return; }
      const t = Math.min(1, (performance.now() - t0) / GLIDE);
      at = from + (to - from) * (1 - (1 - t) ** 3);
      scrollTo(0, at);
      frame = t < 1 ? requestAnimationFrame(step) : 0;
    })();
  }
  function rest() {
    if (finger || frame || document.hidden || (window.visualViewport?.scale ?? 1) > 1.01) return;
    if (turned) { turned = false; back(); wide = innerWidth; tall = innerHeight; return; }
    // `aim` is where it was settling: if somebody stopped it on its way, it does not try there again until it is scrolled anew.
    const y = scrollY, way = Math.sign(y - last), from = last, refused = aim;
    // Safari's bar shrinks under the first small scroll and takes its share of it: the page ends a little short of where it stood.
    const bar = Math.abs(innerHeight - tall);
    last = y;
    aim = NaN;
    tall = innerHeight;
    note();
    if (still || !way || Math.abs(y - refused) < 2) return;
    let to = NaN;
    for (const e of stops) {
      const top = topOf(e), d = top - y;
      // Not the one that is being left: it has to lie ahead of where the page last stood. Chapters begin at fractions of a pixel.
      if (Math.abs(d) < 1 || ((top - from) * way < 2 && Math.abs(d) >= bar) || Math.abs(top - refused) < 2) continue;
      if (Math.abs(d) < innerHeight * (d * way > 0 ? AHEAD : BEHIND) && !(Math.abs(d) >= Math.abs(to - y))) to = top;
    }
    if (!Number.isNaN(to)) glide(to);
  }
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(rest, REST); };
  addEventListener('scroll', soon, { passive: true });
  const up = (e: TouchEvent) => { finger = e.touches.length > 0; soon(); };
  addEventListener('touchstart', () => { finger = true; turned = false; halt(); }, { passive: true });
  addEventListener('touchend', up, { passive: true });
  // Chrome takes the finger over as soon as the page scrolls, and says nothing more of it until the page has stopped.
  addEventListener('scrollend', () => { if (!frame) finger = false; soon(); });
  if (!('onscrollend' in window)) addEventListener('touchcancel', up, { passive: true });
  for (const hand of ['wheel', 'keydown', 'pointerdown'] as const) addEventListener(hand, () => { turned = false; halt(); }, { passive: true });
  addEventListener('resize', () => { if (innerWidth === wide) return; halt(); turned = true; back(); soon(); });
  note();
  /** The page was taken somewhere by a link. */
  return { here() { halt(); last = scrollY; aim = NaN; note(); } };
}

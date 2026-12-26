import { still } from './flat';

/**
 * The page scrolls like any other. When it comes to rest near the top of a chapter, it settles there; the next scroll lets go at
 * once, however small it is. Only ever towards where the visitor was going, or back over what they just overshot.
 *
 * Two ways that need no script were tried first and measured (docs/DECISIONS.md). `scroll-snap-type: y proximity`: Chrome pulls a
 * page back to the chapter it is leaving for any wheel step under a third of the screen, and Safari does not snap at all under a
 * wheel. `scrollTo` with `behavior: 'smooth'`: Chrome goes on to the end whatever the wheel says.
 */
const AHEAD = 0.24, BEHIND = 0.13, REST = 130, GLIDE = 460;

export function settle(stops: HTMLElement[]) {
  let timer = 0, frame = 0, finger = false, last = scrollY, aim = NaN;
  const halt = () => { cancelAnimationFrame(frame); frame = 0; };
  const topOf = (e: HTMLElement) => Math.min(e.getBoundingClientRect().top + scrollY, document.documentElement.scrollHeight - innerHeight);

  function glide(to: number) {
    const from = scrollY, t0 = performance.now();
    let at = from;
    aim = to;
    (function step() {
      // Somebody else moved the page: it is theirs.
      if (Math.abs(scrollY - at) > 3) { frame = 0; return; }
      const t = Math.min(1, (performance.now() - t0) / GLIDE);
      scrollTo(0, from + (to - from) * (1 - (1 - t) ** 3));
      at = scrollY;
      frame = t < 1 ? requestAnimationFrame(step) : 0;
    })();
  }
  function rest() {
    if (finger || frame || document.hidden || (window.visualViewport?.scale ?? 1) > 1.01) return;
    // `aim` is where it was settling: if somebody stopped it on its way, it does not try there again until it is scrolled anew.
    const y = scrollY, way = Math.sign(y - last), from = last, refused = aim;
    last = y;
    aim = NaN;
    if (still || !way || Math.abs(y - refused) < 2) return;
    let to = NaN;
    for (const e of stops) {
      const top = topOf(e), d = top - y;
      // Not the one that is being left: it has to lie ahead of where the page last stood. Chapters begin at fractions of a pixel.
      if (Math.abs(d) < 1 || (top - from) * way < 2 || Math.abs(top - refused) < 2) continue;
      if (Math.abs(d) < innerHeight * (d * way > 0 ? AHEAD : BEHIND) && !(Math.abs(d) >= Math.abs(to - y))) to = top;
    }
    if (!Number.isNaN(to)) glide(to);
  }
  const soon = () => { clearTimeout(timer); timer = window.setTimeout(rest, REST); };
  addEventListener('scroll', soon, { passive: true });
  const up = (e: TouchEvent) => { finger = e.touches.length > 0; soon(); };
  addEventListener('touchstart', () => { finger = true; halt(); }, { passive: true });
  addEventListener('touchend', up, { passive: true });
  // Chrome takes the finger over as soon as the page scrolls, and says nothing more of it until the page has stopped.
  addEventListener('scrollend', () => { if (!frame) finger = false; soon(); });
  if (!('onscrollend' in window)) addEventListener('touchcancel', up, { passive: true });
  for (const hand of ['wheel', 'keydown', 'pointerdown'] as const) addEventListener(hand, halt, { passive: true });
  /** The page was taken somewhere by a link. */
  return { here() { halt(); last = scrollY; aim = NaN; } };
}

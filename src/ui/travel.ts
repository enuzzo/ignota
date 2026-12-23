// Going from one place to another: a tank, a specimen, the book.
//
// A place is a page, and loading a page ends full screen: the browser gives it back only to a new gesture. So out
// of full screen a journey is an ordinary navigation. In full screen the page that holds it stays, and the next
// place opens in a frame behind the picture of the last one, which leaves when the new one is ready. The page keeps
// the address bar and the history. The first journey after full screen has ended goes back to an ordinary page.

type Page = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
type Place = Window & {
  /** Only on the page that holds the frame. */
  __travel?: (to: string, replace: boolean) => void;
  /** Stops a place and leaves its last picture. */
  __still?: () => Promise<void>;
};

// The tests in Node load the tanks without a window.
const here = globalThis as unknown as Place;
const framed = here.frameElement?.id === 'place';
const host = (framed ? here.parent : here) as Place;
const page = host.document as Page;
const tick = here.requestAnimationFrame?.bind(here);
const life = new AbortController();
const farewells: (() => void)[] = [];
let stopped = false;

/** What a place has to let go of when another one takes over in the same page. */
export const onLeave = (release: () => void) => void farewells.push(release);

export const canFill = () => Boolean(page.fullscreenEnabled || page.webkitFullscreenEnabled);
export const filled = () => Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);
/** Call it from a gesture. Refused, it rejects. */
export async function fill(on: boolean) {
  const root = page.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (!on) await (page.exitFullscreen ? page.exitFullscreen() : page.webkitExitFullscreen?.());
  else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
  else root.webkitRequestFullscreen?.();
}
export function onFill(change: () => void) {
  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) page.addEventListener(type, change, { signal: life.signal });
}

export function travel(to: string | URL, replace = false) {
  if (stopped) return;
  const url = new URL(to, location.href).href;
  if (filled()) (host.__travel ??= shell())(url, replace);
  else if (replace) host.location.replace(url);
  else host.location.assign(url);
}

async function still() {
  if (stopped) return;
  stopped = true;
  life.abort();
  for (const el of document.querySelectorAll<HTMLElement>('body > *, dialog')) el.inert = true;
  // Asked for after the place asked for its own, so it comes right after it has drawn: the picture is still there.
  if (!document.hidden) await new Promise(tick);
  window.requestAnimationFrame = () => 0;
  for (const type of ['resize', 'keydown', 'keyup', 'hashchange', 'pageshow', 'blur', 'focus'])
    window.addEventListener(type, (e) => e.stopImmediatePropagation(), true);
  const last = setTimeout(() => {});
  for (let id = 1; id <= Number(last); id++) clearTimeout(id);
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('#stage canvas')) {
    const picture = document.createElement('canvas');
    picture.width = canvas.width;
    picture.height = canvas.height;
    picture.className = canvas.className;
    picture.style.cssText = canvas.style.cssText + ';width:100%;height:100%';
    if (canvas.width && canvas.height) picture.getContext('2d')?.drawImage(canvas, 0, 0);
    canvas.replaceWith(picture);
  }
  for (const release of farewells) {
    try { release(); } catch { /* It was still being built. */ }
  }
}

/** Turns this page into the one that holds the frames. */
function shell() {
  let shown: HTMLIFrameElement | null = null, coming: HTMLIFrameElement | null = null, turn = 0;
  const base = (url: string) => url.split('#')[0];
  // Its own colour would hide a frame that lies behind the page.
  document.body.style.background = 'none';

  function leave(old: HTMLIFrameElement | null) {
    const parts = old ? [old] : ([...document.body.children].filter((el) => el !== coming && el.id !== 'place') as HTMLElement[]);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return Promise.allSettled(parts.map((el) => {
      const fade = el.animate({ opacity: 0 }, { duration: calm ? 0 : 420, easing: 'ease-in-out', fill: 'forwards' });
      return fade.finished.finally(() => el.remove());
    }));
  }

  async function open(url: string) {
    const mine = ++turn;
    coming?.remove();
    coming = null;
    await (shown ? (shown.contentWindow as Place).__still?.() : still());
    if (mine !== turn) return;
    const next = (coming = document.createElement('iframe'));
    next.id = 'place';
    next.allow = 'autoplay; clipboard-write; fullscreen; gamepad';
    next.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:-1';
    next.src = url;
    document.body.prepend(next);
    const start = performance.now();
    tick(function wait(now) {
      if (mine !== turn) return;
      const there = next.contentDocument;
      const loader = there?.getElementById('genesis');
      const ready = there && there.URL !== 'about:blank' && there.readyState !== 'loading' && (!loader || loader.matches('.ready, .failed'));
      if (!ready && now - start < 30000) return void tick(wait);
      // Behind the page the frame is seen but not touched.
      void leave(shown).then(() => (next.style.zIndex = '0'));
      shown = next;
      coming = null;
      if (there) document.title = there.title;
      next.contentWindow?.focus();
    });
  }

  window.addEventListener('popstate', () => {
    // Only the animal changed: the place knows what to do.
    const there = shown?.contentWindow;
    if (there && !coming && base(there.location.href) === base(location.href)) there.location.replace(location.href);
    else void open(location.href);
  });
  return (url: string, replace: boolean) => {
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
    void open(url);
  };
}

if (framed) {
  (window as Place).__still = still;
  // The address bar belongs to the page around.
  const note = history.replaceState.bind(history);
  history.replaceState = (state, unused, url) => {
    note(state, unused, url);
    if (!stopped) host.history.replaceState(null, '', location.href);
  };
  window.addEventListener('pagehide', () => life.abort());
}

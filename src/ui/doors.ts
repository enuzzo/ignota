import './doors.css';
import { drawer } from './drawer';
import { glyph } from './icons';
import { many } from './forms';
import { linesOf, sketch } from './lines';
import { sheetBefore } from './tongue';
import { pending, type Around } from './tries';
import { items, met, tr, worlds, type Item, type World } from './worlds';

/**
 * The way around, at the top of every screen: a door to the creatures and one to the tanks. Each opens on four cards: a
 * surprise, or one of its three kinds, drawn with the lines of the loader: a tank's as a group, a creature's as one large
 * drawing that becomes the next family, so that nobody takes it for one animal. A card goes somewhere at once; the photographs of that kind then wait in the drawer below. The third door is
 * the guide (guide.ts), which also greets whoever comes for the first time. Beside them, in its own outline, the page that tells
 * how a creature is made (how/): on a phone the bar has room only for its sign, and its words stand in both menus.
 */
const sides: Record<string, { name: string; kinds: World[] }> = {
  creatures: { name: tr('Creatures', 'Creature'), kinds: ['aquatic', 'terrestrial', 'micro'] },
  tanks: { name: tr('Tanks', 'Vasche'), kinds: ['fresh', 'sea', 'ignota'] },
};

/** The way to the story, by its name and its sign: a line that coils. */
export const made = (className: string, tag = 'b') =>
  `<a class="${className} made" href="${import.meta.env.BASE_URL}how/">${glyph('coil')}<${tag}>${tr('How it is made', 'Come è fatto')}</${tag}></a>`;

export function doors(go: (item: Item) => void, opening: () => void = () => {}) {
  const bar = document.createElement('nav'), menu = document.createElement('section'), shade = document.createElement('div');
  bar.id = 'doors';
  menu.id = 'menu';
  shade.id = 'shade';
  bar.className = menu.className = shade.className = 'chrome';
  bar.setAttribute('aria-label', 'Vita Ignota');
  menu.hidden = shade.hidden = true;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const buttons = new Map<string, HTMLButtonElement>();
  let here: Item | undefined, shown = '';

  /** One nobody has met yet, while there is one. */
  const draw = (kinds: World[]) => {
    const others = items.filter((i) => kinds.includes(i.world) && i.id !== here?.id), known = met(), fresh = others.filter((i) => !known.has(i.id));
    const from = fresh.length ? fresh : others;
    return from[Math.floor(Math.random() * from.length)];
  };
  const choose = (kinds: World[]) => {
    open('');
    go(draw(kinds));
  };
  function card(className: string, inside: string, act: () => void) {
    const b = document.createElement('button');
    b.className = 'card ' + className;
    b.innerHTML = inside;
    b.onclick = act;
    menu.append(b);
    return b;
  }
  const file = (kind: World, canvas: HTMLElement) =>
    `${import.meta.env.BASE_URL}wall/kind-${kind}${canvas.clientWidth > canvas.clientHeight * 1.7 ? '-wide' : ''}.bin`;
  function etch(ms: number) {
    menu.querySelectorAll<HTMLCanvasElement>('canvas:not(.one)').forEach((canvas, i) => {
      void linesOf(file(canvas.dataset.kind as World, canvas)).then((d) => sketch(canvas, d, ms && ms + i * 120), () => {});
    });
  }
  function open(side: string) {
    if (side) opening();
    shown = side;
    for (const [id, b] of buttons) b.setAttribute('aria-expanded', String(id === side));
    document.body.classList.toggle('choosing', !!side);
    menu.hidden = shade.hidden = !side;
    if (!side) return;
    const { name, kinds } = sides[side];
    menu.setAttribute('aria-label', name);
    menu.replaceChildren();
    card('any', `${glyph('dice')}<b>${tr('Surprise me', 'Sorprendimi')}</b>`, () => choose(kinds));
    for (const kind of kinds) {
      const count = items.filter((i) => i.world === kind).length;
      const b = card('kind', `<canvas data-kind="${kind}"></canvas><span><b>${worlds[kind]}</b><small>${count}</small></span>`, () => {
        drawer.open(true);
        choose([kind]);
      });
      b.dataset.world = kind;
      if (side === 'creatures') {
        const canvas = b.querySelector('canvas')!;
        canvas.className = 'one';
        many(canvas, kind);
      }
      if (kind === here?.world) b.setAttribute('aria-current', 'true');
    }
    menu.insertAdjacentHTML('beforeend', made('card'));
    etch(still.matches ? 0 : 900);
  }

  for (const [id, { name }] of Object.entries(sides)) {
    const b = document.createElement('button');
    b.className = 'door';
    b.dataset.side = id;
    b.innerHTML = `<span>${name}</span>${glyph('up')}`;
    b.setAttribute('aria-controls', menu.id);
    b.setAttribute('aria-expanded', 'false');
    b.onclick = () => {
      // Touched, not reached with the keyboard: Space goes back to the big button.
      if (!b.matches(':focus-visible')) b.blur();
      open(shown === id ? '' : id);
    };
    bar.append(b);
    buttons.set(id, b);
  }
  const around: Around = { here: () => here, go, draw };
  const ask = document.createElement('button');
  ask.className = 'door ask';
  ask.innerHTML = `<i>${glyph('help')}</i><span>${tr('Guide', 'Guida')}</span>`;
  ask.setAttribute('aria-label', tr('Guide', 'Guida'));
  ask.onclick = () => {
    if (!ask.matches(':focus-visible')) ask.blur();
    open('');
    opening();
    void import('./guide').then((m) => m.guide(around));
  };
  bar.append(ask);
  bar.insertAdjacentHTML('beforeend', made('door', 'span'));
  document.body.append(bar, menu, shade);
  // Once the picture is up: what a tip asked for on the page before, or a welcome. A robot needs none, unless it asks.
  const query = new URLSearchParams(location.search);
  let looked = 0;
  // Not in the frame of the story, where the animal stands alone.
  if (!document.documentElement.classList.contains('cutout')) (function arrived() {
    const loader = document.getElementById('genesis');
    // An old link may name a family that is no longer on any shelf: it has a picture and no place.
    if ((loader && !loader.matches('.ready, .failed')) || (!here && ++looked < 20)) return void setTimeout(arrived, 120);
    if (!here) return;
    if (pending(around) || loader?.matches('.failed')) return;
    const back = sheetBefore();
    if (back) return void import('./guide').then((m) => (back === 'welcome' ? m.welcome(around) : m.guide(around, back)));
    // Whoever opens it from the home screen has been here before.
    let known = navigator.webdriver || matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;
    try { known ||= !!localStorage.getItem('ignota.welcomed'); } catch { /* Not known, then. */ }
    if (query.has('welcome') || !known) void import('./guide').then((m) => m.welcome(around));
  })();
  shade.onclick = () => open('');
  window.addEventListener('resize', () => shown && etch(0));
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !shown || document.querySelector('dialog[open]')) return;
    e.stopImmediatePropagation();
    buttons.get(shown)!.focus({ preventScroll: true });
    open('');
  }, true);

  return {
    open,
    draw,
    /** Says what is on the screen now. */
    place(item: Item) {
      here = item;
      for (const [id, b] of buttons) {
        if (sides[id].kinds.includes(item.world)) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      }
    },
  };
}

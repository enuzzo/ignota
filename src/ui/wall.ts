import './wall.css';
import facts from './facts.json';
import { glyph } from './icons';
import { drag } from './drag';
import { items, met, tile, tr, worlds, type Item, type World } from './worlds';

/** The words for what tools/wall.mjs reads from the bodies and the tanks. Who has which is in facts.json, never here. */
const words = {
  swims: tr('Swimming', 'Che nuotano'),
  drifts: tr('Drifting', 'Alla deriva'),
  rooted: tr('Rooted', 'Radicati'),
  walks: tr('Walking', 'Che camminano'),
  eyes: tr('With eyes', 'Con gli occhi'),
  glows: tr('Fluorescent', 'Fluorescenti'),
  plants: tr('Plants', 'Piante'),
  stone: tr('Stone', 'Pietra'),
  wood: tr('Wood', 'Legno'),
  coral: tr('Coral', 'Coralli'),
  met: tr('Already met', 'Già visti'),
  unmet: tr('Never met', 'Mai visti'),
};
type Fact = keyof typeof words;
const made: Fact[] = ['plants', 'stone', 'wood', 'coral'];

/** The photographs of tanks are twice as wide: scattered among the creatures they keep the wall from becoming a table. */
function scatter(list: Item[]) {
  const wide = list.filter((i) => i.tank), all: Item[] = [];
  list.filter((i) => !i.tank).forEach((i, n) => {
    all.push(i);
    if (n % 5 === 2 && wide.length) all.push(wide.shift()!);
  });
  return [...all, ...wide];
}

/**
 * Every family and every tank on one screen, the present one largest. With `leave` it is a page of its own: the caller
 * opens it when its photographs are ready.
 */
export function wall({ here, go, leave }: { here?: Item; go: (item: Item) => void; leave?: () => void }) {
  if (document.getElementById('wall')) return;
  const phone = innerWidth < 700, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.createElement('dialog');
  root.id = 'wall';
  root.setAttribute('aria-label', tr('All', 'Tutti'));
  const bar = document.createElement('div'), names = document.createElement('div'), sieve = document.createElement('div'), grid = document.createElement('div');
  bar.className = 'bar';
  names.className = 'words';
  sieve.className = 'sieve';
  grid.className = 'grid';
  const known = met();
  const has = (i: Item, f: Fact) => f === 'met' ? known.has(i.id) : f === 'unmet' ? !known.has(i.id) : ((facts as Record<string, string[]>)[i.id] ?? []).includes(f);
  let world: World | '' = '', fact: Fact | '' = '';
  const within = () => items.filter((i) => !world || i.world === world);
  const lit = () => within().filter((i) => !fact || has(i, fact));

  const round = (id: string, icon: 'close', name: string, act: () => void) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = 'round';
    b.innerHTML = glyph(icon);
    b.title = name;
    b.setAttribute('aria-label', name);
    b.onclick = act;
    bar.append(b);
  };
  const choose = (i: Item) => {
    // On its own page it stays until the next one is there.
    if (!leave) root.close();
    go(i);
  };
  bar.append(names);
  round('leave', 'close', tr('Close', 'Chiudi'), () => (leave ? leave() : root.close()));

  const order = [...(here ? [here] : []), ...(phone ? items : scatter(items)).filter((i) => i !== here)];
  const tiles = new Map(order.map((i) => [i, tile(i, choose)]));
  for (const [i, b] of tiles) b.classList.toggle('wide', !!i.tank && i !== here);
  if (here) tiles.get(here)!.setAttribute('aria-current', 'true');
  grid.append(...tiles.values());

  function pill(name: string, on: boolean, act: () => void, id: string) {
    const b = document.createElement('button');
    b.textContent = name;
    b.dataset.fact = id;
    b.setAttribute('aria-pressed', String(on));
    b.onclick = act;
    return b;
  }
  function reflect(move = true) {
    const pool = within();
    // A filter that would leave nothing, or change nothing, is not offered. What a tank is made of is asked among tanks.
    const offered = (Object.keys(words) as Fact[]).filter((f) => {
      if (!world && made.includes(f)) return false;
      const n = pool.filter((i) => has(i, f)).length;
      return n > 0 && n < pool.length;
    });
    if (fact && !offered.includes(fact)) fact = '';
    for (const b of names.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.world === world));
    sieve.replaceChildren(...offered.map((f) => pill(words[f], f === fact, () => {
      fact = fact === f ? '' : f;
      reflect();
    }, f)));
    const on = new Set(lit());
    let first: HTMLElement | undefined;
    for (const [i, b] of tiles) {
      b.classList.toggle('off', !on.has(i));
      b.tabIndex = on.has(i) ? 0 : -1;
      if (on.has(i) && i !== here) first ??= b;
    }
    if (move && first) first.scrollIntoView({ block: world || fact ? 'center' : 'end', behavior: still ? 'auto' : 'smooth' });
  }
  for (const [id, name] of [['', tr('All', 'Tutti')], ...Object.entries(worlds)] as [World | '', string][]) {
    const b = document.createElement('button');
    b.className = 'word';
    b.dataset.world = id;
    b.innerHTML = `${name}<small>${items.filter((i) => !id || i.world === id).length}</small>`;
    b.onclick = () => {
      world = id;
      reflect();
    };
    names.append(b);
  }
  // A modal dialog covers the page, so it carries its own copy of the stamp.
  root.append(bar, sieve, grid, document.querySelector('.version')!.cloneNode(true));
  drag(names);
  drag(sieve);
  document.body.append(root);

  /** Where the window allows it nobody has to scroll: as many columns as make the photographs fill it. */
  function fit() {
    grid.style.gridTemplateColumns = grid.style.gridAutoRows = '';
    if (innerWidth < 700) return;
    const gap = 5, style = getComputedStyle(grid);
    const w = grid.clientWidth - parseFloat(style.paddingLeft) * 2, h = grid.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const cells = order.reduce((n, i) => n + (i === here ? 4 : i.tank ? 2 : 1), 0);
    let best = { score: Infinity, columns: 10, height: 122 };
    for (let columns = 6; columns < 24; columns++) {
      const rows = Math.ceil(cells / columns), height = (h - gap * (rows - 1)) / rows, wide = (w - gap * (columns - 1)) / columns;
      // A last row left half empty counts against it.
      const score = Math.abs(Math.log(wide / height / 1.35)) + (0.4 * (rows * columns - cells)) / columns;
      if (height >= 78 && wide >= 92 && score < best.score) best = { score, columns, height };
    }
    if (best.score > 0.8) return;
    grid.style.gridTemplateColumns = `repeat(${best.columns}, 1fr)`;
    grid.style.gridAutoRows = best.height + 'px';
  }
  const size = new ResizeObserver(fit);
  size.observe(grid);
  root.onclose = () => {
    size.disconnect();
    root.remove();
  };
  root.oncancel = (e) => {
    if (!leave) return;
    e.preventDefault();
    leave();
  };
  // The shortcuts of the page behind are not for this screen.
  root.addEventListener('keydown', (e) => e.stopPropagation());
  reflect(false);
  root.tabIndex = -1;
  if (leave) {
    // An image that waits to be seen never arrives in a dialog that waits for its images.
    for (const image of grid.querySelectorAll('img')) image.loading = 'eager';
    return root;
  }
  root.showModal();
  fit();
  root.focus({ preventScroll: true });
  if (here) arrive(tiles.get(here)!, still);
  return root;
}

/** The picture one was looking at becomes its place on the wall. */
function arrive(b: HTMLElement, still: boolean) {
  const live = document.querySelector<HTMLCanvasElement>('#stage canvas');
  if (!live) return;
  // Asked for after the scene asked for its own frame: the picture is still in the buffer, where the sheet leaves a window.
  requestAnimationFrame(() => {
    const box = b.getBoundingClientRect(), k = Math.min(2, devicePixelRatio), shot = document.createElement('canvas');
    shot.width = box.width * k;
    shot.height = box.height * k;
    const pane = document.querySelector('#pane')!.getBoundingClientRect(), dots = live.width / innerWidth;
    const scale = Math.min(pane.width / box.width, pane.height / box.height) * dots, w = box.width * scale, h = box.height * scale;
    shot.getContext('2d')!.drawImage(live, (pane.left + pane.width / 2) * dots - w / 2, (pane.top + pane.height / 2) * dots - h / 2, w, h, 0, 0, shot.width, shot.height);
    b.querySelector('img')!.replaceWith(shot);
    if (still) return;
    const grow = Math.max(innerWidth / box.width, innerHeight / box.height);
    const x = innerWidth / 2 - box.left - box.width / 2, y = innerHeight / 2 - box.top - box.height / 2;
    b.animate([{ transform: `translate(${x}px, ${y}px) scale(${grow})`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 460, easing: 'cubic-bezier(.3,.8,.2,1)' });
  });
}

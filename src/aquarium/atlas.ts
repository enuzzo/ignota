import { italian as chosen } from '../ui/tongue';
import './atlas.css';
import { built, reveal } from '../ui/genesis';
import { travel } from '../ui/travel';
import {
  changeLayout, kin, natural, photograph, placeOf, planted, saveTank, specimenURL, tankName, tankOf, tankURL, visit, type Place,
} from './catalog';
import { draw } from '../genome/collection';
import { wall } from '../ui/wall';
import { tankItem } from '../ui/worlds';
import { plates, sections, type Section, type Plate } from './plates';


import { screenNames, screenOf, screens, type Screen } from './screens';

type Page = 'atlas' | 'screens';
const glyph = (path: string) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
const close = glyph('M5 5l14 14M5 19 19 5');
const arrow = glyph('M5 18 18 5m-11 0h11v11');
const base = import.meta.env.BASE_URL + 'aquarium/';
const number = (i: number) => String(i + 1).padStart(2, '0');

// A dedicated index link can open before the renderer is started.
// When used at the glass the same book sits above the running scene.
export function library(url: URL, start: Page, show?: (plate?: Plate) => void, applyScreen?: (id: Screen) => void) {
  const open = placeOf(url.searchParams), layout = kin(open);
  const alien = !natural(layout) || url.searchParams.has('alien');
  const direct = !show && !applyScreen;
  const italian = chosen;
  const locale = Number(italian);
  const panel = document.createElement('dialog');
  panel.id = 'aquatic-atlas';
  panel.tabIndex = -1;
  panel.autofocus = true;
  panel.lang = italian ? 'it' : 'en';
  panel.innerHTML = `<div class="volume">
    <header>
      <h1></h1>
      <button class="leave" aria-label="${italian ? 'Chiudi' : 'Close'}">${close}</button>
    </header>
    <nav></nav>
    <div class="plates"></div>
  </div>`;
  // A modal dialog covers the page, so it carries its own copy of the stamp.
  panel.append(document.querySelector('.version')!.cloneNode(true));
  const heading = panel.querySelector('h1')!;
  const leave = panel.querySelector<HTMLButtonElement>('.leave')!;
  const nav = panel.querySelector('nav')!;
  const grid = panel.querySelector<HTMLDivElement>('.plates')!;
  let filter: Section | 'all' = 'all';
  function choose(id: Place, plate: Plate) {
    const water = kin(id);
    if (plate.species) {
      // A fish visits the open tank where the water suits it.
      const dest = changeLayout(url, water === layout || (planted(water) && planted(layout)) ? open : id, false);
      dest.searchParams.delete('pop');
      dest.searchParams.set('species',plate.species);
      dest.searchParams.set('fish','1');
      dest.searchParams.set('follow','1');
      travel(dest);
      return;
    }
    // Grazers live in the first planted tanks only.
    if (plate.micro && planted(layout) && !tankOf(open)) id = open;
    const absent=plate.micro && url.searchParams.get(plate.micro)==='0';
    const ownFish = plate.section === 'fish';
    const nocturnal = !ownFish && alien && planted(water);
    if (id === open && nocturnal === alien && show && !absent && !(ownFish && (url.searchParams.has('species') || url.searchParams.has('pop'))) && !(plate.section === 'fish' && url.searchParams.get('fish') === '0')) {
      panel.close();
      show(plate);
      return;
    }
    const dest = changeLayout(url, id, nocturnal);
    // Inspecting a plate is a visit. It should never stock a user's
    // empty tank or change a saved choice of light or population.
    if (ownFish) for (const field of ['species', 'pop']) dest.searchParams.delete(field);
    if (plate.micro && dest.searchParams.get(plate.micro) === '0') dest.searchParams.set(plate.micro, '1');
    if (plate.at || plate.micro) dest.searchParams.set('focus', plate.id);
    else {
      if (dest.searchParams.get('fish') === '0') dest.searchParams.set('fish', '1');
      dest.searchParams.set('follow', '1');
    }
    travel(dest);
  }
  function card(id: string, i: number, photo: string, size: [number, number], name: string, detail: string, act: () => void) {
    const b = document.createElement('button');
    b.className = 'print';
    b.dataset.id = id;
    b.innerHTML = `<img src="${base + photo}.jpg" alt="" draggable="false" width="${size[0]}" height="${size[1]}"/>
      <span class="legend"><small>${number(i)}</small>
      <span><em>${name}</em><span>${detail}</span></span>${arrow}</span>`;
    b.onclick = act;
    return b;
  }
  function specimen(p: Plate, i: number) {
    const b = card(p.id, i, p.id, [512, 320], p.name, p.detail[locale], () => choose(p.layout, p));
    b.setAttribute('aria-label', p.name + ' · ' + p.detail[locale]);
    return b;
  }
  function render(page: Page) {
    panel.dataset.page = page;
    heading.textContent = page === 'screens' ? (italian ? 'Sfondi' : 'Backgrounds') : italian ? 'Indice naturale' : 'Natural history';
    panel.setAttribute('aria-label', heading.textContent);
    nav.hidden = page !== 'atlas';
    nav.replaceChildren();
    panel.scrollTop = 0;
    if (page === 'screens') {
      grid.replaceChildren(
        ...screenNames.map((id, i) => {
          const label = screens[id][italian ? 3 : 2];
          const photo = photograph(layout, alien) + (alien && id === 'natural' ? '' : '-' + id);
          const b = card(id, i, photo, [1280, 640], label, tankName(open, alien), () => {
            if (applyScreen) {
              panel.close();
              applyScreen(id);
              return;
            }
            const dest = new URL(url);
            dest.searchParams.delete('screens');
            dest.searchParams.set('bg', id);
            saveTank(dest);
            travel(dest);
          });
          b.setAttribute('aria-label', label);
          b.setAttribute('aria-current', String(screenOf(url.searchParams.get('bg')) === id));
          return b;
        })
      );
    } else {
      const apply = (key: Section | 'all') => {
        filter = key;
        for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === key));
        grid.replaceChildren(...plates.flatMap((p, i) => (key === 'all' || p.section === key ? [specimen(p, i)] : [])));
        panel.scrollTop = 0;
      };
      for (const key of ['all', ...Object.keys(sections)] as (Section | 'all')[]) {
        const b = document.createElement('button');
        b.dataset.id = key;
        b.textContent = key === 'all' ? (italian ? 'Tutto' : 'All') : sections[key][locale];
        b.onclick = () => apply(key);
        nav.append(b);
      }
      apply(filter);
    }
  }
  function exit() {
    if (!direct) panel.close();
    else {
      const dest = new URL(url);
      dest.searchParams.delete('gallery');
      dest.searchParams.delete('atlas');
      dest.searchParams.delete('screens');
      travel(dest);
    }
  }
  leave.onclick = exit;
  panel.oncancel = (e) => {
    e.preventDefault();
    exit();
  };
  panel.onclose = () => panel.remove();
  panel.addEventListener('keydown', (e) => e.stopPropagation());
  render(start);
  document.body.append(panel);
  if (!direct) {
    panel.showModal();
    panel.focus();
  }
  return panel;
}

/** A link to a page of the book. The gallery of the tanks is now the wall. */
export async function openIndex() {
  const url = tankURL(), q = url.searchParams;
  document.title = 'Aquarium · Vita Ignota';
  document.body.classList.add('aquarium');
  for (const el of document.querySelectorAll('.chrome')) el.remove();
  const page = q.has('screens') ? 'screens' : q.has('atlas') ? 'atlas' : undefined;
  let panel: HTMLDialogElement;
  if (page) panel = library(url, page);
  else {
    const place = placeOf(q), alien = !natural(kin(place)) || q.has('alien');
    panel = wall({
      here: tankItem(place, alien),
      go: ({ id, tank }) => (tank ? visit(url, tank.scape as Place, tank.alien) : travel(specimenURL(draw('all', id)))),
      leave: () => visit(url, place, alien),
    })!;
  }
  built('habitat');
  // Only wait for the first shelf. The rest of the book can arrive as the visitor scrolls.
  const shelf = Array.from(panel.querySelectorAll('img')).slice(0, 4);
  await Promise.allSettled(shelf.map((image) => image.decode()));
  panel.showModal();
  panel.focus();
  reveal();
}

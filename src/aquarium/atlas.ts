import './atlas.css';
import { built, reveal } from '../ui/genesis';
import {
  changeLayout, layoutOf, natural, photograph, planted, places, saveTank, specimenURL, tankName, tankURL, titles, type Layout,
} from './catalog';
import { shores } from './dock';
import { tanks } from './scapes/list';
import { fishNames, plates, sections, type Section, type Plate } from './plates';

import { screenNames, screenOf, screens, type Screen } from './screens';

type Page = 'gallery' | 'atlas' | 'screens';
const glyph = (path: string) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
const close = glyph('M5 5l14 14M5 19 19 5');
const arrow = glyph('M5 18 18 5m-11 0h11v11');
const base = import.meta.env.BASE_URL + 'aquarium/';
const caption: Record<Layout, string> = {
  iwagumi: fishNames.cardinal,
  ryuboku: fishNames.rummy,
  sanzon: fishNames.ember,
  reef: 'Ignota spp.',
  galene: 'Medusae',
};
// What lives on the Ignota side, where a tank is not the night of a planted one.
const wild: Partial<Record<Layout, string>> = { reef: 'Tubuli · Crinoidea', galene: 'Medusae · Siphonophora' };
const number = (i: number) => String(i + 1).padStart(2, '0');

// A dedicated index link can open before the renderer is started.
// When used at the glass the same book sits above the running scene.
export function library(url: URL, start: Page, show?: (plate?: Plate) => void, applyScreen?: (id: Screen) => void) {
  const layout = layoutOf(url.searchParams);
  const alien = !natural(layout) || url.searchParams.has('alien');
  const direct = !show && !applyScreen;
  const italian = navigator.language.startsWith('it');
  const locale = Number(italian);
  const panel = document.createElement('dialog');
  panel.id = 'aquatic-atlas';
  panel.tabIndex = -1;
  panel.autofocus = true;
  panel.lang = italian ? 'it' : 'en';
  panel.innerHTML = `<div class="volume">
    <header>
      <h1></h1>
      <button class="other"></button>
      <button class="leave" aria-label="${italian ? 'Chiudi' : 'Close'}">${close}</button>
    </header>
    <nav></nav>
    <div class="plates"></div>
  </div>`;
  // A modal dialog covers the page, so it carries its own copy of the stamp.
  panel.append(document.querySelector('.version')!.cloneNode(true));
  const doors = places('aquarium', () => location.assign(specimenURL()));
  // The running tank keeps its own switch, with the same ids, under the dialog.
  for (const door of doors.children) door.removeAttribute('id');
  panel.querySelector('header')!.prepend(doors);
  const heading = panel.querySelector('h1')!;
  const next = panel.querySelector<HTMLButtonElement>('.other')!;
  const leave = panel.querySelector<HTMLButtonElement>('.leave')!;
  const nav = panel.querySelector('nav')!;
  const grid = panel.querySelector<HTMLDivElement>('.plates')!;
  let filter: Section | 'all' = 'all';
  function choose(id: Layout, plate?: Plate, evolved = false) {
    if (plate?.species) {
      const dest = changeLayout(url,planted(id) && planted(layout) ? layout : id,false);
      dest.searchParams.delete('pop');
      dest.searchParams.set('species',plate.species);
      dest.searchParams.set('fish','1');
      dest.searchParams.set('follow','1');
      location.assign(dest);
      return;
    }
    if (plate?.micro && planted(layout)) id=layout;
    const absent=plate?.micro && url.searchParams.get(plate.micro)==='0';
    const ownFish = plate?.section === 'fish';
    const nocturnal = !ownFish && (plate ? alien && planted(id) : evolved);
    if (id === layout && nocturnal === alien && show && !absent && !(ownFish && (url.searchParams.has('species') || url.searchParams.has('pop'))) && !(plate?.section === 'fish' && url.searchParams.get('fish') === '0')) {
      panel.close();
      show(plate);
      return;
    }
    const dest = changeLayout(url, id, nocturnal);
    // Inspecting a plate is a visit. It should never stock a user's
    // empty tank or change a saved choice of light or population.
    if (plate) {
      if(ownFish) for (const field of ['species','pop']) dest.searchParams.delete(field);
      if(plate.micro&&dest.searchParams.get(plate.micro)==='0')dest.searchParams.set(plate.micro,'1');
      if (plate.at||plate.micro) dest.searchParams.set('focus', plate.id);
      else {
        if (dest.searchParams.get('fish') === '0') dest.searchParams.set('fish', '1');
        dest.searchParams.set('follow', '1');
      }
    } else saveTank(dest);
    location.assign(dest);
  }
  function card(id: Layout, i: number, plate?: Plate, screen?: Screen, evolved = false) {
    const b = document.createElement('button');
    b.className = 'print';
    b.dataset.id = plate?.id ?? photograph(id, evolved);
    const variant = !plate && (screen ? alien : evolved);
    const label = plate?.name ?? tanks.find((t) => t.scape === id && !!t.alien === variant)?.name ?? tankName(id, variant);
    b.setAttribute('aria-label', plate ? plate.name + ' · ' + plate.detail[locale] : label);
    if (!plate && id === layout && variant === alien && !direct) b.setAttribute('aria-current', 'true');
    const photo = (variant ? 'alien-' : '') + (screen && (!variant || screen !== 'natural') ? id + '-' + screen : (plate?.id ?? id));
    const detail = variant ? wild[id] ?? titles[id] : plate ? plate.detail[locale] : caption[id] ?? '';
    b.innerHTML = `<img src="${base + photo}.jpg" alt="" draggable="false" width="${plate ? 512 : 1280}" height="${plate ? 320 : 640}"/>
      <span class="legend"><small>${number(i)}</small>
      <span><em>${label}</em><span>${detail}</span></span>${arrow}</span>`;
    b.onclick = () => choose(id, plate, evolved);
    return b;
  }
  function render(page: Page) {
    const gallery = page === 'gallery';
    panel.dataset.page = page;
    heading.textContent = gallery
      ? italian ? 'Acquari' : 'Aquariums'
      : page === 'screens'
        ? italian ? 'Sfondi' : 'Backgrounds'
        : italian ? 'Indice naturale' : 'Natural history';
    doors.hidden = !gallery;
    leave.hidden = gallery && direct;
    panel.setAttribute('aria-label', heading.textContent);
    next.hidden = page === 'screens';
    next.textContent = gallery ? (italian ? 'Indice naturale' : 'Natural history') : italian ? 'Acquari' : 'Aquariums';
    next.onclick = () => render(gallery ? 'atlas' : 'gallery');
    nav.hidden = page !== 'atlas';
    nav.replaceChildren();
    panel.scrollTop = 0;
    if (page === 'screens') {
      grid.replaceChildren(
        ...screenNames.map((id, i) => {
          const b = card(layout, i, undefined, id);
          const label = screens[id][italian ? 3 : 2];
          b.dataset.id = id;
          b.setAttribute('aria-label', label);
          b.setAttribute('aria-current', String(screenOf(url.searchParams.get('bg')) === id));
          b.querySelector('em')!.textContent = label;
          b.querySelector('.legend span span')!.textContent = tankName(layout, alien);
          b.onclick = () => {
            if (applyScreen) {
              panel.close();
              applyScreen(id);
              return;
            }
            const dest = new URL(url);
            dest.searchParams.delete('screens');
            dest.searchParams.set('bg', id);
            saveTank(dest);
            location.assign(dest);
          };
          return b;
        })
      );
    } else if (gallery) {
      const shore = (name: string) => {
        const h = document.createElement('h2');
        h.textContent = name;
        return h;
      };
      grid.replaceChildren(
        ...tanks.flatMap((t, i) => [
          ...(t.kind === tanks[i - 1]?.kind ? [] : [shore(shores[t.kind])]),
          card(t.scape as Layout, i, undefined, undefined, !!t.alien),
        ])
      );
    } else {
      const apply = (key: Section | 'all') => {
        filter = key;
        for (const b of nav.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === key));
        grid.replaceChildren(...plates.flatMap((p, i) => (key === 'all' || p.section === key ? [card(p.layout, i, p)] : [])));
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
      location.assign(dest);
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

export async function openIndex() {
  const url = tankURL();
  document.title = 'Aquarium · Vita Ignota';
  document.body.classList.add('aquarium');
  for (const el of document.querySelectorAll('.chrome,#sheet')) el.remove();
  const panel = library(url, url.searchParams.has('screens') ? 'screens' : url.searchParams.has('atlas') ? 'atlas' : 'gallery');
  built('habitat');
  // Only wait for the first shelf. The rest of the book can arrive as the visitor scrolls.
  const shelf = Array.from(panel.querySelectorAll('img')).slice(0, 4);
  await Promise.allSettled(shelf.map((image) => image.decode()));
  panel.showModal();
  panel.focus();
  reveal();
}

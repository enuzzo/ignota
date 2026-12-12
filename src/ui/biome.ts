import { BIOMES, type Biome, type Genome } from '../genome/genome';
import { draw, groups } from '../genome/collection';

const words = { aquatic: 'Aquatica', terrestrial: 'Terrestris', micro: 'Microscopica', both: 'Utraque', all: 'Omnis' };
const hints = { aquatic: 'Water', terrestrial: 'Land', micro: 'Microscope', both: 'Water + land', all: 'All habitats' };
const paths = {
  aquatic: 'M2 9q2.5-3 5 0t5 0 5 0 5 0M2 14q2.5-3 5 0t5 0 5 0 5 0M7 19q2.5 3 5 0t5 0',
  terrestrial: 'M5 17C1 8 12 6 20 3c0 10-3 18-13 15M3 21 16 9M10 14l-.3-4M10 14l5 .2',
  micro: 'M7 3l5 2-3 8-5-2zM6 13l-.7 2M12 8a6 6 0 1 1-2 11M3 17h9M12 20v1M6 21h13',
  both: 'M2 17q2.5-3 5 0t5 0 5 0 5 0M7 12C5 6 14 5 18 3q-1 11-9 10M6 14l8-6',
  all: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18',
  family: 'M5 4v16m0-12h8m-8 9h8M19 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0M19 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};
const valid = (v: string | null): v is Biome => BIOMES.some(b => b === v);
function icon(id: keyof typeof paths, label: string) {
  const button = document.createElement('button');
  button.dataset.id = id;
  button.setAttribute('aria-label', label);
  button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[id]}"/></svg><span>${label}</span>`;
  let timer = 0;
  button.onpointerdown = e => {
    if (e.pointerType === 'mouse') return;
    button.classList.remove('peek');
    timer = window.setTimeout(() => button.classList.add('peek'), 360);
  };
  button.onpointerup = () => clearTimeout(timer);
  button.onpointercancel = () => {
    clearTimeout(timer);
    button.classList.remove('peek');
  };
  button.addEventListener('click', e => {
    if (button.classList.contains('peek')) {
      e.stopImmediatePropagation();
      setTimeout(() => button.classList.remove('peek'), 1050);
    }
  });
  button.oncontextmenu = e => e.preventDefault();
  return button;
}
export function initBiome(onSwitch: (g: Genome) => void) {
  const url = new URL(location.href);
  const key = 'ignota.biome';
  let saved: string | null = null;
  try { saved = localStorage.getItem(key); } catch { /* Private browsing. */ }
  const linked = url.searchParams.get('biome');
  let current: Biome = valid(linked) ? linked : valid(saved) ? saved : 'both';
  let family = url.searchParams.get('family') ?? '';
  const field = document.createElement('nav');
  field.id = 'biome';
  field.className = 'chrome';
  field.setAttribute('aria-label', 'Habitat');
  document.getElementById('acts')!.before(field);
  const sheet = document.getElementById('habitat')!;
  const toggle = icon('family', 'Families');
  const panel = document.createElement('div');
  panel.id = 'families';
  toggle.setAttribute('aria-controls', panel.id);
  const open = (show: boolean) => {
    panel.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
  };
  open(false);
  toggle.onclick = () => {
    open(!!panel.hidden);
    if (!panel.hidden) panel.querySelector<HTMLElement>('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  };
  document.addEventListener('pointerdown', e => { if (!field.contains(e.target as Node)) open(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.hidden) { open(false); toggle.focus(); }
  });
  const next = () => draw(current, family);
  function choose(b: Biome, id = '') {
    current = b;
    family = id;
    try { localStorage.setItem(key, current); } catch { /* URL remains shareable. */ }
    open(false);
    reflect();
    onSwitch(next());
  }
  for (const group of [field, sheet]) for (const b of BIOMES) {
    const button = icon(b, words[b] + ' · ' + hints[b]);
    button.onclick = () => choose(b);
    group.append(button);
  }
  field.append(toggle, panel);
  function reflect() {
    const lists = groups(current);
    const items = lists.flatMap(([, list]) => Object.entries(list));
    const name = items.find(([k]) => k === family)?.[1];
    if (!name) family = '';
    const link = new URL(location.href);
    link.searchParams.set('biome', current);
    if (family) link.searchParams.set('family', family);
    else link.searchParams.delete('family');
    history.replaceState(history.state, '', link);
    document.getElementById('filter')!.textContent = ' · ' + [words[current], name].filter(Boolean).join(' / ').toUpperCase();
    for (const container of [field, sheet]) for (const b of container.querySelectorAll<HTMLButtonElement>('button[data-id]')) {
      b.setAttribute('aria-pressed', String(b === toggle ? !!family : b.dataset.id === current));
    }
    panel.replaceChildren();
    function option(id: string, title: string) {
      const b = document.createElement('button');
      b.textContent = title;
      b.setAttribute('aria-pressed', String(id === family));
      b.onclick = () => { choose(current,id); toggle.focus({preventScroll:true}); };
      panel.append(b);
    }
    option('', 'All families');
    for (const [habitat, list] of lists) {
      const heading = document.createElement('small');
      heading.textContent = words[habitat as Biome];
      panel.append(heading);
      for (const [k,v] of Object.entries(list)) option(k,v);
    }
  }
  reflect();
  return next;
}

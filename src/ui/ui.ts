import './ui.css';
import type { Observation } from './observation';
import type { specimenLabel } from '../genome/names';
import { LENSES, STOPS, lens, lensState, workingStop } from '../render/lens';
import { glyph } from './icons';
import { corner, section, slider, tongues, tool } from './panel';
import { strip } from './strip';
import { voice } from './voice';
import { italian, photo as picture, tankItem, tr, type Item } from './worlds';

/**
 * The controls over a creature: its name, one big button that draws another, the doors at the top, the drawer at the
 * bottom, and the two round buttons of the corner. What is used less lives in the panel behind the first. Plain DOM: the app passes in
 * what each control does and is told nothing about how it looks.
 */
export interface Actions {
  newSpecies(): void;
  cross(): void;
  lensChanged(): void;
  still(): void;
  copyLink(): Promise<boolean>;
  /** A photograph of the strip or of the wall. */
  go(item: Item): void;
  /** Another water behind a sea animal, or its own. */
  backdrop(id: string): void;
  /** Puts the animal in the visitor's tank. */
  stock(): void;
  /** The tank the visitor left to look at an animal by itself, and the way back to it. */
  home?: URL;
  back(): void;
  /** A tap on the picture at (x, y) in CSS pixels. */
  tap(x: number, y: number): void;
}

/** What the interface shows about the animal in view. */
export interface Specimen extends ReturnType<typeof specimenLabel>, Observation {
  seeds: readonly number[];
  habitat: import('../genome/genome').HabitatKind;
  /** Its family, as the collection calls it. */
  id: string;
  /** Whether the visitor's tank can take it. */
  tank: 'open' | 'full' | null;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export const plateNumber = (seeds: readonly number[]) => String(seeds[0]).padStart(6, '0');
/** The habitat as a naturalist's label writes it. */
export const habitatWord = (h: Specimen['habitat']) => h === 'micro' ? 'microscopica' : (h === 'terrestrial' ? 'terrestris' : 'aquatica');
/** One decimal under ten, whole numbers above, as a lens barrel or a camera body prints them. */
const fNumber = (n: number) => (n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)));
/**
 * The engraved lens line. From 1:1 on it also reads the magnification and the working aperture,
 * N (1 + m), as a macro body shows it: the ring stays at its stop, the light that reaches the
 * sensor is that of the narrower cone.
 */
export const lensLine = () => {
  const m = lensState.m;
  const base = `${lens.focal} mm · f/${lens.stop}`;
  return m < 1 ? base : `${base} · ${m.toFixed(1)}:1 · eff. f/${fNumber(workingStop(m))}`;
};

/** Refreshes the lens line as the magnification changes (called every frame, writes only on change). */
export function showLens() {
  const line = $('lensline');
  const text = lensState.m < 1 ? '' : lensLine().split(' · ').slice(2).join(' · ');
  if (line && line.textContent !== text) line.textContent = text;
}
const kindOf = (seeds: readonly number[]) => (seeds.length === 1 ? `sp. ${seeds[0]}` : `hybr. ${seeds[0]} × ${seeds[1]}`);

function openRecord(open: boolean) {
  $('record').hidden = !open;
  $('tag').setAttribute('aria-expanded', String(open));
}

function recordSpecimen(s: Specimen) {
  const hybrid = s.seeds.length > 1;
  $('meaning').textContent = italian ? s.meaningIt : s.meaning;
  $('family-value').textContent = s.family;
  const habitat = habitatWord(s.habitat);
  $('habitat-value').textContent = habitat.charAt(0).toUpperCase() + habitat.slice(1);
  $('specimen-key').textContent = italian ? (hybrid ? 'Ibrido' : 'Esemplare') : (hybrid ? 'Hybrid' : 'Specimen');
  $('specimen-value').textContent = s.seeds.join(' × ');
  for (const rank of ['regnum', 'classis', 'ordo', 'genus', 'species'] as const) $(rank).textContent = s[rank];
  $('familia').textContent = s.family;
  const language = italian ? 1 : 0;
  $('genus-gloss').textContent = s.gloss[language];
  $('shape').textContent = s.form[language];
  for (const key of ['detail', 'motus', 'method'] as const) $(key).textContent = s[key][language];
  $('parents-key').hidden = $('parents').hidden = !hybrid;
  $('parents').textContent = s.parents.join(' × ');
  $('plate-id').textContent = s.seeds.join(' × ');
}

/** Set once the controls exist. */
let reflect: (s: Specimen) => void = () => {};

/** The name stays on one line: a long one takes smaller letters, up to the big buttons or to the edge of a phone. */
function fit() {
  const title = $('tag').parentElement!, label = $('label'), acts = document.getElementById('acts');
  title.style.fontSize = '';
  label.classList.remove('wide');
  const upright = innerWidth < 700 && innerHeight > 560, { left, right } = label.getBoundingClientRect(), name = $('name').offsetWidth;
  const most = (upright || !acts ? innerWidth - left : acts.getBoundingClientRect().left - 24) - 8;
  if (right > most) title.style.fontSize = `${parseFloat(getComputedStyle(title).fontSize) * Math.max(0.5, (name - (right - most)) / name)}px`;
  // A name almost as wide as the window takes the whole line: no sliver of picture is left beside it.
  label.classList.toggle('wide', label.getBoundingClientRect().right > innerWidth - left - 48);
}
void voice().then(fit);
window.addEventListener('resize', fit);

export function setSpecimen(s: Specimen) {
  $('kind').textContent = s.seeds.length > 1 ? kindOf(s.seeds) : '';
  reflect(s);
  // The same epithet can describe different specimens, even in succession.
  recordSpecimen(s);
  const name = $('name');
  document.title = s.name + " · " + kindOf(s.seeds) + " · Vita Ignota";
  if (name.textContent === s.name) return;
  name.textContent = s.name;
  fit();
  const label = $('label');
  label.classList.remove('fresh');
  void label.offsetWidth;
  label.classList.add('fresh');
}

export function showReticle(x: number, y: number) {
  const reticle = $('reticle');
  reticle.style.left = `${x}px`;
  reticle.style.top = `${y}px`;
  reticle.classList.remove('show');
  void reticle.offsetWidth;
  reticle.classList.add('show');
}

/** `waters` are the swatches for a sea animal: the name of each and its colour. */
export function initUi(actions: Actions, waters: Record<string, string>) {
  const body = document.body;
  const chosen = strip(actions.go, () => { openRecord(false); open(false); });
  const { panel, open, fullscreen } = corner(undefined, () => { openRecord(false); chosen.close(); });
  const dice = $('new');
  chosen.acts.append(dice);
  dice.innerHTML = glyph('dice') + '<span>' + tr('Surprise me', 'Sorprendimi') + '</span>';
  dice.title = tr('Another creature (Space)', 'Un\u2019altra creatura (Spazio)');
  // Whoever is on the screen lives on while the next one is made (main.ts `change`): the die rolls and the button fills.
  let patience = 0;
  window.addEventListener('coming', (e) => {
    const share = (e as CustomEvent<number>).detail;
    dice.style.setProperty('--share', String(share));
    if (!share) { clearTimeout(patience); patience = window.setTimeout(() => dice.setAttribute('aria-busy', 'true'), 120); }
  });
  window.addEventListener('arrived', () => {
    clearTimeout(patience);
    dice.removeAttribute('aria-busy');
    dice.style.removeProperty('--share');
  });

  // The waters.
  const swatches = section(panel, 'swatches', tr('Background', 'Sfondo'));
  for (const [id, colour] of Object.entries(waters)) {
    const b = document.createElement('button');
    b.dataset.water = id;
    b.style.setProperty('--back', colour);
    b.setAttribute('aria-label', id === 'own' ? tr('Its own', 'Il suo') : colour);
    b.setAttribute('aria-pressed', String(id === 'own'));
    b.onclick = () => {
      actions.backdrop(id);
      for (const other of swatches.children) other.setAttribute('aria-pressed', String(other === b));
    };
    swatches.append(b);
  }

  // The lens.
  const glass = section(panel, 'glass', tr('Lens', 'Obiettivo'));
  let stopIndex = Math.max(0, STOPS.indexOf(lens.stop as (typeof STOPS)[number]));
  const focal = slider(glass, 'focal', tr('Focal length (F)', 'Focale (F)'), ['short', 'long'], [0, LENSES.length - 1, 1], (i) => setFocal(LENSES[i].focal));
  const stop = slider(glass, 'stop', tr('Aperture ([ and ])', 'Diaframma ([ e ])'), ['open', 'shut'], [0, STOPS.length - 1, 1], (i) => setStop(i));
  const widestIndex = () => {
    const preset = LENSES.find((l) => l.focal === lens.focal) ?? LENSES[1];
    return STOPS.findIndex((s) => s >= preset.widest);
  };
  const show = () => {
    focal.show(LENSES.findIndex((l) => l.focal === lens.focal), lens.focal + ' mm');
    stop.input.min = String(widestIndex());
    stop.show(stopIndex, 'f/' + lens.stop);
  };
  const setStop = (index: number) => {
    const next = Math.min(STOPS.length - 1, Math.max(widestIndex(), index));
    const changed = next !== stopIndex;
    stopIndex = next;
    lens.stop = STOPS[stopIndex];
    show();
    if (changed) actions.lensChanged();
  };
  const setFocal = (mm: number) => {
    const preset = LENSES.find((l) => l.focal === mm) ?? LENSES[1];
    lens.focal = preset.focal;
    lens.blades = preset.blades;
    setStop(stopIndex);
    show();
    actions.lensChanged();
  };
  const nextFocal = () => setFocal(LENSES[(LENSES.findIndex((l) => l.focal === lens.focal) + 1) % LENSES.length].focal);
  stop.line.addEventListener('wheel', (e) => { e.preventDefault(); setStop(stopIndex + Math.sign(e.deltaY || e.deltaX)); }, { passive: false });

  // What the instrument reads: the magnification, and under the microscope the bar that gives the scale.
  const reading = section(panel, 'reading');
  reading.innerHTML = '<div id="scale"></div><div id="lensline"></div>';

  const tools = section(panel, 'tools');
  tool(tools, 'cross', 'cross', tr('Cross', 'Incrocia'), tr('Cross with another (X)', 'Incrocia con un altro (X)'), () => actions.cross());
  const photo = tool(tools, 'still', 'camera', tr('Photo', 'Foto'), tr('Save a photo (S)', 'Salva una foto (S)'), () => still());
  const link = tool(tools, 'link', 'link', 'Link', tr('Copy the link (L)', 'Copia il link (L)'), () => void copy());
  const stock = tool(tools, 'stock-tank', 'tank', tr('To the tank', 'In vasca'), '', () => actions.stock());
  tool(tools, 'hide', 'hide', tr('Hide', 'Nascondi'), tr('Only the picture (H)', 'Solo l\u2019immagine (H)'), () => hide());
  tongues(panel);
  // From a tank to one animal and back, with it or without.
  const home = actions.home && tankItem(actions.home.searchParams.get('scape') ?? '', actions.home.searchParams.has('alien'));
  let put: HTMLButtonElement | undefined;
  if (home) {
    const from = document.createElement('div');
    from.id = 'from';
    from.className = 'chrome';
    from.innerHTML = `<button class="back">${glyph('back')}<img src="${picture(home)}" alt=""><span></span></button><button class="put">${glyph('plus')}<span>${tr('Put it in', 'Mettila qui')}</span></button>`;
    const back = from.querySelector<HTMLButtonElement>('.back')!;
    back.querySelector('span')!.textContent = home.name;
    back.title = tr('Back to ', 'Torna a ') + home.name;
    back.setAttribute('aria-label', back.title);
    back.onclick = () => actions.back();
    put = from.querySelector<HTMLButtonElement>('.put')!;
    put.title = tr('Take it to live in ', 'Portala a vivere in ') + home.name;
    put.onclick = () => actions.stock();
    body.append(from);
  }
  reflect = (s) => {
    if (put) put.hidden = s.tank !== 'open';
    chosen.place(s.id);
    swatches.hidden = s.habitat !== 'aquatic';
    glass.hidden = s.habitat === 'micro';
    $('scale').hidden = s.habitat !== 'micro';
    stock.hidden = !s.tank;
    stock.disabled = s.tank === 'full';
    stock.title = s.tank === 'full' ? tr('Aquarium full', 'Vasca piena') : tr('Add to aquarium', 'Aggiungi alla vasca');
    stock.setAttribute('aria-label', stock.title);
  };
  const hide = () => {
    chosen.close();
    openRecord(false);
    open(false);
    body.classList.toggle('bare');
  };

  const tag = $('tag'), record = $('record'), label = $('label');
  tag.title = tr('Specimen details', 'Scheda dell’esemplare');
  if (italian) {
    label.lang = 'it';
    $('series-key').textContent = 'Serie';
    $('series-gloss').textContent = 'sconosciuta';
    $('view-key').textContent = 'Tecnica';
    $('parents-key').textContent = 'Genitori';
    $('plate-key').textContent = 'Tavola';
    $('family-key').textContent = 'Famiglia';
    $('habitat-key').textContent = 'Ambiente';
    $('dismiss').setAttribute('aria-label', 'Chiudi');
  }
  const tablist = $('record-tabs');
  tablist.setAttribute('aria-label', tag.title);
  const tabs = Array.from(tablist.querySelectorAll('button'));
  const selectTab = (index: number) => {
    tabs.forEach((tab, i) => {
      tab.tabIndex = i === index ? 0 : -1;
      tab.setAttribute('aria-selected', String(i === index));
      $(tab.getAttribute('aria-controls')!).hidden = i !== index;
    });
    record.scrollTop = 0;
  };
  tabs.forEach((tab, i) => {
    tab.onclick = () => selectTab(i);
    tab.onkeydown = (e) => {
      const n = tabs.length;
      const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n
        : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      selectTab(next);
      tabs[next].focus({ preventScroll: true });
    };
  });
  // Until somebody has opened one the tag stirs now and then.
  const READ = 'ignota.read';
  try { label.classList.toggle('unread', !localStorage.getItem(READ)); } catch { /* Not remembered: it hangs still. */ }
  tag.onclick = () => {
    label.classList.remove('unread');
    try { localStorage.setItem(READ, '1'); } catch { /* As above. */ }
    if (record.hidden) selectTab(0);
    openRecord(!!record.hidden);
  };
  const dismiss = () => { openRecord(false); tag.focus({ preventScroll: true }); };
  $('dismiss').onclick = dismiss;
  const outside = (e: Event) => {
    if (!record.hidden && !label.contains(e.target as Node)) openRecord(false);
  };
  document.addEventListener('focusin', outside);
  document.addEventListener('pointerdown', outside);
  const still = () => { actions.still(); photo.done(); };
  const copy = async () => { if (await actions.copyLink()) link.done(); };
  dice.addEventListener('click', () => {
    if (!dice.matches(':focus-visible')) dice.blur();
    actions.newSpecies();
  });

  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (body.classList.contains('sem') && ['f','[',']'].includes(k)) return;
    if (k === 'escape' && !record.hidden) { dismiss(); return; }
    // A button reached with the keyboard keeps its own Space.
    if (k === ' ' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
    if (k === ' ') { e.preventDefault(); actions.newSpecies(); }
    else if (k === 'x') actions.cross();
    else if (k === 's') still();
    else if (k === 'l' || k === 'c') void copy();
    else if (k === 'h') hide();
    else if (k === 'escape') open(false);
    else if (k === '[') setStop(stopIndex - 1);
    else if (k === ']') setStop(stopIndex + 1);
    else if (k === 'f') nextFocal();
    else if (k === 'enter' && !(e.target instanceof HTMLButtonElement)) fullscreen();
  });

  // A tap on the picture (not a drag): move the focus point there.
  const stage = $('stage');
  let down: { x: number; y: number; t: number; id: number } | null = null;
  let fingers = 0;
  stage.addEventListener('pointerdown', (e) => {
    fingers++;
    // Dismissing the record on the image must not move a manual focus point.
    down = fingers === 1 && record.hidden ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
  });
  const up = (e: PointerEvent) => {
    fingers = Math.max(0, fingers - 1);
    if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 450) {
      if (body.classList.contains('bare')) body.classList.remove('bare');
      else actions.tap(e.clientX, e.clientY);
    }
    down = null;
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', () => { fingers = Math.max(0, fingers - 1); down = null; });

  show();
}

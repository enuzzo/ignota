import './ui.css';
import type { Observation } from './observation';
import type { specimenLabel } from '../genome/names';
import { LENSES, STOPS, lens, lensState, workingStop } from '../render/lens';

/**
 * The controls. The screen is a viewfinder: corner marks, a readout, the name, four actions
 * and one engraved lens line. A tap on the lens line raises a paper sheet round the picture
 * with the settings; a tap on the picture, or Escape, lowers it again. Plain DOM: the app
 * passes in what each control does and is told nothing about how it looks.
 */
export interface Actions {
  newSpecies(): void;
  cross(): void;
  lensChanged(): void;
  still(): void;
  copyLink(): Promise<boolean>;
  /** A tap on the picture at (x, y) in CSS pixels. */
  tap(x: number, y: number): void;
}

/** What the interface shows about the animal in view. */
export interface Specimen extends ReturnType<typeof specimenLabel>, Observation {
  seeds: readonly number[];
  night: boolean;
  habitat: import('../genome/genome').HabitatKind;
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

const italian = navigator.language.split('-')[0] === 'it';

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

export function setSpecimen(s: Specimen) {
  document.documentElement.classList.toggle('day', !s.night);
  const number = plateNumber(s.seeds);
  $('number').textContent = number;
  $('plate').textContent = `TAB. ${s.seeds.join(' × ')}`;
  $('plateno').textContent = `N° ${number}`;
  $('kind').textContent = s.seeds.length > 1 ? kindOf(s.seeds) : '';
  $('caption').textContent = s.name;
  $('captionsub').textContent = `${kindOf(s.seeds)} · hab. ${habitatWord(s.habitat)}`;
  $('hab').textContent = habitatWord(s.habitat).toUpperCase();
  $('filter').classList.toggle('same', $('filter').textContent === ' · ' + $('hab').textContent);
  // The same epithet can describe different specimens, even in succession.
  recordSpecimen(s);
  const name = $('name');
  document.title = s.name + " · " + kindOf(s.seeds) + " · Vita Ignota";
  if (name.textContent === s.name) return;
  name.textContent = s.name;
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

export function initUi(actions: Actions) {
  const body = document.body;
  const focals = $('focals'), stops = $('stops');
  focals.innerHTML = LENSES.map((l) => `<button data-focal="${l.focal}">${l.focal}</button>`).join('');
  stops.innerHTML = STOPS.map((s, i) => `<button data-stop="${i}">${s}</button>`).join('');
  let stopIndex = Math.max(0, STOPS.indexOf(lens.stop as (typeof STOPS)[number]));

  const widestIndex = () => {
    const preset = LENSES.find((l) => l.focal === lens.focal) ?? LENSES[1];
    return STOPS.findIndex((s) => s >= preset.widest);
  };
  const show = () => {
    $('focalnow').textContent = String(lens.focal);
    $('stopnow').textContent = String(lens.stop);
    $('lensline').textContent = lensLine();
    focals.querySelectorAll('button').forEach((b) => b.classList.toggle('on', Number(b.dataset.focal) === lens.focal));
    stops.querySelectorAll('button').forEach((b, i) => {
      b.classList.toggle('on', i === stopIndex);
      (b as HTMLButtonElement).disabled = i < widestIndex();
    });
  };
  const setStop = (index: number) => {
    const next = Math.min(STOPS.length - 1, Math.max(widestIndex(), index));
    const changed = next !== stopIndex;
    stopIndex = next;
    lens.stop = STOPS[stopIndex];
    show();
    if (changed) actions.lensChanged();
  };
  const setFocal = (focal: number) => {
    const preset = LENSES.find((l) => l.focal === focal) ?? LENSES[1];
    lens.focal = preset.focal;
    lens.blades = preset.blades;
    setStop(stopIndex);
    show();
    actions.lensChanged();
  };
  const nextFocal = () => setFocal(LENSES[(LENSES.findIndex((l) => l.focal === lens.focal) + 1) % LENSES.length].focal);

  const tag = $('tag'), record = $('record'), label = $('label');
  tag.title = italian ? 'Scheda dell’esemplare' : 'Specimen details';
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
  tag.onclick = () => {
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
  const sheet = $('sheet');
  const openSheet = (open: boolean) => {
    if (open) openRecord(false);
    sheet.inert = !open;
    body.classList.toggle('sheet', open);
    sheet.setAttribute('aria-hidden', String(!open));
  };
  $('lens').addEventListener('click', () => openSheet(true));
  $('lens').addEventListener('wheel', (e) => { e.preventDefault(); setStop(stopIndex + Math.sign(e.deltaY || e.deltaX)); }, { passive: false });
  sheet.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const f = target.closest<HTMLElement>('[data-focal]');
    const s = target.closest<HTMLElement>('[data-stop]');
    if (f) setFocal(Number(f.dataset.focal));
    else if (s) setStop(Number(s.dataset.stop));
    else if (target === sheet) openSheet(false);
  });

  const flash = (button: HTMLElement) => {
    button.classList.add('done');
    setTimeout(() => button.classList.remove('done'), 900);
  };
  const still = () => { actions.still(); flash($('still')); };
  $('new').addEventListener('click', () => actions.newSpecies());
  $('cross').addEventListener('click', () => actions.cross());
  $('still').addEventListener('click', still);
  const copy = async () => { if (await actions.copyLink()) flash($('link')); };
  $('link').addEventListener('click', copy);

  // Real full screen (the whole page, chrome included). Safari on iPad still wants the prefix;
  // where the API is missing (iPhone Safari) the button is not shown at all.
  const doc = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void; webkitFullscreenEnabled?: boolean };
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const fullOn = () => Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
  const fullscreen = () => {
    if (fullOn()) void (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.());
    else if (root.requestFullscreen) void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
    else root.webkitRequestFullscreen?.();
  };
  if (!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled)) $('full').hidden = true;
  $('full').addEventListener('click', fullscreen);
  const markFull = () => body.classList.toggle('full', fullOn());
  document.addEventListener('fullscreenchange', markFull);
  document.addEventListener('webkitfullscreenchange', markFull);

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (body.classList.contains('sem') && ['f','[',']'].includes(k)) return;
    if (k === 'escape' && !record.hidden) { dismiss(); return; }
    if (k === ' ' && (label.contains(e.target as Node) || $('tank-entry').contains(e.target as Node))) return;
    if (k === ' ') { e.preventDefault(); actions.newSpecies(); }
    else if (k === 'x') actions.cross();
    else if (k === 's') still();
    else if (k === 'l' || k === 'c') void copy();
    else if (k === 'h') {
      openRecord(false);
      body.classList.toggle('bare');
    }
    else if (k === 'escape') openSheet(false);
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

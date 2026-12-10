import './ui.css';
import { LENSES, STOPS, lens } from '../render/lens';

/**
 * The controls: a label and a small dock. Everything here is plain DOM; the app passes in
 * what each control does and is told nothing about how it looks.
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

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const STOP_WIDTH = 44;

export function setLabel(text: string, night: boolean) {
  const name = $('name');
  document.documentElement.classList.toggle('day', !night);
  if (name.textContent === text) return;
  name.classList.add('out');
  setTimeout(() => { name.textContent = text; name.classList.remove('out'); }, 260);
  document.title = `${text} · Vita Ignota`;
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
  const focal = $('focal'), ring = $('ring'), stops = $('stops');
  stops.innerHTML = STOPS.map((s) => `<span>${s}</span>`).join('');
  let stopIndex = Math.max(0, STOPS.indexOf(lens.stop as (typeof STOPS)[number]));

  const widestIndex = () => {
    const preset = LENSES.find((l) => l.focal === lens.focal) ?? LENSES[1];
    return STOPS.findIndex((s) => s >= preset.widest);
  };
  const place = (offset = 0) => {
    stops.style.transform = `translateX(${-(stopIndex + 0.5) * STOP_WIDTH + offset}px)`;
    [...stops.children].forEach((el, i) => {
      el.classList.toggle('on', i === stopIndex);
      (el as HTMLElement).style.opacity = i < widestIndex() ? '0.25' : '';
    });
    ring.setAttribute('aria-valuenow', String(stopIndex));
    ring.setAttribute('aria-valuetext', `f/${STOPS[stopIndex]}`);
  };
  const setStop = (index: number) => {
    const next = Math.min(STOPS.length - 1, Math.max(widestIndex(), index));
    const changed = next !== stopIndex;
    stopIndex = next;
    lens.stop = STOPS[stopIndex];
    place();
    if (changed) actions.lensChanged();
  };
  const showFocal = () => { focal.querySelector('b')!.textContent = String(lens.focal); };

  focal.addEventListener('click', () => {
    const next = LENSES[(LENSES.findIndex((l) => l.focal === lens.focal) + 1) % LENSES.length];
    lens.focal = next.focal;
    lens.blades = next.blades;
    showFocal();
    setStop(stopIndex);
    actions.lensChanged();
  });

  // The aperture ring: drag it like the ring of a lens; it clicks into full stops.
  let held: { id: number; x: number; start: number } | null = null;
  ring.addEventListener('pointerdown', (e) => {
    held = { id: e.pointerId, x: e.clientX, start: stopIndex };
    ring.setPointerCapture(e.pointerId);
    ring.classList.add('held');
  });
  ring.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const moved = e.clientX - held.x;
    const index = Math.min(STOPS.length - 1, Math.max(widestIndex(), Math.round(held.start - moved / STOP_WIDTH)));
    if (index !== stopIndex) { stopIndex = index; lens.stop = STOPS[index]; actions.lensChanged(); }
    place(moved + (stopIndex - held.start) * STOP_WIDTH);
  });
  const release = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    // A tap on one side of the ring is a click to the next stop that way.
    if (Math.abs(e.clientX - held.x) < 4) {
      const rect = ring.getBoundingClientRect();
      const side = e.clientX - (rect.left + rect.width / 2);
      if (Math.abs(side) > 12) setStop(stopIndex + Math.sign(side));
    }
    held = null;
    ring.classList.remove('held');
    place();
  };
  ring.addEventListener('pointerup', release);
  ring.addEventListener('pointercancel', release);
  ring.addEventListener('wheel', (e) => { e.preventDefault(); setStop(stopIndex + Math.sign(e.deltaY || e.deltaX)); }, { passive: false });
  ring.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') setStop(stopIndex - 1);
    else if (e.key === 'ArrowRight') setStop(stopIndex + 1);
    else return;
    e.preventDefault(); e.stopPropagation();
  });

  const flash = (button: HTMLElement) => {
    button.classList.add('done');
    setTimeout(() => button.classList.remove('done'), 900);
  };
  $('new').addEventListener('click', () => actions.newSpecies());
  $('cross').addEventListener('click', () => actions.cross());
  $('still').addEventListener('click', () => { actions.still(); flash($('still')); });
  const copy = async () => { if (await actions.copyLink()) flash($('link')); };
  $('link').addEventListener('click', copy);

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); actions.newSpecies(); }
    else if (k === 'x') actions.cross();
    else if (k === 's') { actions.still(); flash($('still')); }
    else if (k === 'l' || k === 'c') void copy();
    else if (k === 'h') document.body.classList.toggle('bare');
    else if (k === '[') setStop(stopIndex - 1);
    else if (k === ']') setStop(stopIndex + 1);
    else if (k === 'f') focal.click();
  });
  // Buttons keep the focus after a click: Space must make a species, not press them again.
  document.querySelectorAll('#dock button').forEach((b) => b.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === ' ') e.preventDefault(); }));

  // A tap on the picture (not a drag): move the focus point there.
  const stage = $('stage');
  let down: { x: number; y: number; t: number; id: number } | null = null;
  let fingers = 0;
  stage.addEventListener('pointerdown', (e) => {
    fingers++;
    down = fingers === 1 ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null;
  });
  const up = (e: PointerEvent) => {
    fingers = Math.max(0, fingers - 1);
    if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 450) {
      if (document.body.classList.contains('bare')) document.body.classList.remove('bare');
      else actions.tap(e.clientX, e.clientY);
    }
    down = null;
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', () => { fingers = Math.max(0, fingers - 1); down = null; });

  showFocal();
  place();
}

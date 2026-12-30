import { glyph, type Icon } from './icons';
import { canFill, fill, filled, onFill } from './travel';
import { slide } from './drawer';
import type { strip } from './strip';
import { speak } from './tongue';
import { italian, tr } from './worlds';

/** A drawing with its name under it: the small tools of the panel. */
export function tool(parent: HTMLElement, id: string, icon: Icon, name: string, title: string, act: () => void) {
  const b = document.createElement('button');
  b.id = id;
  b.className = 'tool';
  b.onclick = act;
  parent.append(b);
  const face = (icon: Icon, text = name) => (b.innerHTML = glyph(icon) + '<span>' + text + '</span>');
  face(icon);
  b.title = title;
  b.setAttribute('aria-label', title);
  return Object.assign(b, {
    face,
    /** Says for a moment that it is done. */
    done() {
      face('check');
      setTimeout(() => face(icon), 1200);
    },
  });
}

/** A slider between two drawings, with what it reads at the end. */
export function slider(parent: HTMLElement, id: string, name: string, ends: [Icon, Icon], range: [number, number, number], move: (value: number) => void) {
  const line = document.createElement('label');
  line.className = 'slide';
  line.innerHTML = `${glyph(ends[0])}<input id="${id}" type="range" min="${range[0]}" max="${range[1]}" step="${range[2]}">${glyph(ends[1])}<output for="${id}"></output>`;
  const input = line.querySelector('input')!, output = line.querySelector('output')!;
  input.setAttribute('aria-label', name);
  input.title = name;
  input.oninput = () => move(input.valueAsNumber);
  // The arrows and the letters go back to the picture.
  input.onpointerup = () => input.blur();
  parent.append(line);
  return {
    line,
    input,
    show(value: number, text: string) {
      if (!input.matches(':active')) input.value = String(value);
      if (output.value !== text) output.value = text;
    },
  };
}

export function section(parent: HTMLElement, className: string, name = '') {
  const box = document.createElement('div');
  box.className = className;
  if (name) {
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', name);
  }
  parent.append(box);
  return box;
}

/** The other language, by its own name. */
export function tongue(tools: HTMLElement) {
  const b = tool(tools, 'tongue', 'globe', italian ? 'English' : 'Italiano', italian ? 'English' : 'Italiano', () => speak(italian ? 'en' : 'it'));
  b.lang = italian ? 'en' : 'it';
}

/**
 * The round buttons at the top right, and the panel of light, background and lens, which the page fills. It stands where the
 * drawer was, as high as it needs: what it sets is seen in the window while a finger is on it. Its button is one of the big
 * ones, with its name (`face`): as a sign in the corner nobody ever pressed it.
 * `refused` runs where the browser does not give the whole screen.
 */
export function corner({ guest, acts }: ReturnType<typeof strip>, face: { icon: Icon; name: string; rest?: string; title: string }, refused: () => void = () => {}, opening: () => void = () => {}) {
  const box = document.createElement('nav'), panel = document.createElement('section');
  box.id = 'corner';
  box.className = 'chrome';
  panel.id = 'tuning';
  panel.className = 'chrome';
  panel.hidden = true;
  const button = (id: string, name: string, act: () => void) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = 'round';
    b.title = name;
    b.setAttribute('aria-label', name);
    b.onclick = act;
    box.append(b);
    return b;
  };
  const tune = button('tune', face.title, () => {
    if (!tune.matches(':focus-visible')) tune.blur();
    open(!!panel.hidden);
  });
  tune.className = 'act line';
  tune.innerHTML = `${glyph(face.icon)}<span>${face.name}${face.rest ? `<b> ${face.rest}</b>` : ''}</span>`;
  acts.append(tune);
  tune.setAttribute('aria-controls', panel.id);
  tune.setAttribute('aria-expanded', 'false');
  function open(on: boolean) {
    if (on === !panel.hidden) return;
    if (on) opening();
    panel.hidden = !on;
    tune.setAttribute('aria-expanded', String(on));
    document.body.classList.toggle('tuning', on);
    guest.open = on;
    guest.close = () => open(false);
    fit();
    window.dispatchEvent(new Event('drawer'));
  }
  /** The window ends where the panel begins, also when a fold of it opens. */
  function fit() {
    if (panel.hidden) document.body.style.removeProperty('--strip');
    else document.body.style.setProperty('--strip', panel.offsetHeight + 'px');
    slide();
  }
  // Where the browser has none (iPhone) the button is not shown at all.
  const fullscreen = () => void fill(!filled()).catch(refused);
  if (canFill()) {
    const full = button('full', tr('Full screen (Enter)', 'Schermo intero (Invio)'), fullscreen);
    const reflect = () => (full.innerHTML = glyph(filled() ? 'shrink' : 'full'));
    onFill(reflect);
    reflect();
  }
  document.body.append(box, panel);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || panel.hidden || document.querySelector('dialog[open]')) return;
    e.stopImmediatePropagation();
    open(false);
  }, true);
  let high = 0;
  new ResizeObserver(() => {
    if (panel.offsetHeight === high) return;
    high = panel.offsetHeight;
    if (high) requestAnimationFrame(fit);
  }).observe(panel);
  const seat = document.createComment('tune');
  /** Under water the big buttons are away with the rest of the sheet, and this one waits in the corner. */
  const aside = (on: boolean) => {
    if (on === (tune.parentElement === box)) return;
    if (on) tune.before(seat), box.prepend(tune);
    else seat.replaceWith(tune);
    tune.className = on ? 'round' : 'act line';
  };
  return { box, panel, open, button, tune, aside, fullscreen: () => canFill() && fullscreen() };
}

/** Saves a picture under a name. */
export function save(picture: Blob | null, name: string) {
  if (!picture) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(picture);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

import { glyph, type Icon } from './icons';
import { canFill, fill, filled, onFill } from './travel';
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

/** The last line of the panel: the language of every word. */
export function tongues(panel: HTMLElement) {
  const line = section(panel, 'tongues', tr('Language', 'Lingua'));
  for (const [id, name] of [['en', 'English'], ['it', 'Italiano']] as const) {
    const b = document.createElement('button'), on = italian === (id === 'it');
    b.lang = id;
    b.textContent = name;
    b.setAttribute('aria-pressed', String(on));
    b.onclick = () => { if (!on) speak(id); };
    line.append(b);
  }
}

/**
 * The two round buttons at the top right and the one panel behind the first. The page fills the panel.
 * `refused` runs where the browser does not give the whole screen.
 */
export function corner(refused: () => void = () => {}, opening: () => void = () => {}) {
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
  const tune = button('tune', tr('Tune', 'Regola'), () => open(!!panel.hidden));
  tune.innerHTML = glyph('tune');
  tune.setAttribute('aria-controls', panel.id);
  function open(on: boolean) {
    if (on) opening();
    panel.hidden = !on;
    tune.setAttribute('aria-expanded', String(on));
  }
  open(false);
  // Where the browser has none (iPhone) the button is not shown at all.
  const fullscreen = () => void fill(!filled()).catch(refused);
  if (canFill()) {
    const full = button('full', tr('Full screen (Enter)', 'Schermo intero (Invio)'), fullscreen);
    const reflect = () => (full.innerHTML = glyph(filled() ? 'shrink' : 'full'));
    onFill(reflect);
    reflect();
  }
  document.body.append(box, panel);
  // A touch outside closes the panel. On the picture it does nothing else.
  window.addEventListener('pointerdown', (e) => {
    const at = e.target as Element;
    if (panel.hidden || at.closest('#tuning, #tune, dialog')) return;
    open(false);
    if (at.matches('canvas')) e.stopPropagation();
  }, true);
  return { box, panel, open, button, fullscreen: () => canFill() && fullscreen() };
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

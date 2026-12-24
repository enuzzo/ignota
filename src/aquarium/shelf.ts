import { italian as it } from '../ui/tongue';
import { drag } from '../ui/drag';
import { glyph as svg } from '../ui/icons';
import './shelf.css';
import type { Population } from './population';

/** One kind of animal on the shelf. */
export interface Card {
  id: string;
  name: string;
  /** Adult length in the tank, decimetres. It sets how large the portrait is beside the others. */
  size: number;
  /** How many come, or go, with one tap: a shoal, a pair, a loner. */
  step: number;
  most: number;
  /** Pictures to try in turn, or one drawn on request. */
  portrait: string[] | (() => Promise<HTMLCanvasElement>);
}

const glyph = (path: string) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
const icons = {
  minus: 'M6 12h12',
  plus: 'M6 12h12M12 6v12',
  empty: 'M3 5h18M5 5v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V5M12 9v7m-3-3 3 3 3-3',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-4',
  own: 'M3 11l9-7 9 7M6 9v11h12V9M9 15c1.5-2 4-2 5.5 0-1.5 2-4 2-5.5 0Zm5.5 0 1.5-1v2z',
};
const tr = (en: string, italian: string) => (it ? italian : en);
/** How long a cleared tank can be taken back, milliseconds. */
const regret = 8000;

/**
 * The animals themselves are the controls: a tap on a portrait adds a group, the count under it
 * goes both ways. The shelf stands where the other tanks were, so the water stays in sight.
 */
export function shelf(options: {
  cards: Card[];
  /** Who is in the tank now. */
  read: () => Population;
  /** Puts these animals in the tank and remembers them. */
  write: (next: Population) => void;
  /** A finger is on this animal: it may be wanted in a moment. Resolves when it can swim in. */
  ready: (id: string) => Promise<void>;
  /** Says who is still being made. */
  coming: (names: string[]) => void;
  /** The tank's own community. */
  own: () => Population;
  /** One more animal nobody has seen before, already waiting to be let in. */
  stranger: () => Card | undefined;
  /** Swimming places left for a card, whatever its own limit. */
  room: (card: Card) => number;
  close: () => void;
}) {
  const { read, write, own, room } = options;
  const root = document.createElement('section');
  root.id = 'shelf';
  root.className = 'chrome';
  root.hidden = true;
  root.setAttribute('aria-label', tr('Animals', 'Animali'));
  const cap = document.createElement('div');
  cap.className = 'cap';
  const row = document.createElement('ul');
  root.append(cap, row);
  document.body.append(root);

  const cards = new Map<string, { card: Card; item: HTMLElement; tally: HTMLOutputElement; add: HTMLButtonElement[]; less: HTMLButtonElement }>();
  let previous: { by: HTMLElement; tank: Population } | undefined, timer = 0;

  const button = (icon: keyof typeof icons, name: string, act: () => void) => {
    const b = document.createElement('button');
    b.innerHTML = glyph(icons[icon]);
    b.setAttribute('aria-label', name);
    b.title = name;
    b.onclick = act;
    return b;
  };
  function forget() {
    clearTimeout(timer);
    previous = undefined;
  }
  /** Changes the whole tank at once. For a moment the button that did it takes it back. */
  const wholesale = (id: string, icon: 'empty' | 'own', name: string, text: string, next: () => Population) => {
    const b = button(icon, text, () => {
      const back = previous?.by === b ? previous.tank : undefined, before = { ...read() };
      forget();
      if (!back) {
        previous = { by: b, tank: before };
        timer = window.setTimeout(() => {
          forget();
          reflect();
        }, regret);
      }
      write(back ?? next());
      reflect();
    });
    b.id = id;
    cap.append(b);
    return {
      show(able: boolean) {
        const back = previous?.by === b, label = back ? tr('Undo', 'Annulla') : name;
        b.innerHTML = glyph(icons[back ? 'undo' : icon]) + '<span>' + label + '</span>';
        b.title = back ? label : text;
        b.setAttribute('aria-label', b.title);
        b.classList.toggle('regret', back);
        b.disabled = !back && !able;
      },
    };
  };
  const clear = wholesale('empty-tank', 'empty', tr('Empty', 'Svuota'), tr('Empty the tank', 'Svuota la vasca'), () => ({}));
  const home = wholesale('own-community', 'own', tr('Original', 'Originale'), tr("The tank's own animals", 'Gli animali di questa vasca'), own);

  // The shelf stands where the strip was: its cross brings the strip back.
  const leave = button('minus', tr('Close', 'Chiudi'), options.close);
  leave.id = 'leave-shelf';
  leave.innerHTML = svg('close');
  cap.append(leave);

  function change(card: Card, by: number) {
    const now = { ...read() }, n = now[card.id] ?? 0;
    const next = Math.max(0, Math.min(n + by, card.most, n + Math.max(0, room(card))));
    if (next === n) return;
    if (next) now[card.id] = next;
    else delete now[card.id];
    forget();
    write(now);
    reflect();
  }

  function picture(card: Card, into: HTMLElement) {
    if (typeof card.portrait === 'function') {
      void card.portrait().then((canvas) => into.replaceChildren(canvas));
      return;
    }
    const image = new Image(), sources = [...card.portrait];
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    image.onerror = () => {
      const next = sources.shift();
      if (next) image.src = next;
    };
    image.src = sources.shift()!;
    into.append(image);
  }

  const unknown = document.createElement('li');
  unknown.className = 'unknown';
  function place(card: Card) {
    const item = document.createElement('li');
    item.dataset.id = card.id;
    // Lengths are compressed: beside a discus an ember tetra would be a speck.
    item.style.setProperty('--span', Math.min(1.1, card.size ** 0.45).toFixed(3));
    const add = button('plus', tr('Add', 'Aggiungi') + ' ' + card.name, () => change(card, card.step));
    add.className = 'portrait';
    add.addEventListener('pointerdown', () => options.ready(card.id));
    const frame = document.createElement('i');
    add.innerHTML = '<em></em>';
    add.querySelector('em')!.textContent = card.name;
    add.prepend(frame);
    picture(card, frame);
    const line = document.createElement('div'), tally = document.createElement('output');
    tally.setAttribute('aria-label', card.name);
    const less = button('minus', tr('Remove', 'Togli') + ' ' + card.name, () => change(card, -card.step));
    const more = button('plus', add.title, () => change(card, card.step));
    less.className = 'less';
    more.className = 'more';
    line.append(less, tally, more);
    item.append(add, line);
    if (unknown.parentNode) unknown.before(item);
    else row.append(item);
    cards.set(card.id, { card, item, tally, add: [add, more], less });
  }

  const summon = button('plus', tr('A new specimen', 'Un nuovo esemplare'), () => {
    const card = options.stranger();
    if (!card) return;
    place(card);
    change(card, 1);
  });
  summon.className = 'portrait';
  summon.innerHTML = '<i>' + glyph(icons.plus) + '</i><em>Ignota sp. nov.</em>';
  unknown.append(summon);

  /** Those wanted in the water whose body is still being made. A new kind takes a few seconds, and the visitor is told. */
  const awaited = new Map<string, string>();
  function expect(card: Card, item: HTMLElement) {
    if (awaited.has(card.id)) return;
    let here = false;
    void options.ready(card.id).then(() => {
      here = true;
      item.classList.remove('coming');
      if (awaited.delete(card.id)) options.coming([...awaited.values()]);
    });
    setTimeout(() => {
      if (here || !read()[card.id]) return;
      awaited.set(card.id, card.name);
      item.classList.add('coming');
      options.coming([...awaited.values()]);
    }, 150);
  }
  function reflect() {
    const now = read();
    let present = 0;
    for (const { card, item, tally, add, less } of cards.values()) {
      const n = now[card.id] ?? 0;
      present += n;
      item.classList.toggle('in', n > 0);
      if (n) expect(card, item);
      tally.value = n ? String(n) : '';
      less.disabled = !n;
      for (const b of add) b.disabled = n >= card.most || room(card) < 1;
    }
    root.classList.toggle('vacant', !present);
    clear.show(present > 0);
    const mine = own(), ids = new Set([...Object.keys(mine), ...Object.keys(now)]);
    home.show([...ids].some((id) => (mine[id] ?? 0) !== (now[id] ?? 0)));
  }

  drag(row);

  return {
    root,
    reflect,
    show(on: boolean) {
      if (on && !cards.size) {
        // Those at home come first. The order then stays put while the counts change.
        const now = read();
        for (const card of [...options.cards].sort((a, b) => Number(!!now[b.id]) - Number(!!now[a.id]))) place(card);
        row.append(unknown);
      }
      root.hidden = !on;
      document.body.classList.toggle('stocking', on);
      if (on) reflect();
    },
  };
}

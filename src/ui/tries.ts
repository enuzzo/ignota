import type { Item, World } from './worlds';

/**
 * What a tip of the guide does when somebody presses "try it": it goes where the thing is possible, and
 * presses the real control, ringed so that one finds it again. Nothing here does what a button does not.
 */
interface Try {
  /** Where it can be done. */
  worlds: World[];
  /** The control behind it. */
  control?: string;
  /** The control lives in the corner panel, and there behind this one. */
  panel?: boolean;
  behind?: string;
  /** Only ringed: what it does is the visitor's to want. */
  point?: boolean;
  /** Pressed inside the visitor's own tap: a phone lets nobody copy a moment later. */
  now?: boolean;
  /** Something only the page can do (acts). */
  act?: 'turn' | 'touch' | 'near' | 'carry' | 'widest';
}
const body: World[] = ['aquatic', 'terrestrial'], creatures: World[] = [...body, 'micro'], tanks: World[] = ['fresh', 'sea', 'ignota'];
const tries = {
  turn: { worlds: body, act: 'turn' },
  touch: { worlds: body, act: 'touch' },
  near: { worlds: body, act: 'near' },
  carry: { worlds: body, act: 'carry' },
  kin: { worlds: creatures, control: '#strip .form[aria-current]' },
  another: { worlds: creatures, control: '#new' },
  cross: { worlds: creatures, control: '#cross', panel: true },
  lens: { worlds: body, control: '#stop', panel: true, act: 'widest' },
  record: { worlds: creatures, control: '#tag' },
  micro: { worlds: ['micro'] },
  stock: { worlds: ['aquatic'], control: '#stock-tank', panel: true, point: true },
  link: { worlds: creatures, control: '#link', panel: true, point: true, now: true },
  photo: { worlds: creatures, control: '#still', panel: true, point: true },
  bare: { worlds: creatures, control: '#hide', panel: true },
  tank: { worlds: tanks },
  others: { worlds: tanks, control: '#another' },
  feed: { worlds: tanks, control: '#feed' },
  dusk: { worlds: tanks, control: '#lamp [data-light="1"]', panel: true },
  night: { worlds: ['ignota'], control: '#lamp [data-light="2"]', panel: true },
  eyes: { worlds: tanks, control: '[data-mode="pov"]', panel: true, behind: '#camera-menu' },
  shelf: { worlds: tanks, control: '#choose' },
  sound: { worlds: tanks, control: '#sound' },
  tour: { worlds: tanks, control: '#tour', panel: true },
} satisfies Record<string, Try>;
export type Trial = keyof typeof tries;

/** What only the page of a creature knows how to do; main.ts fills it in. */
export const acts: {
  turn?(): void; touch?(): void; near?(): void; carry?(): void; widest?(): void;
  /** Its colours, and the number they belong to. */
  coat?(): { skin: string; mark: string; tip: string; inner: string; seed: number } | null;
  /** Where the animal is on the screen. */
  subject?(): { x: number; y: number } | null;
} = {};

export interface Around { here(): Item | undefined; go(item: Item): void; draw(kinds: World[]): Item }
const KEY = 'ignota.try', isTank = (w?: World) => !!w && tanks.includes(w);

/** Marks a control for as long as it takes to see it. */
function ring(el: Element) {
  const r = el.getBoundingClientRect(), i = document.createElement('i');
  if (!r.width) return;
  i.className = 'ring';
  i.style.cssText = `left:${r.left - 7}px;top:${r.top - 7}px;width:${r.width + 14}px;height:${r.height + 14}px`;
  document.body.append(i);
  setTimeout(() => i.remove(), 3200);
}

const notes = {
  leave(id: Trial) { try { sessionStorage.setItem(KEY, `${id} ${Date.now()}`); } catch { /* It arrives all the same, only without the last step. */ } },
  /** Read once: a note left by a page that never opened must not wake up on another day. */
  take(): Trial | undefined {
    try {
      const [id, at] = (sessionStorage.getItem(KEY) ?? '').split(' ');
      sessionStorage.removeItem(KEY);
      return id in tries && Date.now() - Number(at) < 90_000 ? (id as Trial) : undefined;
    } catch { return undefined; }
  },
};
/** The part of a tip that has to happen in the very tap that asked for it. */
export function atOnce(id: Trial, around: Around) {
  const t: Try = tries[id], here = around.here()?.world;
  if (t.now && here && t.worlds.includes(here)) document.querySelector<HTMLElement>(t.control!)?.click();
}

export function perform(id: Trial, around: Around, arrived = false) {
  const t: Try = tries[id], here = around.here()?.world, possible = !!here && t.worlds.includes(here);
  const tuning = document.getElementById('tuning'), tune = document.getElementById('tune'), opened = possible && !!t.panel && !!tuning?.hidden;
  // Opening the panel also brings its controls up to date.
  if (opened) tune?.click();
  const el = t.control ? document.querySelector<HTMLButtonElement>(t.control) : null;
  // A tank with nobody to feed or to follow has its control off: fresh water always has a school.
  // A creature that is already in the tank has none: another one of its world will do.
  const lacking = possible && !arrived && !!el && (isTank(here) ? el.disabled || el.hidden : el.hidden);
  if (!possible || lacking) {
    if (opened) tune?.click();
    if (arrived) return;
    // Between creatures the page stays; a tank is another page, which finds the note (pending).
    const stays = !isTank(here) && !isTank(t.worlds[0]);
    if (!stays) notes.leave(id);
    around.go(around.draw(lacking && isTank(here) ? ['fresh'] : t.worlds));
    if (stays) setTimeout(() => perform(id, around, true), 900);
    return;
  }
  if (t.behind && !el?.getClientRects().length) document.querySelector<HTMLElement>(t.behind)?.click();
  el?.scrollIntoView({ block: 'nearest' });
  // First where it is, then what it does.
  setTimeout(() => {
    if (el) ring(el);
    if (t.act) setTimeout(() => acts[t.act!]?.(), el ? 500 : 0);
    // What is on already stays on.
    else if (el && !t.point && el.ariaPressed !== 'true') setTimeout(() => el.click(), 700);
    // Out of the way of what it has just changed.
    if (opened && !t.point) setTimeout(() => { if (!tuning!.hidden) tune!.click(); }, t.act ? 5200 : 2300);
  }, 260);
}

/** Finishes what was asked on another page, if this is where it was to happen. */
export function pending(around: Around) {
  const id = notes.take(), here = around.here()?.world;
  if (!id || !here || !(tries[id] as Try).worlds.includes(here)) return false;
  setTimeout(() => perform(id, around, true), 900);
  return true;
}

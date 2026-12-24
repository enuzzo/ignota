import './story.css';
import type { Story } from '../main';
import { gaitOf } from '../aquarium/gaits';
import { italian, speak } from '../ui/tongue';
import { sheetFor, type Sheet } from './colours';
import { blob, canvas, clamp, drag, fishFrom, mix, smooth, still, TAU, type Pen, type Wave } from './flat';
import { reels } from './reels';
import { makeSchool } from './school';
import { words } from './words';

/**
 * How a creature is made, told by the thing itself. One living animal, cut out of its picture by the
 * engine (`?cutout`, render/cutout.ts), stands on flat colours chosen by its own; the chapters scroll
 * behind it. The engine runs in a frame that never takes the hand, so the page can always be
 * scrolled: what a finger means is passed on (main.ts, `presenter`).
 */
const SHELL = 1000687, MEDUSA = 1034491, FIRST = 1034493;
const query = new URLSearchParams(location.search), home = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(q: string, e: ParentNode = document) => e.querySelector<T>(q)!;
const small = matchMedia('(max-width: 760px)');
const read = () => { const n = Number(/^#(\d{1,7})$/.exec(location.hash)?.[1]); return Number.isSafeInteger(n) && location.hash.length > 1 ? n : 0; };
document.documentElement.lang = italian ? 'it' : 'en';
document.title = words.title;

const range = (i: number, min: number, max: number, step: number) => `<label>${words.dials[i]}<output></output><input type="range" min="${min}" max="${max}" step="${step}"></label>`;
document.body.insertAdjacentHTML('afterbegin', `
<main>
<section id="number"><div class="screen"><div class="wash"></div>
  <div class="top"><a href="${home}">Vita Ignota</a><button id="tongue" lang="${italian ? 'en' : 'it'}">${words.other}</button></div>
  <h1 class="unseen">${words.title}</h1><div class="digits" role="group"></div>
  <div class="foot"><p>${words.hero}</p><div class="side"><span class="name" aria-live="polite">&nbsp;</span><button class="solid" id="chance">${words.chance}</button></div></div>
</div></section>
<section id="shell">
  <div id="birth"><div class="screen"><ol class="steps">${words.birth.map(([a, b]) => `<li><h2>${a}</h2><p class="lead">${b}</p></li>`).join('')}</ol></div></div>
  <div id="dials"><div class="screen side-by"><div class="words"><h2>${words.shell}</h2><p class="lead">${words.shellText}</p>
    <div class="dials">${range(0, 1.35, 3.4, 0.01)}${range(1, 0.03, 0.72, 0.01)}${range(2, 0, 3.6, 0.02)}</div></div><div class="kin"></div></div></div>
</section>
<section id="swim"><div class="screen"><canvas class="water"></canvas><div class="over"><div class="words"><h2>${words.swim}</h2></div>
  <div class="foot"><p>${words.swimText}</p><div class="pick" role="group"></div></div></div></div></section>
<section id="school"><div class="screen"><canvas class="water"></canvas><div class="over"><div class="words"><h2>${words.school}</h2></div>
  <div class="foot"><p>${words.schoolText}</p><div class="pick" role="group" aria-label="${words.follows}"><span>${words.follows}</span></div></div></div></div></section>
<section id="pulse"><div class="screen"><canvas class="water"></canvas><div class="over"><div class="words"><h2>${words.pulse}</h2></div>
  <div class="foot"><p>${words.pulseText}</p><span class="name"></span></div></div></div></section>
<section id="light"><div class="screen"><div class="words over"><h2>${words.light}</h2></div>
  <div class="plaque"><b class="name"></b><p>${words.lightText}</p><label class="iris">${words.stop}<output></output><input type="range" min="0" max="5" step="1"></label>
  <div class="goes"><a class="solid" id="meet">${words.meet}</a><a href="${home}?aquarium">${words.tanks}</a></div></div>
</div></section>
<div id="rail"><div id="perch"><div><iframe tabindex="-1" aria-hidden="true" title="" allow="fullscreen"></iframe><canvas aria-hidden="true"></canvas></div></div></div>
</main>`);
$('#tongue').onclick = () => speak(italian ? 'en' : 'it');

// ----- the animal ---------------------------------------------------------------------------
const frame = $<HTMLIFrameElement>('#rail iframe'), rail = $('#rail'), shift = $('#perch > div');
let live: Story | null = null, seed = read() || FIRST;

/** Where the animal stands: the chapter, what is in it, and how far aside, on a wide and on a narrow page. */
interface Place { id: string; who: () => number; wide: [x: string, y: string, scale?: number]; narrow: [x: string, y: string, scale?: number]; arrive?(sheet: Sheet, born: Born): void; leave?(): void }
type Born = NonNullable<ReturnType<Story['grow']>>;
const paint = (id: string, sheet: Sheet) => { const s = $('#' + id).style; s.setProperty('--page', sheet.page); s.setProperty('--ink', sheet.ink); };
const inks = (id: string) => { const s = getComputedStyle($('#' + id)); return { page: s.getPropertyValue('--page').trim(), ink: s.getPropertyValue('--ink').trim() }; };
const places: Place[] = [
  { id: 'number', who: () => seed, wide: ['0', '0'], narrow: ['0', '9svh'], arrive: (sheet, born) => { flood(sheet); $('#number .name').textContent = born.name; } },
  { id: 'shell', who: () => SHELL, wide: ['20.5vw', '0', 0.88], narrow: ['0', '13svh'], arrive: (sheet) => { paint('shell', sheet); aslant = 0; birth(); }, leave: () => live?.uncover(9, 9) },
  { id: 'pulse', who: () => MEDUSA, wide: ['23vw', '3svh'], narrow: ['0', '1svh', 0.8], arrive: (sheet, born) => { paint('pulse', sheet); $('#pulse .name').textContent = born.name; } },
  { id: 'light', who: () => seed, wide: ['15vw', '0'], narrow: ['0', '0'], arrive: (sheet, born) => { paint('light', sheet); $('#light .name').textContent = born.name; reveal(); }, leave: () => { live?.porthole(false); live?.open(0); live?.stop(8); } },
];
/** Whether the photograph has opened as far as the corners. */
let lit = false;
let place: Place | null = null, shown = '', moving = 0;

/** The page under the number: the new colour spreads from the digit that was turned. */
let source: DOMRect | null = null;
function flood(sheet: Sheet) {
  const wash = $('.wash'), el = $('#number');
  const before = inks('number');
  paint('number', sheet);
  if (still || before.page === sheet.page || scrollY > innerHeight) { wash.classList.remove('go'); return; }
  // The old colour goes behind, the new one opens over it.
  el.querySelector<HTMLElement>('.screen')!.style.background = before.page;
  wash.classList.remove('go');
  wash.style.background = sheet.page;
  const r = source ?? new DOMRect(innerWidth / 2, innerHeight / 2);
  wash.style.setProperty('--cx', r.x + r.width / 2 + 'px');
  wash.style.setProperty('--cy', r.y + r.height / 2 + scrollY + 'px');
  void wash.offsetWidth;
  wash.classList.add('go');
}

function stand(p: Place) {
  const r = $('#' + p.id), [x, y, k = 1] = small.matches ? p.narrow : p.wide;
  rail.style.top = r.offsetTop + 'px';
  rail.style.height = r.offsetHeight + 'px';
  shift.style.setProperty('--x', x);
  shift.style.setProperty('--y', y);
  shift.style.setProperty('--k', String(k));
}
/** Brings the animal of a chapter: the one before goes, the new one is built behind the page, and comes. */
function bring(p: Place) {
  if (!live || turning) return;
  const coil = p.id === 'shell' ? dialled() : undefined, want = `${p.id} ${p.who()} ${coil ? Object.values(coil).join() : ''}`;
  if (want === shown) return;
  const first = !shown;
  if (place !== p) place?.leave?.();
  place = p;
  shown = want;
  frame.classList.remove('here');
  clearTimeout(moving);
  moving = window.setTimeout(() => {
    stand(p);
    doze();
    const land = p.id === 'light';
    let born = live!.grow(p.who(), coil);
    if (!born) return;
    if (land && born.land) { live!.open(0); live!.porthole(true); born = live!.grow(p.who())!; }
    const sheet = sheetFor(born.coat, p.who());
    live!.sheet(sheet.page, sheet.ink);
    p.arrive?.(sheet, born);
    stamp();
    requestAnimationFrame(() => requestAnimationFrame(() => frame.classList.add('here')));
  }, first || still ? 0 : 170);
}

/** Where an element begins on the page, whatever holds it. */
const topOf = (el: Element) => el.getBoundingClientRect().top + scrollY;
/** How far the visitor has scrolled through a tall chapter, 0 to 1. */
const through = (el: HTMLElement) => clamp((scrollY - topOf(el)) / (el.offsetHeight - innerHeight));

/** Which chapter the middle of the window is in, and whether the animal can be seen at all. */
let near = '';
function look() {
  const middle = scrollY + innerHeight / 2;
  const at = [...document.querySelectorAll<HTMLElement>('main > section')].find((s) => middle < s.offsetTop + s.offsetHeight)?.id ?? 'light';
  if (at !== near) { near = at; stamp(); }
  const p = places.find((q) => q.id === at);
  if (p) bring(p);
  doze();
  if (place?.id === 'shell') birth();
  if (place?.id === 'light') reveal();
}
const doze = () => { const box = rail.getBoundingClientRect(); live?.rest(!place || box.bottom < 0 || box.top > innerHeight); };
const stamp = () => document.body.style.setProperty('--stamp', near === 'light' && lit ? '#fff' : near ? inks(near).ink : '');
addEventListener('scroll', look, { passive: true });
new ResizeObserver(() => { if (place) stand(place); look(); }).observe(document.body);

/** What a finger or a mouse means to the animal: a drag turns it, a tap touches it, passing by catches its eye. */
function hand(el: HTMLElement) {
  let x = 0, y = 0, far = 0;
  const inside = (e: PointerEvent): [number, number] => { const r = frame.getBoundingClientRect(), k = innerWidth / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const free = (e: Event) => !(e.target as Element).closest('button, input, a, label, .digit, .plaque');
  el.style.touchAction = 'pan-y';
  el.addEventListener('pointerdown', (e) => { if (e.button || !free(e)) return; el.setPointerCapture(e.pointerId); x = e.clientX; y = e.clientY; far = 0; });
  el.addEventListener('pointermove', (e) => {
    if (!el.hasPointerCapture(e.pointerId)) { if (e.pointerType === 'mouse') live?.glance(...inside(e)); return; }
    far += Math.hypot(e.clientX - x, e.clientY - y);
    if (far > 5) spinBy(e.clientX - x, e.pointerType === 'mouse' ? e.clientY - y : 0);
    x = e.clientX; y = e.clientY;
  });
  el.addEventListener('pointerup', (e) => { if (el.hasPointerCapture(e.pointerId) && far <= 5) live?.poke(...inside(e)); });
}
const spinBy = (dx: number, dy: number) => live?.turn(dx * 0.0075, dy * 0.005);
for (const id of ['number', 'birth', 'dials', 'pulse', 'light']) hand($(`#${id} .screen`));

// ----- one: the number ----------------------------------------------------------------------
const wheel = reels($('.digits'), seed, (n, from) => settle(n, from), spinBy);
function settle(n: number, from?: DOMRect) {
  source = from ?? null;
  seed = n;
  history.replaceState(null, '', '#' + n);
  $<HTMLAnchorElement>('#meet').href = `${home}#${n}`;
  if (place?.id === 'number' || place?.id === 'light') bring(place);
}
$('#chance').onclick = () => { const n = 1000000 + Math.floor(Math.random() * 9000000); wheel.spin(); setTimeout(() => { wheel.land(n); settle(n, $('#chance').getBoundingClientRect()); }, still ? 0 : 420); };
addEventListener('hashchange', () => { arrive(); const n = read(); if (n && n !== seed) { wheel.show(n); settle(n); } });
$<HTMLAnchorElement>('#meet').href = `${home}#${seed}`;

// ----- two: the birth of a shell --------------------------------------------------------------
type Coil = { W: number; D: number; T: number };
const OWN: Coil = { W: 1.92, D: 0.56, T: 0 };
const bones = $<HTMLCanvasElement>('#perch canvas'), steps = [...document.querySelectorAll('.steps li')];
let told = -1, progress = 1, aslant = 0;
/** The shell under the visitor's hand: only its rings while a dial moves, then the body closes over them again. */
let turning = false, closing = 0;
type Rings = ReturnType<Story['cage']>;
/** Where the visitor has scrolled to in the birth, and what of the animal is there by then. */
function birth() {
  const el = $('#birth'), p = through(el);
  progress = p;
  const k = p < 0.13 ? 0 : p < 0.34 ? 1 : p < 0.55 ? 2 : p < 0.76 ? 3 : 4;
  if (k !== told) { told = k; steps.forEach((s, i) => s.classList.toggle('on', i === k)); }
  if (place?.id !== 'shell' || !live) return;
  if (small.matches) {
    // On a narrow page the dials need the lower half: the shell goes up as they come in.
    const t = smooth(1, 0, $('#dials').getBoundingClientRect().top / innerHeight);
    // The title waits until the shell has left it the room.
    for (const el of document.querySelectorAll<HTMLElement>('#dials :is(h2, .lead)')) el.style.opacity = String(smooth(0.72, 0.98, t));
    shift.style.setProperty('--y', mix(13, -2, t) + 'svh');
    shift.style.setProperty('--k', String(mix(1, 0.84, t)));
  }
  if (turning || closing) return;
  const clay = 2 * clamp((p - 0.55) / 0.19), skin = 2 * clamp((p - 0.76) / 0.18);
  live.uncover(skin >= 2 ? 9 : clay, skin >= 2 ? 9 : skin);
  // The rings are looked at from the side, or they would be only lines; the shell then turns to its best face.
  const side = -0.85 * smooth(0.3, 0.45, p) * (1 - smooth(0.6, 0.9, p));
  if (side !== aslant) { live.turn(side - aslant, 0); aslant = side; }
}
canvas(bones, (x) => {
  if (place?.id !== 'shell' || !live) return;
  if (turning) { live.uncover(0, 0); bare(x, live.wire(SHELL, now, small.matches ? 90 : 170), 1, 1, 0); return; }
  if (closing) {
    const t = (performance.now() - closing) / 1300, clay = 2 * smooth(0, 0.62, t), skin = 2 * smooth(0.38, 1, t);
    if (t >= 1) closing = 0;
    live.uncover(t >= 1 ? 9 : clay, t >= 1 ? 9 : skin);
    if (clay < 1) bare(x, live.cage(small.matches ? 8 : 4), 1, 1, clay);
    return;
  }
  if (progress > 0.96) return;
  // Eyes and horns grow on after the first frames: they are put away again.
  birth();
  if (progress > 0.8 || !frame.classList.contains('here')) return;
  const p = progress;
  bare(x, live.cage(small.matches ? 8 : 4), clamp((p - 0.13) / 0.2), clamp((p - 0.34) / 0.2), clamp((p - 0.55) / 0.19) * 2, p < 0.13 ? 1 : 1 - smooth(0.32, 0.4, p));
});
/** The point, the line and the rings in the ink of the page: how far each has come, and from where on the clay hides them. */
function bare(x: Pen, rings: Rings, line: number, thread: number, clay: number, swell = 0) {
  if (!rings.length) return;
  const { ink } = inks('shell'), slim = small.matches ? 0.6 : 1;
  x.strokeStyle = x.fillStyle = ink;
  x.lineCap = x.lineJoin = 'round';
  // The point, then the line it draws as it goes: thin where the shell is young.
  const end = line * (rings.length - 1), stop = Math.floor(end);
  let tip = rings[0];
  if (line > 0) {
    for (let i = 1; i < stop; i++) {
      const o = rings[i - 1], a = rings[i], b = rings[i + 1];
      if (b.born < clay) continue;
      x.lineWidth = slim * mix(3, 9, a.born) * (1 - 0.6 * thread);
      x.beginPath(); x.moveTo((o.x + a.x) / 2, (o.y + a.y) / 2); x.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); x.stroke();
    }
    const a = rings[stop], b = rings[Math.min(stop + 1, rings.length - 1)];
    tip = { ...a, x: mix(a.x, b.x, end - stop), y: mix(a.y, b.y, end - stop) };
    if (stop > 0 && a.born >= clay) { const o = rings[stop - 1]; x.lineWidth = slim * mix(3, 9, a.born) * (1 - 0.6 * thread); x.beginPath(); x.moveTo((o.x + a.x) / 2, (o.y + a.y) / 2); x.quadraticCurveTo(a.x, a.y, tip.x, tip.y); x.stroke(); }
  }
  if (swell > 0) { x.beginPath(); x.arc(tip.x, tip.y, (13 + (!line && !still ? 5 * Math.sin(performance.now() / 260) : 0) + 9 * line) * swell * mix(1, slim, line), 0, TAU); x.fill(); }
  // The rings, each opening as its turn comes; the clay covers them again.
  const upto = thread * (rings.length + 5);
  rings.forEach((r, i) => {
    const wide = smooth(0, 1, (upto - i) / 5);
    if (!wide || r.born < clay) return;
    for (const near of [0, 1]) {
      x.lineWidth = (near ? 2.4 : 1) * slim;
      x.beginPath();
      let on = false;
      for (let j = 0; j < r.points.length; j += 3) {
        const px = mix(r.x, r.points[j], wide), py = mix(r.y, r.points[j + 1], wide);
        if (r.points[j + 2] !== near) { if (on) x.lineTo(px, py); on = false; continue; }
        if (on) x.lineTo(px, py); else x.moveTo(px, py);
        on = true;
      }
      x.stroke();
    }
  });
}

// ----- three: three dials ---------------------------------------------------------------------
const KIN: [number, Coil][] = [[1000686, { W: 2.45, D: 0.18, T: 0 }], [SHELL, OWN], [1000537, { W: 1.92, D: 0.7, T: 0.05 }], [1000371, { W: 1.43, D: 0.42, T: 3.2 }]];
const dials = [...document.querySelectorAll<HTMLInputElement>('.dials input')], outs = [...document.querySelectorAll<HTMLOutputElement>('.dials output')], keys = ['W', 'D', 'T'] as const;
const now: Coil = { ...OWN }, aim: Coil = { ...OWN };
const said = (v: number) => v.toFixed(2).replace('.', italian ? ',' : '.');
let gliding = false, touchedAt = 0;
/** The visitor's own shell, once the dials have moved. */
const dialled = () => (keys.every((k) => now[k] === OWN[k]) ? undefined : { ...now });
const say = () => {
  keys.forEach((k, i) => { dials[i].value = String(aim[k]); outs[i].textContent = said(aim[k]); });
  kinButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(keys.every((k) => Math.abs(KIN[i][1][k] - aim[k]) < 0.006))));
};
/** The rings go to the new numbers through all those between; once they rest, the shell is built. */
function glide() {
  let far = 0;
  for (const k of keys) { const d = aim[k] - now[k]; far += Math.abs(d); now[k] = still || Math.abs(d) < 0.004 ? aim[k] : now[k] + d * 0.22; }
  turning = true;
  if (far > 0 || performance.now() - touchedAt < 160) { requestAnimationFrame(glide); return; }
  gliding = turning = false;
  // The visitor may have gone on while the rings were turning.
  look();
  if (place?.id !== 'shell' || !live) return;
  live.grow(SHELL, dialled());
  shown = `shell ${SHELL} ${Object.values(dialled() ?? {}).join()}`;
  aslant = 0;
  closing = still ? 0 : performance.now();
  if (closing) live.uncover(0, 0); else birth();
}
const start = () => { say(); touchedAt = performance.now(); if (!gliding) { gliding = true; requestAnimationFrame(glide); } };
const spiral = (x: Pen, w: number, c: Coil) => {
  // Raup's coil from its axis, or from the side when it climbs.
  const pts: [number, number, number][] = [], turns = clamp(Math.log(16) / Math.log(c.W), 2.1, 7), lean = smooth(0.2, 1.8, c.T) * Math.PI / 2;
  for (let i = Math.ceil(turns * 26); i >= 0; i--) { const th = i / 26 * TAU, r = c.W ** (-th / TAU), a = -Math.PI / 2 - th; pts.push([r * Math.cos(a), r * Math.sin(a) * Math.cos(lean) - c.T * (1 - r) * Math.sin(lean), r * (1 - c.D) / (1 + c.D)]); }
  const l = Math.min(...pts.map((p) => p[0] - p[2])), r = Math.max(...pts.map((p) => p[0] + p[2])), t = Math.min(...pts.map((p) => p[1] - p[2])), b = Math.max(...pts.map((p) => p[1] + p[2])), k = w * 0.66 / Math.max(r - l, b - t);
  for (const [px, py, pr] of pts) { x.beginPath(); x.arc(w / 2 + (px - (l + r) / 2) * k, w / 2 + (py - (t + b) / 2) * k, Math.max(0.7, pr * k * 0.86), 0, TAU); x.fill(); }
};
const kinButtons = KIN.map(([n, c]) => {
  const b = document.createElement('button'), el = document.createElement('canvas');
  b.setAttribute('aria-label', words.kin(n));
  b.append(el);
  b.onclick = () => { Object.assign(aim, c); start(); };
  $('.kin').append(b);
  canvas(el, (x, w) => { x.fillStyle = getComputedStyle(b).color; spiral(x, w, c); });
  return b;
});
dials.forEach((d, i) => { d.oninput = () => { aim[keys[i]] = Number(d.value); start(); }; });
say();

// ----- four: the wave ---------------------------------------------------------------------------
const waveOf = (id: string): Wave => { const { onset, lag, displacement } = gaitOf(id, 0.24).wave; return { onset, lag, displacement }; };
const g = waveOf('danio'), want = { ...g };
const pool = $<HTMLCanvasElement>('#swim .water');
const picks = Object.entries(words.gaits).map(([id, name]) => {
  const b = document.createElement('button');
  b.textContent = name;
  b.onclick = () => { Object.assign(want, waveOf(id)); chosen(id); };
  $('#swim .pick').append(b);
  return { id, b };
});
const chosen = (id: string) => picks.forEach((p) => p.b.setAttribute('aria-pressed', String(p.id === id)));
chosen('danio');
drag(pool, (a, b) => { want.lag = mix(0.6, 6.4, a); want.displacement = mix(0.34, 0.03, b); chosen(''); });
/** Place across and down, and length as a share of the width. */
const WIDE = [[0.04, 0.67, 0.38], [0.72, 0.37, 0.22], [0.5, 0.58, 0.29], [0.43, 0.85, 0.2], [0.79, 0.13, 0.13], [0.79, 0.73, 0.23]], TALL = [[0.05, 0.4, 0.62], [0.44, 0.52, 0.4], [0.04, 0.63, 0.46], [0.52, 0.72, 0.4]];
let beat = 0;
canvas(pool, (x, w, h, dt) => {
  if (!still) beat += dt * TAU * 1.05;
  g.lag += (want.lag - g.lag) * 0.12; g.displacement += (want.displacement - g.displacement) * 0.12; g.onset += (want.onset - g.onset) * 0.12;
  x.fillStyle = inks('swim').ink;
  (small.matches ? TALL : WIDE).forEach(([a, b, s], i) => { x.save(); x.translate(a * w, b * h); x.scale(s * w, s * w); drawFish(x, beat * (1.5 - s * 1.2) + i * 1.9, g, inks('swim').page); x.restore(); });
});
function drawFish(x: Pen, phase: number, wave: Wave, eye: string, n = 48) {
  const f = fishFrom(phase, wave, 0.1, n), ink = x.fillStyle;
  for (const shape of [...f.oars, f.body]) { blob(x, shape); x.fill(); }
  x.fillStyle = eye;
  for (const [ex, ey] of f.eyes) { x.beginPath(); x.arc(ex, ey, 0.013, 0, TAU); x.fill(); }
  x.fillStyle = ink;
}

// ----- five: the school --------------------------------------------------------------------------
const sea = $<HTMLCanvasElement>('#school .water');
let school: ReturnType<typeof makeSchool> | null = null, scale = 180, rings: { x: number; z: number; t: number }[] = [], chief = 0;
const follow = [0, 1, 2].map((k) => {
  const b = document.createElement('button');
  b.textContent = String(k);
  b.onclick = () => { if (school) school.follows = k; tick(k); };
  $('#school .pick').append(b);
  return b;
});
const tick = (k: number) => follow.forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
tick(2);
canvas(sea, (x, w, h, dt) => {
  scale = small.matches ? 128 : clamp(w / 7.8, 140, 230);
  const wide = w / scale, deep = h / scale;
  const first = !school;
  school ??= makeSchool(small.matches ? 30 : 56, wide, deep);
  school.wide = wide; school.deep = deep;
  school.rocks = rocks.map((r) => r.map((v) => v / scale));
  if (first) for (let i = 0; i < 420; i++) school.step(1 / 60);
  if (!still) school.step(dt);
  const { page, ink } = inks('school'), one = school.fish[chief];
  x.strokeStyle = x.fillStyle = ink;
  rings = rings.filter((r) => (r.t += dt) < 0.9);
  for (const r of rings) { x.globalAlpha = 1 - r.t / 0.9; x.lineWidth = 5; x.beginPath(); x.arc(r.x * scale, r.z * scale, scale * (0.2 + 1.3 * r.t), 0, TAU); x.stroke(); }
  x.globalAlpha = 1;
  // One of them shows whom it follows.
  const sun = one.length * scale * 0.82;
  [one.first, one.second].slice(0, school.follows).forEach((j, k) => { if (j < 0) return; const o = school!.fish[j]; x.lineWidth = k ? 4 : 8; x.beginPath(); x.moveTo(one.x * scale, one.z * scale); x.lineTo(o.x * scale, o.z * scale); x.stroke(); });
  x.beginPath(); x.arc(one.x * scale, one.z * scale, sun, 0, TAU); x.fill();
  for (const f of school.fish) {
    x.save(); x.translate(f.x * scale, f.z * scale); x.rotate(Math.atan2(f.hz, f.hx) + Math.PI); x.scale(f.length * scale, f.length * scale); x.translate(-0.58, 0);
    x.fillStyle = f === one ? page : ink;
    drawFish(x, f.phase, SMALL, f === one ? ink : page, 20);
    x.restore();
  }
});
const SMALL = waveOf('danio');
/** The words on the water: the fish go round them as they go round stones. */
let rocks: number[][] = [];
new ResizeObserver(() => {
  const o = sea.getBoundingClientRect();
  rocks = [...document.querySelectorAll('#school h2, #school .foot p, #school .pick')].map((e) => { const r = e.getBoundingClientRect(); const low = r.top > o.top + o.height / 2; return [r.left - o.left - 18, low ? r.top - o.top - 14 : -9e3, r.right - o.left + 18, low ? 9e3 : r.bottom - o.top + 14]; });
}).observe($('#school .screen'));
sea.style.touchAction = 'pan-y';
sea.addEventListener('click', (e) => { const r = sea.getBoundingClientRect(), x = (e.clientX - r.left) / scale, z = (e.clientY - r.top) / scale; school?.scare(x, z); rings.push({ x, z, t: 0 }); });

// ----- six: the pulse -----------------------------------------------------------------------------
let past: number[] = [];
canvas($<HTMLCanvasElement>('#pulse .water'), (x, w, h, dt) => {
  if (place?.id !== 'pulse') return;
  const step = 1 / 60, across = 6.5, count = Math.round(across / step);
  const s = live?.stroke();
  // As many samples as time has passed, so that a slow screen does not press the hills together.
  for (let i = Math.max(dt > 0 ? 1 : 0, Math.round(dt / step)); i > 0; i--) past.push(s?.closed ?? 0);
  past = past.slice(-count);
  x.fillStyle = inks('pulse').ink;
  x.beginPath();
  const base = $('#pulse .foot').offsetTop - h * 0.05, tall = h * 0.3, mid = w * (small.matches ? 0.5 : 0.73), now = Math.max(0, past[past.length - 1] ?? 0);
  x.moveTo(w, h);
  x.lineTo(w, base);
  // Ahead of the present the hill has not happened yet: only its front.
  const front = Math.min(w - mid, w * 0.07);
  for (let i = 24; i > 0; i--) x.lineTo(mid + front * i / 24, base - tall * now * smooth(1, 0, i / 24));
  // The present stands under the animal; the past runs off to the left.
  for (let i = 0; i <= past.length; i++) { const v = past[past.length - 1 - i] ?? 0; x.lineTo(mid - i * step / across * w, base - tall * Math.max(v, 0)); }
  x.lineTo(0, base);
  x.lineTo(0, h); x.closePath(); x.fill();
});

// ----- seven: the light ---------------------------------------------------------------------------
const STOPS = [2.8, 4, 5.6, 8, 11, 16], iris = $<HTMLInputElement>('.iris input'), f = $<HTMLOutputElement>('.iris output');
const aperture = () => { const stop = STOPS[STOPS.length - 1 - Number(iris.value)]; f.textContent = 'f/' + String(stop).replace('.', italian ? ',' : '.'); return stop; };
iris.value = '2';
iris.oninput = () => live?.stop(aperture());
aperture();
function reveal() {
  if (place?.id !== 'light' || !live) return;
  const p = through($('#light')), full = Math.hypot(innerWidth / innerHeight, 1) / 2 + 0.03;
  const r = smooth(0.12, 0.66, p) * full;
  // It stands beside the words, and takes the middle as the picture opens.
  if (!small.matches) shift.style.setProperty('--x', 15 * (1 - smooth(0.06, 0.5, p)) + 'vw');
  live.open(r);
  $('#light .words').style.opacity = String(1 - smooth(0.14, 0.3, p));
  $('.plaque').classList.toggle('on', p > 0.6);
  if (lit !== p > 0.45) { lit = p > 0.45; stamp(); }
}

/** A link may name a chapter (ui/guide.ts). */
function arrive() {
  const at = /^#([a-z]+)$/.exec(location.hash)?.[1], el = at && document.getElementById(at);
  if (el) scrollTo(0, topOf(el));
}
arrive();

// ----- the engine arrives -------------------------------------------------------------------------
wheel.spin();
const pass = ['webgl', 'tier'].filter((k) => query.has(k)).map((k) => `&${k}=${encodeURIComponent(query.get(k)!)}`).join('');
frame.src = `${home}?cutout${pass}#${seed}`;
let asked = 0;
const wait = () => {
  const story = (frame.contentWindow as unknown as { __ignota?: { story?: Story } } | null)?.__ignota?.story;
  if (!story) {
    // No engine, or a very slow one: the wheels stop and can be turned, and the animal may still come.
    const lost = frame.contentDocument?.querySelector('#genesis.failed, body[data-error]');
    if (++asked === 400 || (lost && asked < 400)) { asked = 400; wheel.land(seed); }
    if (!lost) setTimeout(wait, asked < 400 ? 60 : 500);
    return;
  }
  live = story;
  if (asked < 400) wheel.land(seed);
  look();
  if (!place) { stand(places[0]); }
};
wait();
Object.assign(window, { __story: { get live() { return live; }, get place() { return place?.id; }, get school() { return school; } } });

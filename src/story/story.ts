import css from './story.css?inline';
import { gaitOf } from '../aquarium/gaits';
import { italian, speak } from '../ui/tongue';
import { birth } from './birth';
import { bare, coilOf, placed, raup, sign, type Coil, type Ring } from './coil';
import { shelf, type Sheet } from './colours';
import { engine as makeEngine, type Stage } from './engine';
import { blob, canvas, clamp, drag, fishFrom, mix, smooth, still, TAU, type Pen, type Wave } from './flat';
import { reels } from './reels';
import { makeSchool } from './school';
import { settle } from './settle';
import { circleIn, cutout, FIRST, known, MEDUSA, nameOf, photograph, SHELL, stills, whole } from './stills';
import { words } from './words';

/**
 * How a creature is made, told by the thing itself: seven chapters on flat colours chosen by their animals. Everything on the page
 * is complete as soon as its words are: the animals are stills taken from the engine (stills.ts) and the drawings are drawn here.
 * Then the engine comes in the background, and in the chapter on the screen the still begins to live (engine.ts). The page scrolls
 * like any other and settles softly on its chapters (settle.ts).
 */
const query = new URLSearchParams(location.search), home = import.meta.env.BASE_URL;
const $ = <T extends HTMLElement>(q: string, e: ParentNode = document) => e.querySelector<T>(q)!;
const small = matchMedia('(max-width: 760px)');
const read = () => { const n = Number(/^#(\d{1,7})$/.exec(location.hash)?.[1]); return Number.isSafeInteger(n) && location.hash.length > 1 ? n : 0; };
/**
 * The styles travel with the script and are there before the first element. In a file of their own they came after it now and then:
 * Safari measured the page without them, found a picture wider than the window and kept the whole page shrunk (iPad, December 2026).
 */
document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
document.documentElement.lang = italian ? 'it' : 'en';
document.title = words.title;

/** The three other shells of the dials, and the one of the birth among them. */
const OWN: Coil = { W: 1.92, D: 0.56, T: 0 };
const KIN: [number, Coil, string][] = [[1000686, { W: 2.45, D: 0.18, T: 0 }, 'coil0'], [SHELL, OWN, 'shell'], [1000537, { W: 1.92, D: 0.7, T: 0.05 }, 'coil2'], [1000371, { W: 1.43, D: 0.42, T: 3.2 }, 'coil3']];
const range = (i: number, min: number, max: number, step: number) => `<label>${words.dials[i]}<output></output><input type="range" min="${min}" max="${max}" step="${step}"></label>`;
const pictures = ['', '', '', cutout('clay', 90, 62, true), cutout('clay', 90, 62, true) + cutout('skin', 90, 62, true)];
document.body.insertAdjacentHTML('afterbegin', `
<a id="back" href="${home}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg><span></span></a>
<main>
<section id="number" class="screen stop"><div class="wash"></div>
  <button id="tongue" lang="${italian ? 'en' : 'it'}">${words.other}</button>
  <h1 class="unseen">${words.title}</h1><div class="digits" role="group"></div>
  <div class="stand"></div>
  <div class="foot"><p>${words.hero}</p><div class="side"><span class="name" aria-live="polite">&nbsp;</span><button class="solid" id="chance">${words.chance}</button></div></div>
</section>
<section id="shell">
  <div id="birth" class="stop">${words.birth.map(([a, b], i) => `<div class="step"><div class="words"><h2>${a}</h2><p class="lead">${b}</p></div><div class="stage"><canvas aria-hidden="true"></canvas><div class="stand">${pictures[i]}</div></div></div>`).join('')}</div>
  <div id="dials" class="screen stop"><canvas class="wires" aria-hidden="true"></canvas><div class="words"><h2>${words.shell}</h2><p class="lead">${words.shellText}</p></div>
    <div class="stage"><div class="stand">${KIN.map(([, , name]) => cutout(name, 62, 54, true)).join('')}</div></div>
    <div class="dials">${range(0, 1.35, 3.4, 0.01)}${range(1, 0.03, 0.72, 0.01)}${range(2, 0, 3.6, 0.02)}</div><div class="kin"></div></div>
</section>
<section id="swim" class="screen stop"><canvas class="water"></canvas><div class="over"><div class="words"><h2>${words.swim}</h2></div>
  <div class="foot"><p>${words.swimText}</p><div class="pick" role="group"></div></div></div></section>
<section id="school" class="screen stop"><canvas class="water"></canvas><div class="over"><div class="words"><h2>${words.school}</h2></div>
  <div class="foot"><p>${words.schoolText}</p><div class="pick" role="group" aria-label="${words.follows}"><span>${words.follows}</span></div></div></div></section>
<section id="pulse" class="screen stop"><canvas class="water"></canvas><div class="stand">${cutout('medusa', 84, 51, true)}</div><div class="over"><div class="words"><h2>${words.pulse}</h2></div>
  <div class="foot"><p>${words.pulseText}</p><span class="name">${stills.medusa.name}</span></div></div></section>
<section id="light" class="stop"><div class="words"><h2>${words.light}</h2></div>
  <div id="photo" class="screen stop"><div class="disc">${photograph()}<div class="stand"></div></div>
  <div class="plaque"><b class="name"></b><p>${words.lightText}</p><label class="iris">${words.stop}<output></output><input type="range" min="0" max="5" step="1"></label>
  <div class="goes"><a class="solid" id="meet">${words.meet}</a><a href="${home}?aquarium">${words.tanks}</a></div></div></div>
</section>
</main>`);
$('#tongue').onclick = () => speak(italian ? 'en' : 'it');

// ----- colours ------------------------------------------------------------------------------
const sheetOf = (name: string): Sheet => ({ page: stills[name].page, ink: stills[name].ink });
const colours: Record<string, Sheet> = { number: sheetOf('first'), shell: sheetOf('shell'), swim: { page: '#a8ecd0', ink: '#1b2a8c' }, school: { page: '#bb2b1b', ink: '#fff0d9' }, pulse: sheetOf('medusa'), light: sheetOf('first') };
const sections = Object.keys(colours).map((id) => $('#' + id));
function paint(id: string, sheet: Sheet) {
  colours[id] = sheet;
  const s = $('#' + id).style;
  s.setProperty('--page', sheet.page);
  s.setProperty('--ink', sheet.ink);
}
/** The way back and the date of the build stand over every chapter, in the inks of the one under them. */
const theme = $('meta[name=theme-color]');
function tint() {
  const at = (y: number) => sections.find((s) => s.getBoundingClientRect().bottom > y)?.id ?? 'light', top = colours[at(40)], foot = at(innerHeight - 14);
  const s = document.body.style;
  s.setProperty('--back', top.page);
  s.setProperty('--line', top.ink);
  s.setProperty('--stamp', foot === 'light' && photo.getBoundingClientRect().top < innerHeight * 0.2 && $('.plaque').offsetWidth < innerWidth * 0.8 ? '#fff' : colours[foot].ink);
  document.documentElement.style.background = top.page;
  // On a phone, where the words stand under it, the sign is enough once one has read it.
  $('#back').classList.toggle('slim', small.matches && scrollY > innerHeight * 0.3);
  if (theme.getAttribute('content') !== top.page) theme.setAttribute('content', top.page);
}

// ----- the way back ---------------------------------------------------------------------------
{
  const back = $<HTMLAnchorElement>('#back');
  let from: URL | null = null;
  try { from = new URL(document.referrer); } catch { /* It was opened by itself. */ }
  const came = from?.origin === location.origin && from.pathname === home, tank = came && from!.searchParams.has('aquarium');
  back.lastElementChild!.textContent = tank ? words.backTank : words.back;
  back.setAttribute('aria-label', tank ? words.backTankFull : words.backFull);
  if (tank) back.href = home + from!.search;
  back.onclick = (e) => {
    // Back to the very animal one came from. With a key held it is a link like any other.
    if (!came || history.length < 2 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    history.back();
  };
}

// ----- one: the number ------------------------------------------------------------------------
let seed = read() || FIRST;
const number = $('#number'), photo = $('#photo'), label = $('#number .name');
/** A number without a still, until the engine brings its animal: the point, the line and the rings of a coil of its own. */
function unborn(host: HTMLElement) {
  const el = document.createElement('canvas');
  el.className = 'being';
  el.setAttribute('aria-hidden', 'true');
  host.append(el);
  let whose = 0, since = 0;
  canvas(el, (x, w, _h, dt) => {
    if (whose !== seed) { whose = seed; since = 0; }
    since += dt;
    const t = still ? 9 : since, line = smooth(0.1, 1.5, t), thread = smooth(1.1, 3.4, t), yaw = still ? 0.5 : 0.55 * Math.sin(t * 0.5);
    const rings = placed(raup(coilOf(seed), 56, yaw), w / 2, w / 2, w * 0.44), slim = w < 420 ? 0.7 : 1, own = getComputedStyle(el);
    // It stands before the digits, which have its very ink: a rim of the page parts them.
    for (const [ink, more] of [[own.getPropertyValue('--rim'), 14 * slim], [own.color, 0]] as const) { x.strokeStyle = x.fillStyle = ink; bare(x, rings, slim, line, thread, 0, 1 - thread, more); }
  });
}
unborn($('#photo .stand'));

/** The page under the number: the new colour spreads from the digit that was turned. */
function flood(sheet: Sheet, source?: DOMRect) {
  const wash = $('.wash'), before = colours.number;
  paint('number', sheet);
  wash.classList.remove('go');
  if (still || before.page === sheet.page || scrollY > innerHeight) { number.style.background = ''; return; }
  // The old colour goes behind, the new one opens over it.
  number.style.background = before.page;
  wash.style.background = sheet.page;
  const r = source ?? new DOMRect(innerWidth / 2, innerHeight / 2);
  wash.style.setProperty('--wx', r.x + r.width / 2 + 'px');
  wash.style.setProperty('--wy', r.y + r.height / 2 + scrollY + 'px');
  void wash.offsetWidth;
  wash.classList.add('go');
}
/** Who the number is, as far as the page knows without the engine. */
function say() {
  const name = nameOf(seed), none = !name && (engine.dead || engine.live?.lands(seed) === null);
  number.classList.toggle('none', none);
  label.innerHTML = name ? stills[name].name : none ? `Ignota sp. ${seed}<small>${engine.live ? words.tiny : words.unseen}</small>` : `${words.being}<i>.</i><i>.</i><i>.</i>`;
  // Its photograph has to be taken by the engine. If there is none, the one the page was printed with takes its place.
  const own = seed === FIRST || none, shown = own ? FIRST : seed;
  photo.classList.toggle('unborn', !own);
  $('#light .name').textContent = own ? stills.first.name : words.being + '...';
  $<HTMLAnchorElement>('#meet').href = `${home}#${none && engine.live ? seed : shown}`;
}
function present(n: number, source?: DOMRect) {
  seed = n;
  const name = nameOf(n), host = $('#number .stand');
  host.innerHTML = name ? cutout(name, 80, 56) : '';
  if (!name) unborn(host);
  number.classList.toggle('unborn', !name);
  const row = shelf[(Math.imul(n, 0x9e3779b1) >>> 0) % shelf.length], sheet = name ? sheetOf(name) : { page: row[0], ink: row[1] };
  if (source) flood(sheet, source); else paint('number', sheet);
  paint('light', sheet);
  say();
  tint();
}

// ----- the engine -----------------------------------------------------------------------------
const pass = ['webgl', 'tier'].filter((k) => query.has(k)).map((k) => `&${k}=${encodeURIComponent(query.get(k)!)}`).join('');
const engine = makeEngine($('main'), (n) => `${home}?cutout${pass}#${n}`, {
  live() { say(); soon(); },
  dead() { document.body.classList.add('dead'); say(); },
  colours(sheet, stage) {
    if (stage === stages.number && nameOf(seed) === undefined) { flood(sheet, source); paint('light', sheet); tint(); }
    if (stage === stages.photo) { paint('light', sheet); tint(); }
  },
});
let source: DOMRect | undefined;
const able = () => !!engine.live && engine.live.lands(seed) !== null;
const stages: Record<'number' | 'dials' | 'pulse' | 'photo', Stage> = {
  number: { el: number, get stand() { return $('#number .stand'); }, seed: () => seed, born: (b) => { label.textContent = b.name; $('#light .name').textContent = b.name; } },
  dials: { el: $('#dials'), stand: $('#dials .stand'), seed: () => SHELL, coil: () => dialled(), alive: () => { wiry = false; dress(); }, gone: () => { closing = 0; dress(); } },
  pulse: { el: $('#pulse'), stand: $('#pulse .stand'), seed: () => MEDUSA, born: () => { calm = true; }, gone: () => { calm = false; } },
  photo: {
    el: photo, seed: () => seed, circle: circleIn, born: (b) => { $('#light .name').textContent = b.name; engine.live?.stop(aperture()); reveal(); },
    gone: () => { engine.live?.stop(8); engine.frame!.style.clipPath = ''; },
  },
};
/** The chapter in the middle of the window, if an animal lives in it. */
const onScreen = () => Object.values(stages).find(({ el }) => { const r = el.getBoundingClientRect(), m = innerHeight / 2; return r.top < m - 40 && r.bottom > m + 40; });
let resting = 0;
/** Once the page is at rest, the animal of the chapter on the screen comes to life. */
const soon = () => {
  clearTimeout(resting);
  resting = window.setTimeout(() => {
    const stage = onScreen();
    if (!stage || gliding || ((stage === stages.number || stage === stages.photo) && !able())) return;
    void engine.show(stage);
  }, 190);
};
const look = () => { tint(); reveal(); engine.sight(); soon(); };
addEventListener('scroll', look, { passive: true });
let shape = '';
new ResizeObserver(() => {
  const now = `${innerWidth} ${document.body.offsetHeight}`;
  if (now !== shape) { shape = now; engine.again(); }
  look();
}).observe(document.body);

/** What a finger or a mouse means to the animal: a drag turns it, a tap touches it, passing by catches its eye. */
function hand(el: HTMLElement) {
  let x = 0, y = 0, far = 0;
  const inside = (e: PointerEvent): [number, number] => { const r = engine.frame!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const mine = () => engine.seat && engine.seat.el === el && el.classList.contains('alive');
  const free = (e: Event) => !(e.target as Element).closest('button, input, a, label, .digit, .plaque');
  el.style.touchAction = 'pan-y pinch-zoom';
  el.addEventListener('pointerdown', (e) => { if (e.button || !free(e)) return; el.setPointerCapture(e.pointerId); x = e.clientX; y = e.clientY; far = 0; });
  el.addEventListener('pointermove', (e) => {
    if (!el.hasPointerCapture(e.pointerId)) { if (e.pointerType === 'mouse' && mine()) engine.live?.glance(...inside(e)); return; }
    far += Math.hypot(e.clientX - x, e.clientY - y);
    if (far > 5) spinBy(e.clientX - x, e.pointerType === 'mouse' ? e.clientY - y : 0);
    x = e.clientX; y = e.clientY;
  });
  el.addEventListener('pointerup', (e) => { if (el.hasPointerCapture(e.pointerId) && far <= 5 && mine()) engine.live?.poke(...inside(e)); });
}
const spinBy = (dx: number, dy: number) => { if (engine.seat?.el.classList.contains('alive')) engine.live?.turn(dx * 0.0075, dy * 0.005); };
for (const s of Object.values(stages)) hand(s.el);

const wheel = reels($('.digits'), seed, (n, from) => turned(n, from), spinBy);
function turned(n: number, from?: DOMRect) {
  source = from;
  history.replaceState(null, '', '#' + n);
  if (engine.seat === stages.number || engine.seat === stages.photo) engine.clear();
  present(n, from ?? new DOMRect(innerWidth / 2, innerHeight / 2));
  // Somebody wants an animal the page has no still of: the engine is needed now.
  if (!nameOf(n)) engine.start(n);
  soon();
}
$('#chance').onclick = () => {
  // Before the engine is there, one of those who need none.
  let n = seed;
  if (engine.live) do n = 1000000 + Math.floor(Math.random() * 9000000); while (engine.live.lands(n) === null);
  else while (n === seed || n === SHELL || n === MEDUSA) n = known[Math.floor(Math.random() * known.length)];
  wheel.spin();
  setTimeout(() => { wheel.land(n); turned(n, $('#chance').getBoundingClientRect()); }, still ? 0 : 420);
};
addEventListener('hashchange', () => { arrive(); const n = read(); if (n && n !== seed) { wheel.show(n); turned(n); } });

// ----- two: the birth of a shell ----------------------------------------------------------------
birth([...document.querySelectorAll<HTMLElement>('.step')], () => colours.shell.ink);

// ----- three: three dials -----------------------------------------------------------------------
const dials = [...document.querySelectorAll<HTMLInputElement>('.dials input')], outs = [...document.querySelectorAll<HTMLOutputElement>('.dials output')], keys = ['W', 'D', 'T'] as const;
const now: Coil = { ...OWN }, aim: Coil = { ...OWN };
const said = (v: number) => v.toFixed(2).replace('.', italian ? ',' : '.');
/** Whether the rings are shown instead of the shell, whether they are on their way to other numbers, and since when the body closes over them. */
let wiry = false, gliding = false, closing = 0, touchedAt = 0;
const same = (a: Coil, b: Coil) => keys.every((k) => Math.abs(a[k] - b[k]) < 0.006);
/** The visitor's own shell, once the dials have moved. */
const dialled = () => (same(now, OWN) ? undefined : { ...now });
const kinButtons = KIN.map(([n, c]) => {
  const b = document.createElement('button'), el = document.createElement('canvas');
  b.setAttribute('aria-label', words.kin(n));
  b.append(el);
  b.onclick = () => { Object.assign(aim, c); start(); };
  $('.kin').append(b);
  canvas(el, (x, w) => { x.fillStyle = getComputedStyle(b).color; sign(x, w, c); });
  return b;
});
const read3 = () => {
  keys.forEach((k, i) => { dials[i].value = String(aim[k]); outs[i].textContent = said(aim[k]); });
  kinButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(same(KIN[i][1], aim))));
};
/** Without the engine: the still of these numbers if there is one, else their rings. */
function dress() {
  const kin = KIN.findIndex(([, c]) => same(c, now)), alive = stages.dials.el.classList.contains('alive');
  if (!alive && !gliding) wiry = kin < 0;
  document.querySelectorAll('#dials .still').forEach((p, i) => p.classList.toggle('on', i === kin && !wiry));
}
/** The rings go to the new numbers through all those between; once they rest, the shell is built. */
async function glide() {
  let far = 0;
  for (const k of keys) { const d = aim[k] - now[k]; far += Math.abs(d); now[k] = still || Math.abs(d) < 0.004 ? aim[k] : now[k] + d * 0.22; }
  if (far > 0 || performance.now() - touchedAt < 160) { requestAnimationFrame(glide); return; }
  if (engine.seat === stages.dials && await engine.coil(stages.dials)) {
    if (far || !same(now, aim)) { requestAnimationFrame(glide); return; }
    gliding = wiry = false;
    closing = still ? 0 : performance.now();
    if (closing) engine.live?.uncover(0, 0); else engine.live?.uncover(9, 9);
    return;
  }
  gliding = false;
  dress();
  soon();
}
const start = () => {
  read3();
  touchedAt = performance.now();
  closing = 0;
  if (gliding) return;
  gliding = wiry = true;
  dress();
  requestAnimationFrame(glide);
};
dials.forEach((d, i) => { d.oninput = () => { aim[keys[i]] = Number(d.value); start(); }; });
read3();
dress();
canvas($<HTMLCanvasElement>('.wires'), (x) => {
  if (!wiry && !closing) return;
  const own = $('.wires').getBoundingClientRect(), slim = small.matches ? 0.6 : 1, { live, frame } = engine, seated = live && engine.seat === stages.dials && stages.dials.el.classList.contains('alive');
  x.strokeStyle = x.fillStyle = colours.shell.ink;
  const inFrame = (draw: () => void) => { const f = frame!.getBoundingClientRect(); x.save(); x.translate(f.left - own.left, f.top - own.top); draw(); x.restore(); };
  if (wiry) {
    if (seated) { live.uncover(0, 0); inFrame(() => bare(x, live.wire(SHELL, now, small.matches ? 90 : 170), slim, 1, 1)); return; }
    const s = stages.dials.stand!.getBoundingClientRect(), r = s.width / 2;
    bare(x, placed(raup(now, small.matches ? 70 : 110, 0.5 * smooth(1.2, 0, now.T)), s.left + r - own.left, s.top + r - own.top, r), slim, 1, 1);
    return;
  }
  if (!seated) { closing = 0; return; }
  const t = (performance.now() - closing) / 1300, clay = 2 * smooth(0, 0.62, t), skin = 2 * smooth(0.38, 1, t);
  if (t >= 1) closing = 0;
  live.uncover(t >= 1 ? 9 : clay, t >= 1 ? 9 : skin);
  if (clay < 1) inFrame(() => bare(x, live.cage(small.matches ? 8 : 4) as Ring[], slim, 1, 1, clay));
});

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
/** Place across and down, and length as a share of the width. Upright, down is measured between the title and the words below. */
const WIDE = [[0.04, 0.67, 0.38], [0.72, 0.42, 0.22], [0.5, 0.6, 0.29], [0.43, 0.85, 0.2], [0.79, 0.13, 0.13], [0.79, 0.73, 0.23]], TALL = [[0.05, 0.16, 0.62], [0.44, 0.42, 0.4], [0.04, 0.66, 0.46], [0.52, 0.88, 0.4]];
let beat = 0;
canvas(pool, (x, w, h, dt) => {
  if (!still) beat += dt * TAU * 1.05;
  g.lag += (want.lag - g.lag) * 0.12; g.displacement += (want.displacement - g.displacement) * 0.12; g.onset += (want.onset - g.onset) * 0.12;
  x.fillStyle = colours.swim.ink;
  const tall = w < h, from = tall ? $('#swim h2').offsetTop + $('#swim h2').offsetHeight : 0, room = tall ? $('#swim .foot').offsetTop - from : h, k = tall ? w * Math.min(1, room / (0.75 * w)) : w;
  (tall ? TALL : WIDE).forEach(([a, b, s], i) => { x.save(); x.translate(a * w, from + b * room); x.scale(s * k, s * k); drawFish(x, beat * (1.5 - s * 1.2) + i * 1.9, g, colours.swim.page); x.restore(); });
});
function drawFish(x: Pen, phase: number, wave: Wave, eye: string, n = 48) {
  const f = fishFrom(phase, wave, 0.1, n), ink = x.fillStyle;
  for (const shape of [...f.oars, f.body]) { blob(x, shape); x.fill(); }
  x.fillStyle = eye;
  for (const [ex, ey] of f.eyes) { x.beginPath(); x.arc(ex, ey, 0.013, 0, TAU); x.fill(); }
  x.fillStyle = ink;
}

// ----- five: the school -------------------------------------------------------------------------
const sea = $<HTMLCanvasElement>('#school .water');
let school: ReturnType<typeof makeSchool> | null = null, scale = 180, rings: { x: number; z: number; t: number }[] = [];
const chief = 0;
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
  if (first) stones();
  school ??= makeSchool(small.matches ? 30 : 56, wide, deep);
  school.wide = wide; school.deep = deep;
  school.rocks = rocks.map((r) => r.map((v) => v / scale));
  if (first) for (let i = 0; i < 420; i++) school.step(1 / 60);
  if (!still) school.step(dt);
  const { page, ink } = colours.school, one = school.fish[chief];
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
function stones() {
  const o = sea.getBoundingClientRect();
  rocks = [...document.querySelectorAll('#school h2, #school .foot p, #school .pick')].map((e) => { const r = e.getBoundingClientRect(); const low = r.top > o.top + o.height / 2; return [r.left - o.left - 18, low ? r.top - o.top - 14 : -9e3, r.right - o.left + 18, low ? 9e3 : r.bottom - o.top + 14]; });
  // Fish that hold still have to be led out from under the words.
  if (still && school) { school.rocks = rocks.map((r) => r.map((v) => v / scale)); for (let i = 0; i < 420; i++) school.step(1 / 60); }
}
// The words themselves too: their letters may come after the fish.
const surveyor = new ResizeObserver(stones);
for (const e of [$('#school'), ...document.querySelectorAll('#school h2, #school .foot p')]) surveyor.observe(e);
sea.style.touchAction = 'pan-y pinch-zoom';
sea.addEventListener('click', (e) => { const r = sea.getBoundingClientRect(), x = (e.clientX - r.left) / scale, z = (e.clientY - r.top) / scale; school?.scare(x, z); rings.push({ x, z, t: 0 }); });

// ----- six: the pulse ---------------------------------------------------------------------------
/** The strokes of this very medusa, twenty a second, as the engine made them: the hills run on them until it is there to make its own. */
const BEATS = stills.medusa.beats ?? [0], stroked = (t: number) => { const p = ((t * 20) % BEATS.length + BEATS.length) % BEATS.length, i = Math.floor(p); return mix(BEATS[i], BEATS[(i + 1) % BEATS.length], p - i) / 100; };
const bell = $('#pulse .still'), STEP = 1 / 60, ACROSS = 6.5, COUNT = Math.round(ACROSS / STEP);
let clock = 0, own = 0, calm = false;
let past = Array.from({ length: COUNT }, (_v, i) => stroked((i - COUNT) * STEP));
canvas($<HTMLCanvasElement>('#pulse .water'), (x, w, h, dt) => {
  const s = stages.pulse.el.classList.contains('alive') ? engine.live?.stroke() : null;
  // As many samples as time has passed, so that a slow screen does not press the hills together.
  if (!still) for (let i = Math.round(dt / STEP); i > 0; i--) {
    clock += STEP;
    own = clamp(own + (s ? STEP : -STEP) / 0.5);
    past.push(mix(stroked(clock), s?.closed ?? 0, own));
  }
  past = past.slice(-COUNT);
  const last = past[past.length - 1], closed = Math.max(0, last);
  // The still beats with its hills, as far as a still can.
  if (!s) bell.style.transform = still || calm ? '' : `scale(${1 - 0.07 * closed}, ${1 + 0.035 * closed})`;
  x.fillStyle = colours.pulse.ink;
  x.beginPath();
  const base = $('#pulse .foot').offsetTop - h * 0.05, tall = h * 0.3, mid = w * (w < h ? 0.5 : 0.73);
  x.moveTo(w, h);
  x.lineTo(w, base);
  // Ahead of the present the hill has not happened yet: only its front.
  const front = Math.min(w - mid, w * 0.07);
  for (let i = 24; i > 0; i--) x.lineTo(mid + front * i / 24, base - tall * closed * smooth(1, 0, i / 24));
  // The present stands under the animal; the past runs off to the left.
  for (let i = 0; i <= past.length; i++) { const v = past[past.length - 1 - i] ?? 0; x.lineTo(mid - i * STEP / ACROSS * w, base - tall * Math.max(v, 0)); }
  x.lineTo(0, base);
  x.lineTo(0, h); x.closePath(); x.fill();
});

// ----- seven: the light -------------------------------------------------------------------------
const STOPS = [2.8, 4, 5.6, 8, 11, 16], iris = $<HTMLInputElement>('.iris input'), f = $<HTMLOutputElement>('.iris output');
function aperture() { const stop = STOPS[STOPS.length - 1 - Number(iris.value)]; f.textContent = 'f/' + String(stop).replace('.', italian ? ',' : '.'); return stop; }
iris.value = '2';
iris.oninput = () => engine.live?.stop(aperture());
aperture();
/** The photograph comes up under its title like a sun, and opens to the corners as it takes the window. */
function reveal() {
  const r = photo.getBoundingClientRect(), open = still ? 1 : smooth(0.2, 1, 1 - r.top / photo.offsetTop);
  if (r.top > innerHeight || r.bottom < 0) return;
  const x = r.width / 2, y = circleIn(r.width, r.height)?.y ?? r.height / 2, all = Math.hypot(x, Math.max(y, r.height - y)) + 2;
  const radius = mix(Math.min(r.height * 0.42, r.width * 0.46), all, open), clip = open >= 1 ? '' : `circle(${radius.toFixed(1)}px at 50% ${y.toFixed(1)}px)`;
  $('.disc').style.clipPath = clip;
  if (engine.seat === stages.photo) engine.frame!.style.clipPath = clip;
}

// ----- arrival ----------------------------------------------------------------------------------
present(seed);
const magnet = settle([...document.querySelectorAll<HTMLElement>('.stop')]);
/** A link may name a chapter (ui/guide.ts). */
function arrive() {
  const at = /^#([a-z]+)$/.exec(location.hash)?.[1], el = at && document.getElementById(at);
  if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY);
  magnet.here();
}
arrive();
look();
// The letters may change the height of a chapter when they come.
let moved = false;
for (const k of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(k, () => { moved = true; }, { passive: true, once: true });
void document.fonts?.ready.then(() => { if (!moved && /^#[a-z]+$/.test(location.hash)) arrive(); });

// The first picture, then the others, and only then the engine: it is worth ten of them, and nothing waits for it.
const settled = (list: HTMLImageElement[], most: number) => Promise.race([
  Promise.all(list.map((i) => whole(i) || new Promise<void>((done) => { i.addEventListener('load', () => done(), { once: true }); i.addEventListener('error', () => done(), { once: true }); }))),
  new Promise((done) => setTimeout(done, most)),
]);
const bring = () => engine.start(seed);
if (!nameOf(seed)) bring();
void settled([...document.querySelectorAll<HTMLImageElement>('#number img')], 6000).then(() => {
  const late = [...document.querySelectorAll<HTMLImageElement>('.still img')];
  for (const i of late) i.loading = 'eager';
  return settled(late, 6000);
}).then(bring);
// The next page needs the memory: a tablet has little.
addEventListener('pagehide', () => engine.stop());
addEventListener('pageshow', (e) => { if (e.persisted) bring(); });
Object.assign(window, { __story: { get live() { return engine.live; }, get place() { return engine.seat?.el.id; }, get alive() { return !!document.querySelector('.alive'); }, get dead() { return engine.dead; }, get school() { return school; } } });

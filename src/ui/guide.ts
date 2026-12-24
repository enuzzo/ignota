import './guide.css';
import { sheetFor, type Sheet } from '../story/colours';
import { blob, canvas, fishFrom, still, TAU } from '../story/flat';
import { gaitOf } from '../aquarium/gaits';
import { glyph } from './icons';
import { italian, speak, tr } from './tongue';
import { cover } from './cover';
import { room } from './room';
import { acts, atOnce, perform, type Around, type Trial } from './tries';
import { travel } from './travel';
import { BOX, POSE, scenes } from './vignettes';

/**
 * The welcome and the guide, in the language of the story page (src/story): two flat colours, chosen by
 * the animal on the screen, and one voice. The welcome is a sheet with a hole on the living picture; the
 * guide says what can be done, and does it at once. Loaded only when one of the two opens.
 */
const base = import.meta.env.BASE_URL, story = `${base}how/`;
const sheets: Record<string, Sheet> = {
  fresh: { page: '#14505e', ink: '#ffb07c' }, sea: { page: '#9fd3ff', ink: '#1b2a8c' }, ignota: { page: '#43207a', ink: '#ffd23f' }, micro: { page: '#cfe06a', ink: '#3d1466' },
};

let type: Promise<unknown> | undefined;
/** The voice comes with the first sheet; a slow line does not hold it back. */
export function voice() {
  return (type ??= (() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,100..900&display=swap';
    const loaded = new Promise((done) => { link.onload = link.onerror = done; }).then(() => document.fonts.load('850 80px Anybody'));
    document.head.append(link);
    return Promise.race([loaded, new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
  })());
}
function own(around: Around): Sheet {
  const coat = acts.coat?.(), world = around.here()?.world ?? 'sea';
  return coat ? sheetFor(coat, coat.seed) : sheets[world] ?? sheets.sea;
}
const dress = (el: HTMLElement, { page, ink }: Sheet) => { el.style.setProperty('--page', page); el.style.setProperty('--sheet-ink', ink); };

// ----- the welcome --------------------------------------------------------------------------------
export async function welcome(around: Around) {
  await voice();
  if (opening || document.querySelector('dialog[open], #welcome')) return;
  const tank = !!around.here()?.tank, box = document.createElement('section');
  box.id = 'welcome';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'hello');
  dress(box, own(around));
  box.tabIndex = -1;
  box.innerHTML = `<div class="sheet"></div><button class="tongue" lang="${italian ? 'en' : 'it'}">${tr('Italiano', 'English')}</button><div class="say">
    <h2 id="hello">${tank ? tr('A living tank with no water in it', 'Una vasca viva, senza acqua') : tr('Animals that do not exist live here', 'Qui vivono animali che non esistono')}</h2>
    <p>${tank
      ? tr('Nobody filmed it: it is happening now. Come closer, feed them, make night fall.', 'Nessuno l’ha filmata: succede adesso. Avvicinati, dai da mangiare, fai scendere la notte.')
      : tr('Every number brings one to life, and this one is alive now. Drag to look around it. Touch it and it feels you.', 'Ogni numero ne fa nascere uno, ed è vivo adesso. Trascina per girargli intorno, toccalo e ti sente.')}</p>
    <div class="goes"><button class="solid" id="enter">${tr('Come in', 'Entra')}</button><button class="plain" id="learn">${tr('What can I do here?', 'Che cosa posso fare?')}</button></div></div>`;
  document.body.append(box);
  document.body.classList.add('welcoming');
  const say = box.querySelector<HTMLElement>('.say')!, sheet = box.querySelector<HTMLElement>('.sheet')!;
  const all = () => Math.hypot(innerWidth, innerHeight);
  /**
   * The hole is cut out of the sheet with a path. A mask would be the short way, but Safari repaints a mask of the whole
   * window at every step, with teeth along the circle.
   */
  const hole = { x: innerWidth / 2, y: innerHeight / 2, r: all() };
  let turning = 0, to = hole.r, opened = false;
  const punch = () => {
    const { x, y, r } = hole, d = 2 * r;
    sheet.style.clipPath = `path(evenodd, "M-9 -9H9999V9999H-9Z M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${d} 0a${r} ${r} 0 1 0 ${-d} 0Z")`;
  };
  /** Closes on the animal, or opens on everything, in `time` milliseconds. */
  function draw(radius: number, time: number, ease: (t: number) => number) {
    cancelAnimationFrame(turning);
    const from = hole.r, start = performance.now();
    to = radius;
    if (still) time = 0;
    const step = (now: number) => {
      const t = time ? Math.min(1, Math.max(0, now - start) / time) : 1;
      hole.r = from + (to - from) * ease(t);
      punch();
      if (t < 1) turning = requestAnimationFrame(step);
      else opened = true;
    };
    step(start);
  }
  /** The hole stands on the animal, in the part of the window that the words leave. */
  function cut() {
    const r = say.getBoundingClientRect(), W = innerWidth, H = innerHeight, beside = r.right < W * 0.62;
    const free = beside ? { x: (r.right + W) / 2, y: H / 2, r: Math.min((W - r.right) / 2, H / 2) - 26 } : { x: W / 2, y: r.top / 2 + 4, r: Math.min(W / 2, r.top / 2) - 12 };
    // The animal is framed for the hole, not for the window (room.ts).
    room.hole = free;
    window.dispatchEvent(new Event('room'));
    hole.x = free.x;
    hole.y = free.y;
    to = free.r;
    if (opened) hole.r = to;
    punch();
  }
  cut();
  draw(to, 900, (t) => 1 - (1 - t) ** 4);
  const watch = new ResizeObserver(cut);
  watch.observe(say);
  watch.observe(document.documentElement);
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' || (e.key === 'Enter' && document.activeElement === box)) { e.stopImmediatePropagation(); leave(); } };
  window.addEventListener('keydown', keys, true);
  // The sheet, not the button: Safari would draw a ring round a button nobody chose.
  box.focus({ preventScroll: true });
  box.querySelector<HTMLElement>('.tongue')!.onclick = () => speak(italian ? 'en' : 'it', 'welcome');
  function leave() {
    if (box.classList.contains('open')) return;
    remember();
    watch.disconnect();
    window.removeEventListener('keydown', keys, true);
    box.classList.add('open');
    draw(all(), 800, (t) => t ** 3);
    document.body.classList.remove('welcoming');
    room.hole = undefined;
    setTimeout(() => { box.remove(); window.dispatchEvent(new Event('room')); }, still ? 0 : 800);
  }
  box.querySelector<HTMLElement>('#enter')!.onclick = leave;
  box.querySelector<HTMLElement>('#learn')!.onclick = () => { void guide(around); setTimeout(leave, 300); };
}
const MET = 'ignota.welcomed';
const remember = () => { try { localStorage.setItem(MET, '1'); } catch { /* A private window greets every time. */ } };

// ----- the guide ----------------------------------------------------------------------------------
interface Tip { name: string; text: string; go: Trial; press?: string }
const again = tr('Try it now', 'Prova subito'), where = tr('Show me where', 'Mostrami dov’è');
const chapters: { id: string; name: string; sheet?: Sheet; tips: Tip[] }[] = [
  {
    id: 'creatures', name: tr('Creatures', 'Creature'), tips: [
      { name: tr('Look all around it', 'Girale intorno'), text: tr('Drag with a finger or the mouse. It is just as complete from behind and from above.', 'Trascina con un dito o con il mouse. Dietro e sopra è completa come davanti.'), go: 'turn' },
      { name: tr('Come close', 'Avvicinati'), text: tr('With two fingers or the wheel, down to the pores. A real macro lens would have stopped long before.', 'Con due dita o con la rotella, fino ai pori della pelle. Un vero obiettivo macro si fermerebbe prima.'), go: 'near' },
      { name: tr('Move it aside', 'Spostala'), text: tr('Two fingers together carry the picture anywhere, here and in the tanks. On a computer, the right button of the mouse.', 'Due dita insieme portano l’immagine dove vuoi, qui e nelle vasche. Al computer, il tasto destro del mouse.'), go: 'carry' },
      { name: tr('Touch it', 'Toccala'), text: tr('It notices: some close up, some draw back, some look at you. The focus moves there too.', 'Lo sente: c’è chi si chiude, chi si ritrae, chi ti guarda. E la messa a fuoco si sposta lì.'), go: 'touch' },
      { name: tr('Meet its relatives', 'Conosci i parenti'), text: tr('Every drawing in the drawer is a family, and a family has millions of members. Touch the lit one again: same family, another animal.', 'Ogni disegno nel cassetto è una famiglia, e ogni famiglia ha milioni di esemplari. Tocca di nuovo quello acceso: stessa famiglia, un altro animale.'), go: 'kin' },
      { name: tr('Call a stranger', 'Chiama una sconosciuta'), text: tr('The big button changes everything, family and animal. You are unlikely to meet it again, unless you keep its number.', 'Il pulsante grande cambia tutto, famiglia e animale. Difficile che ricapiti, se non tieni il suo numero.'), go: 'another' },
      { name: tr('Cross two', 'Incrociane due'), text: tr('The one you see and the one before it have a child, with something of both.', 'Quella che vedi e quella di prima fanno un figlio, con qualcosa di tutte e due.'), go: 'cross' },
      { name: tr('Open the lens', 'Apri l’obiettivo'), text: tr('Focal length and aperture work as on a camera: the wider it is, the more the background melts.', 'Focale e diaframma lavorano come su una macchina fotografica: più apri, più lo sfondo si scioglie.'), go: 'lens' },
      { name: tr('Find out who it is', 'Leggi chi è'), text: tr('Touch its name: family, habitat, how it moves and how it was drawn.', 'Tocca il suo nome: famiglia, ambiente, come si muove e come è stata disegnata.'), go: 'record' },
      { name: tr('Go smaller', 'Scendi di scala'), text: tr('There is a microscope too, with diatoms and plankton. Drag up and down to move through the drop.', 'C’è anche un microscopio, con diatomee e plancton. Trascina su e giù per attraversare la goccia.'), go: 'micro', press: tr('Look into it', 'Guardaci dentro') },
    ],
  },
  {
    id: 'tanks', name: tr('Tanks', 'Vasche'), sheet: { page: '#0f3d6b', ink: '#ff8a68' }, tips: [
      { name: tr('Look into one', 'Guardane una'), text: tr('Rivers, reefs, and seas that exist nowhere. Each has its water, its light and its own inhabitants.', 'Fiumi, barriere e mari che non esistono. Ognuna ha la sua acqua, la sua luce e i suoi abitanti.'), go: 'tank' },
      { name: tr('Feed them', 'Dai da mangiare'), text: tr('Watch who rushes up and who waits below for the crumbs.', 'Guarda chi arriva subito e chi aspetta sotto quello che cade.'), go: 'feed' },
      { name: tr('Follow one', 'Seguine uno'), text: tr('Touch an animal and the camera goes with it. With the eye beside its name you see what it sees.', 'Tocca un animale e la camera va con lui. Con l’occhio accanto al nome vedi quello che vede lui.'), go: 'eyes', press: tr('Become a fish', 'Diventa un pesce') },
      { name: tr('Change the hour', 'Cambia l’ora'), text: tr('Day, dusk and night are three different tanks: at night some sleep and others wake.', 'Giorno, tramonto e notte sono tre vasche diverse: di notte c’è chi dorme e chi si sveglia.'), go: 'dusk' },
      { name: tr('Choose who lives there', 'Scegli chi ci vive'), text: tr('Add, remove, invite one of your creatures. The tank remembers.', 'Aggiungi, togli, invita una delle tue creature. La vasca se lo ricorda.'), go: 'shelf' },
      { name: tr('Listen', 'Ascolta'), text: tr('The water, the pump, the bubbles. With headphones on, the tank is in your room.', 'L’acqua, la pompa, le bolle. Con le cuffie sembra di averla in stanza.'), go: 'sound' },
      { name: tr('Sit back', 'Mettiti comodo'), text: tr('The tour takes you through the tank by itself, as in a documentary.', 'Il giro ti porta dentro la vasca da solo, come in un documentario.'), go: 'tour' },
    ],
  },
  {
    id: 'tricks', name: tr('Tricks', 'Trucchi'), sheet: { page: '#ffb3cf', ink: '#86202f' }, tips: [
      { name: tr('Night in an Ignota tank', 'Notte in una vasca Ignota'), text: tr('The creatures light up by themselves, and so does the sand they walk on.', 'Le creature si accendono da sole, e con loro la sabbia su cui passano.'), go: 'night' },
      { name: tr('Give one away', 'Regalane una'), text: tr('Send its link: the very same animal opens on any screen, even ten years from now.', 'Manda il suo link: su qualsiasi schermo, anche fra dieci anni, si apre proprio quella.'), go: 'link', press: tr('Copy the link', 'Copia il link') },
      { name: tr('Only the picture', 'Solo l’immagine'), text: tr('Every control goes away. One touch and they are back.', 'Spariscono tutti i comandi. Un tocco e tornano.'), go: 'bare' },
      { name: tr('Take its picture', 'Falle una foto'), text: tr('Get close, choose the light, wait for the moment. The photo is saved without controls.', 'Avvicinati, scegli la luce, aspetta il momento. La foto si salva senza comandi.'), go: 'photo', press: where },
      { name: tr('Move it into a tank', 'Portala in vasca'), text: tr('In a tank, touch a creature and then the die by its name. You see it alone, draw its relatives, and take back the one you like.', 'In una vasca tocca una creatura e poi il dado accanto al nome. La vedi da sola, ne peschi i parenti e riporti in vasca quella che ti piace.'), go: 'stock', press: where },
    ],
  },
];
const questions: [string, string][] = [
  ['shell', tr('How is a creature born from a number?', 'Come nasce una creatura da un numero?')],
  ['dials', tr('Why are shells so beautiful?', 'Perché le conchiglie sono così belle?')],
  ['swim', tr('How did we make the fish swim?', 'Come abbiamo animato i pesci?')],
  ['school', tr('Who decides, in a school?', 'Chi decide, in un branco?')],
  ['pulse', tr('How does a jellyfish swim?', 'Come nuota una medusa?')],
  ['light', tr('Where does this light come from?', 'Da dove viene questa luce?')],
];
const keys: [string, string][] = [
  [tr('Space', 'Spazio'), tr('another one, or food', 'un’altra, o il cibo')], ['X', tr('cross', 'incrocia')], ['F', tr('focal length', 'focale')], ['[ ]', tr('aperture', 'diaframma')],
  ['S', tr('photo', 'foto')], ['L', 'link'], ['H', tr('only the picture', 'solo l’immagine')], [tr('Enter', 'Invio'), tr('full screen', 'schermo intero')],
];

const scene = (id: string) => `<canvas data-scene="${id}" width="${BOX[0] * 2}" height="${BOX[1] * 2}" aria-hidden="true"></canvas>`;

/** One scene plays at a time, the next one after it: the eye is led through the page. The hand takes any of them. */
function play(el: HTMLElement, colour: (c: HTMLElement) => Sheet) {
  const all = [...el.querySelectorAll<HTMLCanvasElement>('[data-scene]')], seen = new Set<Element>();
  const paint = (c: HTMLCanvasElement, p: number) => {
    const x = c.getContext('2d')!, { ink, page } = colour(c);
    x.setTransform(2, 0, 0, 2, 0, 0);
    x.clearRect(0, 0, ...BOX);
    x.fillStyle = x.strokeStyle = ink;
    x.lineCap = x.lineJoin = 'round';
    scenes[c.dataset.scene as Trial](x, p, ink, page);
  };
  const pose = (c: HTMLCanvasElement) => POSE[c.dataset.scene as Trial] ?? 0;
  all.forEach((c) => paint(c, pose(c)));
  if (still) return;
  const eye = new IntersectionObserver((list) => list.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target))), { root: el, threshold: 0.9 });
  all.forEach((c) => eye.observe(c));
  let now: HTMLCanvasElement | null = null, held: HTMLCanvasElement | null = null, since = 0;
  const take = (c: HTMLCanvasElement | null, t: number) => { if (now && now !== c) paint(now, pose(now)); now = c; since = t; };
  el.addEventListener('pointerover', (e) => {
    held = e.pointerType === 'mouse' ? (e.target as Element).closest('article')?.querySelector('canvas') ?? null : null;
    if (held && held !== now) take(held, performance.now());
  });
  requestAnimationFrame(function loop(t) {
    if (!el.isConnected) return void eye.disconnect();
    requestAnimationFrame(loop);
    if (!now || !seen.has(now) || (t - since > LOOP && now !== held)) {
      const row = all.filter((c) => seen.has(c));
      take(held && seen.has(held) ? held : row[(row.indexOf(now!) + 1) % row.length] ?? null, t);
    }
    if (now) paint(now, (pose(now) + Math.max(0, t - since) / LOOP) % 1);
  });
}
const LOOP = 4200;

let box: HTMLDialogElement | null = null, opening = false;
export async function guide(around: Around, chapter?: string) {
  // The voice takes a moment the first time, and a second click finds the first at work.
  if (box || opening) return;
  opening = true;
  await voice();
  opening = false;
  remember();
  box = document.createElement('dialog');
  box.id = 'guide';
  box.setAttribute('aria-label', tr('Guide', 'Guida'));
  const names = [...chapters.map(({ id, name }) => [id, name]), ['made', tr('How it is made', 'Come è fatto')]];
  box.innerHTML = `<header><nav>${names.map(([id, name]) => `<button data-to="${id}">${name}</button>`).join('')}</nav>
    <button class="tongue" lang="${italian ? 'en' : 'it'}" data-short="${tr('IT', 'EN')}"><span>${tr('Italiano', 'English')}</span></button><button class="shut" aria-label="${tr('Close', 'Chiudi')}">${glyph('close')}</button></header>
    ${chapters.map(({ id, name, tips }) => `<section id="g-${id}"><h2>${name}</h2><div class="tips">
      ${tips.map((t) => `<article>${scene(t.go)}<h3>${t.name}</h3><p>${t.text}</p><button class="solid" data-try="${t.go}">${t.press ?? again}</button></article>`).join('')}
      ${id === 'tricks' ? `<article class="birth">${scene('birth')}<h3>${tr('Your birthday is an animal', 'La tua data di nascita è un animale')}</h3>
        <p>${tr('Any number will do: a date, a house number, a phone number.', 'Ogni numero va bene: una data, un numero civico, un telefono.')}</p>
        <form><input type="text" inputmode="numeric" maxlength="19" autocomplete="off" aria-label="${tr('A number', 'Un numero')}" placeholder="${tr('21 07 1969', '21 07 1969')}"><button class="solid">${tr('Bring it to life', 'Fallo nascere')}</button></form></article>
      <article class="keys"><h3>${tr('With the keyboard', 'Con la tastiera')}</h3><dl>${keys.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></article>` : ''}
    </div></section>`).join('')}
    <section id="g-made"><canvas aria-hidden="true"></canvas><h2>${tr('How it is made', 'Come è fatto')}</h2><ul>${questions.map(([to, q]) => `<li><a href="${story}#${to}">${q}</a></li>`).join('')}</ul></section>
    <p class="stamp">${document.querySelector('.version')?.textContent ?? ''}</p>`;
  document.body.append(box);
  const el = box, colours: Record<string, Sheet> = { creatures: own(around), made: { page: '#a8ecd0', ink: '#1b2a8c' } };
  for (const { id, sheet } of chapters) if (sheet) colours[id] = sheet;
  // The first two sheets that meet are never the same.
  if (colours.creatures.page === colours.tanks.page) colours.tanks = { page: '#14505e', ink: '#f7e08a' };
  const parts = [...el.querySelectorAll<HTMLElement>('section')], tabs = [...el.querySelectorAll<HTMLElement>('nav button')], head = el.querySelector<HTMLElement>('header')!;
  parts.forEach((s) => dress(s, colours[s.id.slice(2)]));
  void Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 1500))]).then(() => play(el, (c) => colours[c.closest('section')!.id.slice(2)]));
  const swimmers = el.querySelector<HTMLCanvasElement>('#g-made canvas')!;
  const wave = gaitOf('danio', 0.24).wave, crowd = Array.from({ length: 9 }, (_v, i) => ({ x: i / 9 + 0.05 * (i % 3), y: (i * 0.377 + 0.08) % 0.9 + 0.05, l: 0.1 + 0.11 * ((i * 0.61) % 1), p: i * 1.7 }));
  canvas(swimmers, (x, w, h, dt) => {
    x.fillStyle = colours.made.ink;
    for (const f of crowd) {
      const size = f.l * Math.max(w, 620);
      if (!still) { f.p += dt * TAU * (1.7 - 4 * f.l); f.x -= dt * (0.02 + 0.22 * f.l) * 0.5; if (f.x < -0.35) f.x = 1.05; }
      const { body, oars, eyes } = fishFrom(f.p, wave, 0.1, 32);
      x.save(); x.translate(f.x * w, f.y * h); x.scale(size, size);
      for (const s of [...oars, body]) { blob(x, s); x.fill(); }
      x.fillStyle = colours.made.page;
      for (const [a, b] of eyes) { x.beginPath(); x.arc(a, b, 0.013, 0, TAU); x.fill(); }
      x.restore();
    }
  });
  const reflect = () => {
    const line = head.offsetHeight, at = Math.max(0, parts.filter((s) => s.getBoundingClientRect().top <= line + 1).length - 1);
    dress(head, colours[parts[at].id.slice(2)]);
    dress(el, colours[parts[at].id.slice(2)]);
    tabs.forEach((t, i) => {
      if (i !== at) return t.removeAttribute('aria-current');
      if (t.ariaCurrent === 'true') return;
      t.ariaCurrent = 'true';
      // Only the line of the chapters moves: scrollIntoView would also stop the page on its way to a far chapter.
      const line = t.parentElement!, a = line.getBoundingClientRect(), b = t.getBoundingClientRect();
      line.scrollTo({ left: line.scrollLeft + b.left - a.left - (a.width - b.width) / 2 });
    });
  };
  el.addEventListener('scroll', reflect, { passive: true });
  const to = (id: string, smooth = true) => { const s = el.querySelector<HTMLElement>('#g-' + id)!; el.scrollTo({ top: s.offsetTop - head.offsetHeight + 1, behavior: smooth && !still ? 'smooth' : 'auto' }); };
  const shut = () => el.close();
  // Under the open sheet the engine rests: a phone scrolls better, and stays cool.
  const covered = setTimeout(() => { cover.on = true; }, 700);
  el.onclose = () => { clearTimeout(covered); cover.on = false; el.remove(); box = null; };
  el.addEventListener('click', (e) => {
    const at = e.target as Element, trial = at.closest<HTMLElement>('[data-try]')?.dataset.try, tab = at.closest<HTMLElement>('[data-to]')?.dataset.to;
    if (tab) to(tab);
    else if (trial) { atOnce(trial as Trial, around); shut(); setTimeout(() => perform(trial as Trial, around), 240); }
    else if (at.closest('.shut')) shut();
    else if (at.closest('.tongue')) speak(italian ? 'en' : 'it', tabs.find((t) => t.ariaCurrent === 'true')?.dataset.to ?? chapters[0].id);
  });
  el.querySelector('form')!.onsubmit = (e) => {
    e.preventDefault();
    const field = el.querySelector('input')!, n = Number(field.value.replace(/\D/g, '')) % 999_999_937;
    if (!n) { field.focus(); return; }
    shut();
    if (around.here()?.tank) travel(base + '#' + n);
    else location.hash = '#' + n;
  };
  el.showModal();
  reflect();
  if (chapter) to(chapter, false);
}

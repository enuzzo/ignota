import { freshwater, marine } from './species';
import './controls.css';
import { label, planOf, toHash } from '../genome/genome';
import { category, draw } from '../genome/collection';
import { specimenName } from '../genome/names';
import type { Pacer, Tier } from '../render/pacer';
import {
  layoutOf, layouts, natural, photograph, places, saveTank, slots, specimenURL, tankName, twinOf, visit,
} from './catalog';
import { limits, type colony } from './grazers/colony';
import { library } from './atlas';
import { fishNames, type Plate } from './plates';
import { setScreen } from './backdrop';
import { screenNames, screenOf, screens, type Screen } from './screens';
import type { Animal, viewfinder } from './view';

const icons = {
  shrimp:
    'M17 5c-6-2-14 0-14 6s6 6 9 5c3-1 4 0 5 3l-6 .7 1-3.7M3 11l12-1 3-4.9-6 .1M8 5.1l1 5m-3-3.6 1.1 4.2M17 6c3-3 5-2 5-2m-6 5c3-1 5 0 6 1m-10 .4-1 2.2m-1.9-2.2-1 2.2M14.3 6.7h.2',
  snails:
    'M13 16c3-6-2-13-8-9-4 3-2 9 2 9 5 0 4-7 .9-6-1.6.6-1.4 2.6-.1 2.8M6 16l-4 2v1h18c3-2 1-5-.1-6.2l1.3-4m-7.6 7L17 13l-.8-3.6M21 9h.1M16.2 9h.1',
  cube: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
  compass: 'M12 2v3m0 14v3M2 12h3m14 0h3M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM8 16l2-6 6-2-2 6z',
  adjust: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  album: 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
  leaf: 'M5 17C2 8 10 5 20 3C20 13 18 22 7 19M3 22 15 10M9 16v-5m2 3h4',
  eye: 'M2 12C5 6 8.5 4.8 12 4.8S19 6 22 12C19 18 15.5 19.2 12 19.2S5 18 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  back: 'M20 12H4m7-7-7 7 7 7',
  light: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  dusk: 'M3 15h18M6 19h12M7 15a5 5 0 0 1 10 0M12 4v2M3 8l2 2m14 0 2-2',
  night: 'M20 14a9 9 0 0 1-10-11 9 9 0 1 0 10 11Z',
  reset: 'M4 10a8.3 8.3 0 1 1 1 6M4 4v6h6',
  more: 'M3.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M10.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M17.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0',
  frame: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 12h8',
  full: 'M4 9V4h5M4 4l5 5m6-5h5v5m0-5-5 5m5 6v5h-5m5 0-5-5m-6 5H4v-5m0 5 5-5',
  fish: 'M3 12C8 5 14 6 18 11l4-3v8l-4-3C14 18 8 19 3 12ZM8 12h.2',
  next: 'M5 6h3c4 0 4 12 9 12h3m-3-3 3 3-3 3M5 18h3l2-2m4-8 2-2h4m-3-3 3 3-3 3',
  link: 'M10 14a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 4a4 4 0 0 0-6 0l-4 4a4 4 0 1 0 6 6l2-2',
  check: 'M4 12l5 5L20 6',
  minus: 'M6 12h12',
  plus: 'M6 12h12M12 6v12',
  close: 'M6 6l12 12M6 18 18 6',
  explore: 'M6 4v16l13-8z',
  stop: 'M8 5v14m8-14v14',
};
const svg = (key: keyof typeof icons) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
const it = navigator.language.startsWith('it');
const tr = (en: string, italian: string) => (it ? italian : en);
const nocturnalFish = { cardinal: 'Ignota selene', rummy: 'Ignota nemea', ember: 'Ignota vespera' };
const id = (g: Animal['genome']) => toHash(g).slice(1);

export function controls(
  url: URL,
  view: ReturnType<typeof viewfinder>,
  residents: Animal[],
  pacer: () => Pacer,
  count: number,
  lights: number,
  setCount: (n: number) => void,
  setTier: (tier: Tier | 'auto') => void,
  illuminate: (i: number) => void,
  tour: (active: boolean) => void,
  show: (p?: Plate) => void,
  grazers?: ReturnType<typeof colony>,
  most = 300
) {
  const q = url.searchParams;
  const species = q.has('alien') ? nocturnalFish : fishNames;
  const name = (a: Animal) =>
    typeof a.kind === 'string' ? a.specimen?.name ?? species[a.kind] : specimenName(a.genome, planOf(a.genome), category(a.genome));
  const bar = document.createElement('nav');
  bar.id = 'waterline';
  bar.setAttribute('aria-label', tr('Tools', 'Strumenti'));
  const scape = layoutOf(q);
  const alien = q.has('alien');
  // Wayfinding: the two places above, the tanks and their twins below.
  const doors = places('aquarium', () => location.assign(specimenURL()));
  const top = document.createElement('nav');
  top.id = 'places';
  top.setAttribute('aria-label', 'Vita Ignota');
  top.append(doors);
  const sign = document.createElement('h1');
  sign.id = 'tank-name';
  sign.textContent = tankName(scape, alien);
  const dock = document.createElement('nav');
  dock.id = 'dock';
  dock.setAttribute('aria-label', tr('Aquariums', 'Acquari'));
  const kingdoms = document.createElement('div');
  kingdoms.className = 'kingdoms';
  for (const wild of [false, true]) {
    const b = document.createElement('button');
    b.dataset.kingdom = wild ? 'ignota' : 'nature';
    b.textContent = wild ? 'Ignota' : tr('Nature', 'Natura');
    if (wild === alien) b.setAttribute('aria-current', 'true');
    else b.onclick = () => visit(url, twinOf(scape, wild), wild);
    kingdoms.append(b);
  }
  dock.append(kingdoms);
  for (const layout of layouts) {
    if (!alien && !natural(layout)) continue;
    const b = document.createElement('button');
    b.className = 'tank';
    b.dataset.tank = layout;
    const src = import.meta.env.BASE_URL + 'aquarium/thumb-' + photograph(layout, alien) + '.jpg';
    b.innerHTML = '<img src="' + src + '" alt="" width="360" height="180" draggable="false"/><em>' + tankName(layout, alien) + '</em>';
    if (layout === scape) b.setAttribute('aria-current', 'true');
    b.onclick = () => (layout === scape ? switchTo('front') : visit(url, layout, alien));
    dock.append(b);
  }
  document.body.append(top, sign, bar, dock);
  const panel = document.createElement('section');
  panel.id = 'population';
  panel.hidden = true;
  document.body.append(panel);
  const optics = document.createElement('section');
  optics.id = 'optics';
  optics.hidden = true;
  document.body.append(optics);
  const extras = document.createElement('section');
  extras.id = 'extras';
  extras.hidden = true;
  document.body.append(extras);
  const edit = (key: string, value: string) => {
    q.set(key, value);
    history.replaceState(null, '', url);
    saveTank(url);
  };
  const reload = (key: string, value: string) => {
    q.set(key, value);
    saveTank(url);
    location.replace(url);
  };
  function action(key: keyof typeof icons, text: string, fn: () => void, parent: HTMLElement = bar) {
    const b = document.createElement('button');
    b.setAttribute('aria-label', text);
    b.title = text;
    b.innerHTML = svg(key);
    b.onclick = fn;
    parent.append(b);
    return b;
  }
  // A tool of the rail carries its name under the drawing.
  const tool = (key: keyof typeof icons, name: string, text: string, fn: () => void) => {
    const b = action(key, text, fn);
    b.innerHTML += '<span>' + name + '</span>';
    return b;
  };
  function browse(page: 'gallery' | 'atlas') {
    toggle(false);
    open(false);
    library(url, page, show);
  }
  const pop = tool('fish', tr('Fish', 'Pesci'), tr('Population and quality', 'Popolazione e qualità'), () => open(!!panel.hidden));
  pop.id = 'fish-control';
  pop.setAttribute('aria-controls', panel.id);
  function open(on: boolean) {
    if (on) cameraMenu(false);
    more(false);
    panel.hidden = !on;
    pop.setAttribute('aria-expanded', String(on));
  }
  const enter = () => {
    toggle(false);
    open(false);
    view.dive();
  };
  const lens = tool('cube', tr('View', 'Vista'), tr('Views and backgrounds', 'Viste e sfondi'), () => cameraMenu(!!optics.hidden));
  lens.id = 'camera-menu';
  lens.setAttribute('aria-controls', optics.id);
  const rideLabel = tr('Fish view (F)', 'Occhi del pesce (F)');
  let shoalless = false;
  const days = ['light', 'dusk', 'night'] as const;
  const lamp = tr('Light', 'Luce');
  const sun = tool(days[lights], lamp, lamp, () => {
    lights = (lights + 1) % 3;
    illuminate(lights);
    sun.innerHTML = svg(days[lights]) + '<span>' + lamp + '</span>';
    edit('light', String(lights));
  });
  sun.id = 'lamp';
  const atlas = tool('leaf', tr('Index', 'Indice'), tr('Natural history', 'Indice naturale'), () => browse('atlas'));
  atlas.id = 'index-control';
  const rest = tool('more', tr('More', 'Altro'), tr('More', 'Altro'), () => more(!!extras.hidden));
  rest.id = 'more';
  rest.setAttribute('aria-controls', extras.id);
  function more(on: boolean) {
    if (on) {
      open(false);
      cameraMenu(false);
    }
    extras.hidden = !on;
    rest.setAttribute('aria-expanded', String(on));
  }
  const word = (b: HTMLElement, key: keyof typeof icons, text = b.title) => (b.innerHTML = svg(key) + '<span>' + text + '</span>');
  let playing = false;
  const play = action('explore', tr('Tour', 'Esplora'), () => toggle(!playing), extras);
  play.id = 'tour';
  function toggle(on: boolean) {
    playing = on;
    tour(on);
    play.setAttribute('aria-pressed', String(on));
    word(play, on ? 'stop' : 'explore');
    if (on) {
      more(false);
      view.reset();
      open(false);
    }
  }
  const resetLabel = tr('Reset camera (R)', 'Reimposta camera (R)');
  const whole = tool('frame', tr('Whole', 'Intera'), resetLabel, () => switchTo('front'));
  whole.id = 'whole';
  whole.setAttribute('aria-keyshortcuts', 'R 0');
  const link = action('link', tr('Copy aquarium link', 'Copia link alla vasca'), async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      word(link, 'check');
      setTimeout(() => word(link, 'link'), 1300);
    } catch {
      window.prompt(link.title, url.href);
    }
  }, extras);
  const expand = action('full', tr('Full screen', 'Schermo intero'), async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
      else document.body.classList.add('immersed');
    } catch {
      document.body.classList.add('immersed');
    }
  }, extras);
  word(play, 'explore');
  word(link, 'link');
  word(expand, 'full');
  const tag = document.createElement('div');
  document.body.append(tag);
  const caption = action(
    'next',
    '',
    () => {
      if (view.pilot.active) return view.surface();
      if (!view.tracking) return browse('atlas');
      if (typeof view.tracking?.kind === 'string') return enter();
      location.assign(specimenURL(view.tracking?.genome));
    },
    tag
  );
  const dive = action('eye', rideLabel, enter, tag);
  dive.id = 'onboard';
  const auto = action('fish', tr('Swim with the school (Space)', 'Nuoto automatico (Spazio)'), () => view.release(), tag);
  auto.id = 'schooling';
  const adjust = action('adjust', lens.title, () => cameraMenu(!!optics.hidden), tag);
  const surfaceReset = action('reset', resetLabel, () => switchTo('front'), tag);
  adjust.id = 'inside-camera-menu';
  adjust.setAttribute('aria-controls', optics.id);
  tag.id = 'animal';
  tag.hidden = true;
  const modeNames = [
    ['front', 'frame', tr('Front', 'Frontale'), '0'],
    ['orbit', 'cube', tr('Orbit', 'Orbita'), 'O'],
    ['free', 'compass', tr('Free', 'Libera'), 'V'],
    ['pov', 'eye', tr('Fish', 'Pesce'), 'F'],
  ] as const;
  function switchTo(mode: (typeof modeNames)[number][0]) {
    toggle(false);
    open(false);
    cameraMenu(false);
    if (mode === 'front') view.reset();
    if (mode === 'orbit') view.rotate();
    if (mode === 'free') view.explore();
    if (mode === 'pov' && view.mode !== 'pov') {
      if (view.pilot.free) view.surface();
      if (!shoalless) view.dive();
    }
  }
  const modes = document.createElement('div');
  modes.className = 'modes';
  optics.append(modes);
  for (const [id, icon, name, key] of modeNames) {
    const item = action(icon, name + ' (' + key + ')', () => switchTo(id), modes);
    item.dataset.mode = id;
    item.innerHTML += '<span>' + name + '</span>';
  }
  const paper = document.createElement('div');
  paper.className = 'papers';
  const line = document.createElement('div');
  line.innerHTML = '<span>' + tr('Background', 'Sfondo') + '</span><output></output>';
  optics.append(line, paper);
  function reflectScreen() {
    const active = screenOf(q.get('bg'));
    line.querySelector('output')!.textContent = screens[active][it ? 3 : 2];
    for (const el of paper.querySelectorAll('button')) el.setAttribute('aria-pressed', String(el.dataset.bg === active));
  }
  function applyScreen(id: Screen) {
    setScreen(id);
    edit('bg', id);
    reflectScreen();
  }
  const compare = action(
    'album',
    tr('Compare backgrounds', 'Confronta sfondi'),
    () => {
      cameraMenu(false);
      library(url, 'screens', undefined, applyScreen);
    },
    line
  );
  compare.id = 'backdrops';
  for (const id of screenNames) {
    const [hi, lo, en, ita] = screens[id];
    const b = action(
      'check',
      it ? ita : en,
      () => {
        applyScreen(id);
      },
      paper
    );
    b.dataset.bg = id;
    b.style.setProperty('--back', 'linear-gradient(' + hi + ',' + lo + ')');
  }
  reflectScreen();
  const response = document.createElement('label');
  response.innerHTML =
    '<span>' +
    tr('Sensitivity', 'Sensibilità') +
    '</span><input type="range" min="25" max="175" value="100" step="5"><output></output>';
  const sensitivity = response.querySelector('input')!;
  function reflectSpeed() {
    view.pilot.sensitivity = sensitivity.valueAsNumber / 100;
    response.querySelector('output')!.value = sensitivity.value + '%';
  }
  try {
    sensitivity.value = localStorage.getItem('ignota.look') || '100';
  } catch {
    /* Private browser */
  }
  sensitivity.oninput = () => {
    reflectSpeed();
    try {
      localStorage.setItem('ignota.look', sensitivity.value);
    } catch {
      /* Private browser */
    }
  };
  sensitivity.onpointerup = () => sensitivity.blur();
  reflectSpeed();
  const zoom = document.createElement('div');
  zoom.className = 'lens-zoom';
  action('minus', tr('Zoom out', 'Allontana'), () => view.magnify(1 / 1.4), zoom);
  const scale = document.createElement('output');
  zoom.append(scale);
  action('plus', tr('Zoom in', 'Avvicina'), () => view.magnify(1.4), zoom);
  optics.append(response, zoom);
  function reflectMode() {
    for (const el of modes.querySelectorAll('button')) {
      el.setAttribute('aria-pressed', String(el.dataset.mode === view.mode));
      if (el.dataset.mode === 'pov') el.disabled = shoalless;
    }
    scale.value = (view.pilot.active ? view.pilot.power : view.zoom).toFixed(1) + '×';
  }
  function cameraMenu(on: boolean) {
    if (on) {
      toggle(false);
      open(false);
      more(false);
      reflectMode();
    }
    optics.hidden = !on;
    for (const button of [lens, adjust]) button.setAttribute('aria-expanded', String(on));
  }
  cameraMenu(false);
  open(false);
  const reflectHome = () => (whole.hidden = view.home);
  function select(a?: Animal, inside = false, manual = false, plate?: Plate) {
    document.body.classList.toggle('submerged', inside);
    tag.hidden = !a && !plate && !inside;
    surfaceReset.hidden = adjust.hidden = !inside;
    reflectMode();
    if (view.pilot.free) {
      dive.hidden = true;
      auto.hidden = true;
      caption.title = tr('Back (Esc)', 'Indietro (Esc)');
      caption.setAttribute('aria-label', caption.title);
      caption.innerHTML = svg('back') + '<em>' + tr('Free camera', 'Camera libera') + '</em>';
      return;
    }
    if (plate) {
      dive.hidden = true;
      auto.hidden = true;
      caption.title = atlas.title;
      caption.setAttribute('aria-label', plate.name + ' · ' + atlas.title);
      caption.innerHTML = svg('leaf') + '<em>' + plate.name + '</em>';
      return;
    }
    if (!a) return;
    const natural = typeof a.kind === 'string';
    dive.hidden = inside || !a.genome.plan.pisces;
    auto.hidden = !inside;
    auto.setAttribute('aria-pressed', String(!manual));
    auto.title = manual
      ? tr('Swim with the school (Space)', 'Nuoto automatico (Spazio)')
      : tr('Take control (Space)', 'Guida (Spazio)');
    auto.setAttribute('aria-label', auto.title);
    caption.title = inside ? tr('Follow (Esc)', 'Segui (Esc)') : natural ? rideLabel : label(a.genome);
    caption.setAttribute('aria-label', name(a) + ' · ' + caption.title);
    caption.innerHTML = (inside ? svg('back') : '') + '<em>' + name(a) + '</em>' + (natural || inside ? '' : svg('next'));
  }

  const title = most < 300 ? tr('Animals', 'Animali') : tr('Fish', 'Pesci'),
    quality = tr('Quality', 'Qualità');
  panel.innerHTML = `<div><label for="fish-count">${title}</label><output id="total"></output></div>
    <div id="quantity"><input type="range" id="fish-count" min="0" max="${most}" step="1"></div>
    <div><span>${quality}</span><output id="rate"></output></div>
    <div id="tiers" role="group" aria-label="${quality}"></div>
    <div id="stock"><span>Aquatica</span></div>`;
  if(!q.has('alien')) {
    const picker=document.createElement('select');
    picker.id='species';
    picker.setAttribute('aria-label',tr('Fish species','Specie di pesce'));
    picker.add(new Option(tr('Mixed school','Branco misto'),''));
    for(const f of scape==='reef'?marine:freshwater) picker.add(new Option(it?f.common:f.name,f.id));
    if(scape==='reef') picker.add(new Option('Ignota spp.','pelagic'));
    picker.value=q.get('species') ?? '';
    picker.onchange=()=>{
      const tracked = Number(q.get('follow'));
      for (const key of ['follow','pov','focus','tour','individual']) q.delete(key);
      if (tracked > 0 && tracked <= count) q.set('follow',String(tracked));
      if(picker.value) q.set('species',picker.value);
      else q.delete('species');
      saveTank(url);
      location.replace(url);
    };
    panel.prepend(picker);
  }
  const input = panel.querySelector('input')!;
  const total = panel.querySelector<HTMLElement>('#total')!;
  function amount(n: number) {
    count = Math.min(most, Math.max(0, n));
    shoalless = count === 0 && !residents.some((r) => r.genome.plan.pisces);
    total.textContent = count + ' / ' + most;
    input.value = String(count);
    setCount(count);
  }
  amount(count);
  const change = (n: number) => {
    amount(n);
    edit('fish', String(count));
  };
  input.oninput = () => change(input.valueAsNumber);
  const row = input.parentElement!;
  row.prepend(action('minus', tr('Remove a fish', 'Togli un pesce'), () => change(count - 1), row));
  action('plus', tr('Add a fish', 'Aggiungi un pesce'), () => change(count + 1), row);
  if (grazers) {
    let previous = row;
    for (const kind of ['shrimp', 'snails'] as const) {
      const shrimp = kind === 'shrimp';
      const group = document.createElement('div');
      group.id = 'stock-' + kind;
      group.className = 'grazer';
      previous.after(group);
      previous = group;
      const label = shrimp ? tr('Shrimp', 'Gamberetti') : tr('Snails', 'Chiocciole');
      const focus = action(
        kind,
        tr('Find', 'Trova') + ' ' + label.toLowerCase(),
        () => {
          const selected = view.moving;
          const i = selected?.kind === kind ? (selected.index + 1) % grazers.count(kind) : 0;
          const o = grazers.get(kind, i);
          if (!o) return;
          toggle(false);
          open(false);
          view.inspect(o);
        },
        group
      );
      focus.innerHTML += '<span>' + label + '</span>';
      const refresh = () => {
        const n = grazers.count(kind);
        focus.disabled = minus.disabled = n === 0;
        plus.disabled = n === limits[kind];
        display.textContent = String(n);
        q.set(kind, String(n));
      };
      function set(increment: number) {
        if (!grazers) return;
        grazers.change(kind, grazers.count(kind) + increment);
        refresh();
        if (view.moving?.kind === kind && view.moving.index >= grazers.count(kind)) view.reset();
        edit(kind, String(grazers.count(kind)));
      }
      const minus = action(
        'minus',
        shrimp ? tr('Remove a shrimp', 'Togli un gamberetto') : tr('Remove a snail', 'Togli una chiocciola'),
        () => set(-1),
        group
      );
      const display = document.createElement('output');
      display.setAttribute('aria-label', label);
      group.append(display);
      const plus = action(
        'plus',
        shrimp ? tr('Add a shrimp', 'Aggiungi un gamberetto') : tr('Add a snail', 'Aggiungi una chiocciola'),
        () => set(1),
        group
      );
      refresh();
    }
  }
  const tierBox = panel.querySelector<HTMLElement>('#tiers')!;
  function reflectTier() {
    for (const el of tierBox.children) el.setAttribute('aria-pressed', String(el.id === (q.get('tier') || 'auto')));
  }
  (['auto', 'high', 'medium', 'low'] as const).forEach((tier, i) => {
    const b = document.createElement('button');
    b.id = tier;
    b.textContent = it ? ['Auto', 'Alta', 'Media', 'Bassa'][i] : ['Auto', 'High', 'Mid', 'Low'][i];
    b.onclick = () => {
      setTier(tier);
      if (tier === 'auto') q.delete('tier');
      else q.set('tier', tier);
      history.replaceState(null, '', url);
      reflectTier();
    };
    tierBox.append(b);
  });
  reflectTier();
  const rate = panel.querySelector<HTMLElement>('#rate')!;
  window.setInterval(() => {
    reflectHome();
    if (!optics.hidden) reflectMode();
    if (!panel.hidden)
      rate.textContent = Math.round(pacer().state.fps) + ' fps · ' + Math.round(pacer().state.scale * 100) + '%';
  }, 500);
  const stock = panel.querySelector<HTMLElement>('#stock')!;
  const ids = residents.map((a) => id(a.genome));
  // A shared link must work even if the visitor has a different saved tank.
  q.set('stock', ids.join(','));
  q.set('fish', String(count));
  q.set('light', String(lights));
  history.replaceState(null, '', url);
  action(
    'next',
    tr('Recombine fish', 'Ricombina pesci'),
    () => reload('spawn', String(Math.floor(Math.random() * 1e9))),
    stock
  );
  const add = action(
    'plus',
    tr('New specimen', 'Nuovo esemplare'),
    () => {
      const next = draw('aquatic', '');
      reload('stock', [...ids, id(next)].join(','));
    },
    stock
  );
  add.disabled = ids.length >= slots;
  residents.forEach((a, i) => {
    const line = document.createElement('div'),
      item = document.createElement('button');
    item.textContent = name(a);
    item.title = label(a.genome);
    item.onclick = () => {
      toggle(false);
      view.follow(a);
      open(false);
    };
    line.append(item);
    action(
      'close',
      tr('Remove', 'Rimuovi') + ' ' + label(a.genome),
      () => reload('stock', ids.filter((_, j) => j !== i).join(',')),
      line
    );
    panel.append(line);
  });
  let timer = 0;
  const chrome = [top, dock, bar, tag];
  function wake() {
    document.body.classList.remove('immersed');
    clearTimeout(timer);
    // The way around stays long enough to be read. A film, a dive or full screen clears it sooner.
    const watching = playing || view.pilot.active || !!document.fullscreenElement;
    timer = window.setTimeout(
      () => {
        if (panel.hidden && optics.hidden && extras.hidden && !chrome.some((el) => el.matches(':hover,:has(:focus-visible)')))
          document.body.classList.add('immersed');
      },
      watching ? 4300 : 14000
    );
  }
  for (const event of ['wheel', 'keydown', 'focusin']) window.addEventListener(event, wake, { passive: true });
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!view.pilot.active || e.clientY < 103 || !optics.hidden) wake();
    },
    { capture: true, passive: true }
  );
  window.addEventListener(
    'pointerdown',
    (e) => {
      const asleep = document.body.classList.contains('immersed');
      wake();
      if (!optics.hidden && !(e.target as Element).closest('#optics,#camera-menu,#inside-camera-menu')) {
        cameraMenu(false);
        if ((e.target as Element).matches('canvas')) {
          e.stopPropagation();
          return;
        }
      }
      if (view.pilot.active || !(e.target as Element).matches('canvas')) return;
      // The tap that brings the controls back does nothing else.
      if (asleep && e.pointerType === 'touch') view.wake();
      if (!panel.hidden || !extras.hidden) {
        open(false);
        more(false);
        e.stopPropagation();
        return;
      }
      if (playing) toggle(false);
    },
    true
  );
  window.addEventListener(
    'wheel',
    () => {
      if (playing) toggle(false);
    },
    { passive: true }
  );
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#aquatic-atlas[open]')) return;
    if (e.key === 'Escape' && !optics.hidden) {
      cameraMenu(false);
      return;
    }
    if ((e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) && e.key !== 'Escape') return;
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
    if (e.code === 'KeyR') {
      if (!e.repeat) switchTo('front');
      return;
    }
    if (!e.repeat && e.code === 'KeyO') {
      switchTo('orbit');
      return;
    }
    if (!e.repeat && e.code === 'KeyV') {
      if (view.pilot.free) view.surface();
      else switchTo('free');
      return;
    }
    if (!e.repeat && e.code === 'KeyI' && !view.pilot.active) {
      browse('atlas');
      return;
    }
    if (!e.repeat && e.code === 'KeyF' && !shoalless) {
      if (view.pilot.free) switchTo('pov');
      else enter();
      return;
    }
    if (e.key === '+' || e.key === '=') view.magnify(1.4);
    if (e.key === '-') view.magnify(1 / 1.4);
    if (view.pilot.active) {
      if (e.key === 'Escape') view.surface();
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        view.release();
      }
      if (e.key === '0') whole.click();
      return;
    }
    if (e.key === 'Escape') {
      if (!panel.hidden || !extras.hidden) {
        open(false);
        more(false);
      } else whole.click();
    }
    if (e.key === '0') whole.click();
  });
  wake();
  if (q.has('tour')) toggle(true);
  return { select };
}

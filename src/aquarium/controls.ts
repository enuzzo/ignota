import { filled, travel } from '../ui/travel';
import { draw } from '../genome/collection';
import { glyph as svg, type Icon } from '../ui/icons';
import { corner, save, section, slider, tongue, tool } from '../ui/panel';
import { title } from '../ui/title';
import { strip } from '../ui/strip';
import { italian as it, photo, tankItem, tr } from '../ui/worlds';
import './controls.css';
import { label } from '../genome/genome';
import type { Pacer, Tier } from '../render/pacer';
import { leave, placeOf, saveTank, tankName, tankOf, visit, type Place } from './catalog';
import { library } from './atlas';
import { fishNames, type Plate } from './plates';
import { shelf } from './shelf';
import { listen, watch } from './sound';
import { nameOf } from './stocking';
import { setScreen } from './backdrop';
import { gate } from '../render/gate';
import { turn } from '../ui/turn';
import { screenNames, screenOf, screens, type Screen } from './screens';
import type { Population } from './population';
import type { Animal, viewfinder } from './view';

const nocturnalFish = { cardinal: 'Ignota selene', rummy: 'Ignota nemea', ember: 'Ignota vespera' };

export function controls(
  url: URL,
  view: ReturnType<typeof viewfinder>,
  pacer: () => Pacer,
  lights: number,
  setTier: (tier: Tier | 'auto') => void,
  illuminate: (i: number) => void,
  tour: (active: boolean) => void,
  show: (p?: Plate) => void,
  stocking: Omit<Parameters<typeof shelf>[0], 'write' | 'close'> & {
    write: (next: Population) => void;
  },
  feed: () => void
) {
  const q = url.searchParams;
  const species = q.has('alien') ? nocturnalFish : fishNames;
  const name = (a: Animal) =>
    typeof a.kind === 'string' ? a.specimen?.name ?? species[a.kind] : nameOf(a.genome);
  const scape = placeOf(q);
  const alien = q.has('alien');
  const here = tankItem(scape, alien);
  const sign = document.createElement('h1');
  sign.id = 'tank-name';
  sign.className = 'chrome';
  const words = document.createElement('span');
  words.textContent = tankName(scape, alien);
  sign.append(words);
  document.body.append(sign);
  turn();
  // The doors, the drawer, the wall: another tank is a journey, the open one is seen whole again, a family draws a creature.
  const around = strip(({ id, tank }) => {
    if (!tank) leave(url, draw('all', id));
    else if (id === here?.id) switchTo('front');
    else visit(url, tank.scape as Place, tank.alien);
  }, () => {
    toggle(false);
    open(false);
    tune(false);
  });
  around.place(here?.id ?? '');
  const pane = document.querySelector('#pane')!;
  new ResizeObserver(() => view.stand(pane.getBoundingClientRect(), around.acts.offsetHeight)).observe(pane);
  const news = document.createElement('p');
  news.id = 'coming';
  news.className = 'chrome';
  news.setAttribute('role', 'status');
  const animals = shelf({
    ...stocking,
    coming(names) {
      stocking.coming(names);
      if (!names.length) return news.remove();
      const [first, ...others] = names;
      news.innerHTML = '<em></em><span>' + (others.length ? '+' + others.length + ' ' : '') + tr('on the way', 'in arrivo') + '</span>';
      news.querySelector('em')!.textContent = first;
      if (!news.isConnected) document.body.append(news);
    },
    write(next) {
      toggle(false);
      stocking.write(next);
      history.replaceState(null, '', url);
      saveTank(url);
    },
  });
  const panel = animals.root;
  const { box: buttons, panel: tuning, open: tune, button, fullscreen, tune: lamp, aside } = corner(
    around,
    { icon: 'light', name: tr('Light', 'Luce'), rest: tr('and background', 'e sfondo'), title: tr('Light, background, views', 'Luce, sfondo, viste') },
    () => document.body.classList.add('immersed', 'alone'),
    () => {
      around.close();
      toggle(false);
      open(false);
      reflectMode();
    }
  );
  const edit = (key: string, value: string) => {
    q.set(key, value);
    history.replaceState(null, '', url);
    saveTank(url);
  };
  const reload = (key: string, value: string) => {
    q.set(key, value);
    saveTank(url);
    travel(url, true);
  };
  function action(icon: Icon, text: string, fn: () => void, parent: HTMLElement) {
    const b = document.createElement('button');
    b.setAttribute('aria-label', text);
    b.title = text;
    b.innerHTML = svg(icon);
    b.onclick = fn;
    parent.append(b);
    return b;
  }
  function browse() {
    toggle(false);
    open(false);
    tune(false);
    library(url, 'atlas', show);
  }
  function open(on: boolean) {
    if (on) tune(false);
    if (on === !panel.hidden) return;
    around.guest.open = on;
    around.guest.close = () => open(false);
    animals.show(on);
    choose.setAttribute('aria-pressed', String(on));
    window.dispatchEvent(new Event('drawer'));
  }
  const enter = () => {
    toggle(false);
    open(false);
    view.dive();
  };

  const rideLabel = tr('Fish view (F)', 'Occhi del pesce (F)');
  const shoalless = () => !view.rides();
  // Three photographs of this very tank, at three hours.
  const hours = section(tuning, 'hours', tr('Light', 'Luce'));
  hours.id = 'lamp';
  ([['', tr('Day', 'Giorno')], ['-dusk', tr('Dusk', 'Tramonto')], ['-night', tr('Night', 'Notte')]] as const).forEach(([hour, name], i) => {
    const b = document.createElement('button');
    b.dataset.light = String(i);
    b.title = name;
    b.setAttribute('aria-label', name);
    if (here) b.innerHTML = `<img src="${photo(here, hour)}" alt="" loading="lazy" draggable="false">`;
    b.onclick = () => {
      lights = i;
      illuminate(i);
      edit('light', String(i));
      reflectLight();
    };
    hours.append(b);
  });
  const reflectLight = () => [...hours.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === lights)));
  reflectLight();

  const papers = section(tuning, 'swatches', tr('Background', 'Sfondo'));
  function reflectScreen() {
    const active = screenOf(q.get('bg'));
    for (const el of papers.querySelectorAll('[data-bg]')) el.setAttribute('aria-pressed', String((el as HTMLElement).dataset.bg === active));
  }
  function applyScreen(id: Screen) {
    setScreen(id);
    edit('bg', id);
    reflectScreen();
  }
  for (const id of screenNames) {
    const [hi, lo, en, ita] = screens[id];
    const b = document.createElement('button');
    b.dataset.bg = id;
    b.title = it ? ita : en;
    b.setAttribute('aria-label', b.title);
    b.style.setProperty('--back', 'linear-gradient(' + hi + ',' + lo + ')');
    b.onclick = () => applyScreen(id);
    papers.append(b);
  }
  // Side by side only where the photographs are of this very tank.
  if (!tankOf(scape)) action('album', tr('Compare backgrounds', 'Confronta sfondi'), () => {
    tune(false);
    library(url, 'screens', undefined, applyScreen);
  }, papers).id = 'backdrops';
  reflectScreen();

  // The lens: a slider that says where the picture is, and takes it elsewhere by the difference.
  const power = () => (view.pilot.active ? view.pilot.power : view.zoom);
  let asked = 0;
  const lens = slider(tuning, 'zoom', tr('Zoom (+ and -)', 'Zoom (+ e -)'), ['far', 'near'], [0, 1, 0.005], (v) => {
    const next = Math.exp(v * Math.log(12));
    view.magnify(next / (asked || power()));
    asked = next;
  });
  lens.input.addEventListener('change', () => (asked = 0));

  const tools = section(tuning, 'tools');
  const looks = tool(tools, 'camera-menu', 'cube', tr('View', 'Vista'), tr('Views', 'Viste'), () => unfold(optics.hidden ? optics : undefined));
  const shot = tool(tools, 'still', 'camera', tr('Photo', 'Foto'), tr('Save a photo', 'Salva una foto'), () => {
    // Asked for after the scene asked for its own frame: the picture is still in the buffer.
    gate.whole = true;
    requestAnimationFrame(() => {
      gate.whole = false;
      const live = document.querySelector<HTMLCanvasElement>('#stage canvas')!, copy = document.createElement('canvas');
      copy.width = live.width;
      copy.height = live.height;
      copy.getContext('2d')!.drawImage(live, 0, 0);
      copy.toBlob((picture) => save(picture, 'vita-ignota-' + sign.textContent!.toLowerCase() + '.jpg'), 'image/jpeg', 0.94);
      shot.done();
    });
  });
  const link = tool(tools, 'link', 'link', 'Link', tr('Copy aquarium link', 'Copia link alla vasca'), async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      link.done();
    } catch {
      window.prompt(link.title, url.href);
    }
  });
  tool(tools, 'index-control', 'leaf', tr('Index', 'Indice'), tr('Natural history (I)', 'Indice naturale (I)'), browse);
  let playing = false;
  const play = tool(tools, 'tour', 'play', tr('Tour', 'Giro'), tr('Tour', 'Giro'), () => toggle(!playing));
  function toggle(on: boolean) {
    if (on === playing) return;
    playing = on;
    document.body.classList.toggle('touring', on);
    tour(on);
    play.setAttribute('aria-pressed', String(on));
    play.face(on ? 'stop' : 'play');
    if (on) {
      tune(false);
      view.reset();
      open(false);
    }
  }
  tongue(tools);
  const more = tool(tools, 'more', 'more', tr('More', 'Altro'), tr('More', 'Altro'), () => unfold(extras.hidden ? extras : undefined));
  // Two folds under the tools, one open at a time.
  const optics = section(tuning, 'fold');
  optics.id = 'optics';
  const extras = section(tuning, 'fold');
  extras.id = 'extras';
  function unfold(fold?: HTMLElement) {
    for (const [f, b] of [[optics, looks], [extras, more]] as const) {
      f.hidden = f !== fold;
      b.setAttribute('aria-expanded', String(f === fold));
    }
    fold?.scrollIntoView({ block: 'nearest' });
  }
  unfold();

  const resetLabel = tr('Whole tank (R)', 'Vasca intera (R)');
  const whole = button('whole', resetLabel, () => switchTo('front'));
  whole.innerHTML = svg('vat');
  whole.setAttribute('aria-keyshortcuts', 'R 0');
  // The voice of the tank stands in sight: a tank that says nothing does not say that it could.
  const speaker = button('sound', tr('Sound', 'Suono'), () => listen(speaker.getAttribute('aria-pressed') !== 'true'));
  speaker.dataset.sound = '';
  watch((on) => {
    speaker.innerHTML = svg(on ? 'sound' : 'silence');
    speaker.setAttribute('aria-pressed', String(on));
  });
  buttons.prepend(whole, speaker);
  const pinch = action('feed', tr('Feed', 'Dai da mangiare'), () => {
    if (!pinch.matches(':focus-visible')) pinch.blur();
    feed();
  }, around.acts);
  pinch.id = 'feed';
  pinch.className = 'act';
  pinch.title = tr('Feed (Space)', 'Dai da mangiare (Spazio)');
  pinch.innerHTML += '<span>' + tr('Food', 'Cibo') + '</span>';
  // Who lives here is the visitor's to decide, and that has to be seen without opening anything.
  const choose = action('stock', tr('Choose the animals', 'Scegli gli animali'), () => {
    if (!choose.matches(':focus-visible')) choose.blur();
    open(!!panel.hidden);
  }, around.acts);
  choose.id = 'choose';
  choose.className = 'act line';
  choose.innerHTML += '<span>' + tr('Animals', 'Animali') + '</span>';
  // First who lives here, then in what light, last what one comes back for.
  lamp.before(choose);
  // Another tank of this kind, whichever: beside the name, where the eye looks for where it is.
  const dice = action('dice', tr('Surprise me: another tank', 'Sorprendimi: un’altra vasca'), () => around.another(), sign);
  dice.id = 'another';
  title(sign, words, around.acts);
  const tag = document.createElement('div');
  document.body.append(tag);
  const caption = action(
    'next',
    '',
    () => {
      if (view.pilot.active) return view.surface();
      if (!view.tracking) return browse();
      if (typeof view.tracking?.kind === 'string') return enter();
      leave(url, view.tracking.genome);
    },
    tag
  );
  const dive = action('eye', rideLabel, enter, tag);
  dive.id = 'onboard';
  const auto = action('fish', tr('Swim with the school (Space)', 'Nuoto automatico (Spazio)'), () => view.release(), tag);
  auto.id = 'schooling';
  tag.id = 'animal';
  tag.className = 'chrome';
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
    tune(false);
    if (mode === 'front') view.reset();
    if (mode === 'orbit') view.rotate();
    if (mode === 'free') view.explore();
    if (mode === 'pov' && view.mode !== 'pov') {
      if (view.pilot.free) view.surface();
      if (!shoalless()) view.dive();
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
  const speed = slider(optics, 'sensitivity', tr('Sensitivity', 'Sensibilità'), ['slow', 'fast'], [25, 175, 5], () => {
    reflectSpeed();
    try {
      localStorage.setItem('ignota.look', sensitivity.value);
    } catch {
      /* Private browser */
    }
  });
  const sensitivity = speed.input;
  function reflectSpeed() {
    view.pilot.sensitivity = sensitivity.valueAsNumber / 100;
    speed.show(sensitivity.valueAsNumber, sensitivity.value + '%');
  }
  try {
    sensitivity.value = localStorage.getItem('ignota.look') || '100';
  } catch {
    /* Private browser */
  }
  reflectSpeed();
  function reflectMode() {
    for (const el of modes.querySelectorAll('button')) {
      el.setAttribute('aria-pressed', String(el.dataset.mode === view.mode));
      if (el.dataset.mode === 'pov') el.disabled = shoalless();
    }
    lens.show(Math.log(power()) / Math.log(12), power().toFixed(1) + 'x');
  }
  open(false);
  const reflectHome = () => (whole.hidden = view.home);
  function select(a?: Animal, inside = false, manual = false, plate?: Plate) {
    document.body.classList.toggle('submerged', inside);
    aside(inside);
    tag.hidden = !a && !plate && !inside;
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
      caption.title = tr('Natural history', 'Indice naturale');
      caption.setAttribute('aria-label', plate.name + ' · ' + caption.title);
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

  const quality = tr('Quality', 'Qualità');
  const picture = document.createElement('div');
  picture.id = 'quality';
  picture.innerHTML = `<div><span>${quality}</span><output id="rate"></output></div>
    <div id="tiers" role="group" aria-label="${quality}"></div>`;
  extras.append(picture);
  const tierBox = picture.querySelector<HTMLElement>('#tiers')!;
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
  const rate = picture.querySelector<HTMLElement>('#rate')!;
  window.setInterval(() => {
    reflectHome();
    if (tuning.hidden) return;
    if (!asked) reflectMode();
    if (!extras.hidden)
      rate.textContent = Math.round(pacer().state.fps) + ' fps · ' + Math.round(pacer().state.scale * 100) + '%';
  }, 500);
  // A shared link must work even if the visitor has a different saved tank.
  q.set('light', String(lights));
  history.replaceState(null, '', url);
  const mix = action('next', tr('Another arrangement', 'Altra disposizione'), () => reload('spawn', String(Math.floor(Math.random() * 1e9))), extras);
  mix.id = 'arrangement';
  mix.innerHTML += '<span>' + mix.title + '</span>';
  let timer = 0;
  const chrome = '.chrome:not(#tank-name)';
  function wake() {
    document.body.classList.remove('immersed', 'alone');
    clearTimeout(timer);
    // The way around stays long enough to be read. A film, a dive or full screen clears it sooner.
    const watching = playing || view.pilot.active || filled();
    timer = window.setTimeout(
      () => {
        if (panel.hidden && tuning.hidden && !document.body.classList.contains('choosing') && !document.querySelector('dialog[open]') &&
          ![...document.querySelectorAll(chrome)].some((el) => el.matches(':hover,:focus-visible,:has(:focus-visible)')))
          document.body.classList.add('immersed', ...(watching ? ['alone'] : []));
      },
      watching ? 4300 : 14000
    );
  }
  for (const event of ['wheel', 'keydown', 'focusin']) window.addEventListener(event, wake, { passive: true });
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!view.pilot.active || e.clientY < 103 || !tuning.hidden) wake();
    },
    { capture: true, passive: true }
  );
  window.addEventListener(
    'pointerdown',
    (e) => {
      const asleep = document.body.classList.contains('immersed');
      wake();
      if (view.pilot.active || !(e.target as Element).matches('canvas')) return;
      // The tap that brings the controls back does nothing else.
      if (asleep && e.pointerType === 'touch') view.wake();
      // The shelf stays: whoever is choosing goes on looking at the fish.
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
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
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
      browse();
      return;
    }
    if (!e.repeat && e.code === 'KeyF' && !shoalless()) {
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
      if (!panel.hidden) open(false);
      else whole.click();
    }
    if (e.key === '0') whole.click();
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) fullscreen();
    if (e.code === 'Space') {
      e.preventDefault();
      if (!pinch.hidden) feed();
    }
  });
  wake();
  if (q.has('tour')) toggle(true);
  // An empty tank asks for its fish.
  if (!Object.values(stocking.read()).some((n) => n > 0) && !q.has('tour')) open(true);
  return { select, animals };
}

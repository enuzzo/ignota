import './controls.css';
import { label, planOf, toHash } from '../genome/genome';
import { category, draw } from '../genome/collection';
import { specimenName } from '../genome/names';
import type { Pacer, Tier } from '../render/pacer';
import { layoutOf, saveTank, slots, specimenURL } from './catalog';
import { library } from './atlas';
import { fishNames, titles, type Plate } from './plates';
import type { Animal, viewfinder } from './view';

const icons = {
  album:'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
  leaf:'M5 17C2 8 10 5 20 3C20 13 18 22 7 19M3 22 15 10M9 16v-5m2 3h4',
  eye: 'M2 12C5 6 8.5 4.8 12 4.8S19 6 22 12C19 18 15.5 19.2 12 19.2S5 18 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  back: 'M20 12H4m7-7-7 7 7 7',
  light: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  dusk: 'M3 15h18M6 19h12M7 15a5 5 0 0 1 10 0M12 4v2M3 8l2 2m14 0 2-2',
  night: 'M20 14a9 9 0 0 1-10-11 9 9 0 1 0 10 11Z',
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
const name = (a: Animal) => typeof a.kind==='string'? fishNames[a.kind]:specimenName(a.genome, planOf(a.genome), category(a.genome));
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
  show:(p?:Plate)=>void
) {
  const q = url.searchParams;
  const bar = document.createElement('nav');
  bar.id = 'waterline';
  bar.setAttribute('aria-label', 'Aquarium');
  document.body.append(bar);
  const panel = document.createElement('section');
  panel.id = 'population';
  panel.hidden = true;
  document.body.append(panel);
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
  action('back', tr('Specimen', 'Esemplare'), () => location.assign(specimenURL()));
  function browse(page:'gallery'|'atlas') {
    toggle(false);
    open(false);
    library(url,page,show);
  }
  const album=action('album',tr('Aquariums','Vasche'),()=>browse('gallery'));
  album.id='aquariums';
  album.innerHTML+='<em>'+titles[layoutOf(q)]+'</em>';
  const atlas=action('leaf',tr('Natural history','Indice naturale'),()=>browse('atlas'));
  atlas.id='index-control';
  const pop = action('fish', tr('Population and quality', 'Popolazione e qualità'), () => open(!!panel.hidden));
  pop.id = 'fish-control';
  pop.setAttribute('aria-controls', panel.id);
  function open(on: boolean) {
    panel.hidden = !on;
    pop.setAttribute('aria-expanded', String(on));
  }
  open(false);
  const size = document.createElement('output');
  pop.append(size);
  const enter = () => {toggle(false); open(false); view.dive()};
  const eyes = action('eye', tr('Fish view (F)', 'Occhi del pesce (F)'), enter);
  eyes.id='fish-view';
  const days = ['light', 'dusk', 'night'] as const;
  const sun = action(days[lights], tr('Light', 'Luce'), () => {
    lights = (lights + 1) % 3;
    illuminate(lights);
    sun.innerHTML = svg(days[lights]);
    edit('light', String(lights));
  });
  let playing = false;
  const play = action('explore', tr('Tour', 'Esplora'), () => toggle(!playing));
  play.id = 'tour';
  function toggle(on: boolean) {
    playing = on;
    tour(on);
    play.setAttribute('aria-pressed', String(on));
    play.innerHTML = svg(on ? 'stop' : 'explore');
    if (on) {view.surface();open(false);}
  }
  const whole = action('frame', tr('Whole tank', 'Vasca intera'), () => {
    toggle(false);
    view.reset();
  });
  whole.id = 'whole';
  const link = action('link', tr('Copy aquarium link', 'Copia link alla vasca'), async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      link.innerHTML = svg('check');
      setTimeout(() => (link.innerHTML = svg('link')), 1300);
    } catch {
      window.prompt(link.title, url.href);
    }
  });
  const expand=action('full', tr('Full screen', 'Schermo intero'), async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
      else document.body.classList.add('immersed');
    } catch {
      document.body.classList.add('immersed');
    }
  });
  // On compact screens keep the 44 px targets and move secondary
  // functions into the population drawer.
  const overflow=document.createElement('div');
  overflow.id='tank-options';
  const layoutBar=()=>{
    const narrow=innerWidth<480;
    if(narrow) {
      panel.append(overflow);
      overflow.append(play,link,expand);
      if(innerWidth<352)overflow.prepend(sun);
      else bar.insertBefore(sun,whole);
    } else {
      bar.insertBefore(sun,whole);bar.insertBefore(play,whole);
      bar.append(link,expand);
      overflow.remove();
    }
  };
  const tag = document.createElement('div');
  document.body.append(tag);
  const caption = action('next','',()=>{
    if(view.pilot.active)return view.surface();
    if(!view.tracking)return browse('atlas');
    if(typeof view.tracking?.kind==='string') return enter();
    location.assign(specimenURL(view.tracking?.genome));
  },tag);
  const dive = action('eye',eyes.title,enter,tag);
  dive.id='onboard';
  const auto = action('fish',tr('Swim with the school (Space)','Nuoto automatico (Spazio)'),()=>view.release(),tag);
  auto.id='schooling';
  tag.id = 'animal';
  tag.hidden = true;
  function select(a?: Animal,inside=false,manual=false,plate?:Plate) {
    document.body.classList.toggle('submerged',inside);
    tag.hidden = !a&&!plate;
    if(plate) {
      dive.hidden=true;auto.hidden=true;
      caption.title=atlas.title;
      caption.setAttribute('aria-label',plate.name+' · '+atlas.title);
      caption.innerHTML=svg('leaf')+'<em>'+plate.name+'</em>';
      return;
    }
    if (!a) return;
    const natural=typeof a.kind==='string';
    dive.hidden=inside||!a.genome.plan.pisces;
    auto.hidden=!inside;
    auto.setAttribute('aria-pressed',String(!manual));
    auto.title=manual?tr('Swim with the school (Space)','Nuoto automatico (Spazio)'):tr('Take control (Space)','Guida (Spazio)');
    auto.setAttribute('aria-label',auto.title);
    caption.title = inside ? tr('Follow (Esc)','Segui (Esc)') : natural ? eyes.title : label(a.genome);
    caption.setAttribute('aria-label', name(a)+' · '+caption.title);
    caption.innerHTML = (inside?svg('back'):'')+'<em>' + name(a) + '</em>' + (natural||inside?'':svg('next'));
  }

  const title = tr('Fish', 'Pesci'),
    quality = tr('Quality', 'Qualità');
  panel.innerHTML = `<div><label for="fish-count">${title}</label><output id="total"></output></div>
    <div id="quantity"><input type="range" id="fish-count" min="0" max="300" step="1"></div>
    <div><span>${quality}</span><output id="rate"></output></div>
    <div id="tiers" role="group" aria-label="${quality}"></div>
    <div id="stock"><span>Aquatica</span></div>`;
  const input = panel.querySelector('input')!;
  const total = panel.querySelector<HTMLElement>('#total')!;
  function amount(n: number) {
    count = Math.min(300, Math.max(0, n));
    eyes.disabled=count===0 && !residents.some(r=>r.genome.plan.pisces);
    size.textContent = String(count);
    total.textContent = count + ' / 300';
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
    if (!panel.hidden) rate.textContent = Math.round(pacer().state.fps) + ' fps · ' + Math.round(pacer().state.scale * 100) + '%';
  }, 500);
  const stock = panel.querySelector<HTMLElement>('#stock')!;
  const ids = residents.map((a) => id(a.genome));
  // A shared link must work even if the visitor has a different saved tank.
  q.set('stock', ids.join(','));
  q.set('fish', String(count));
  q.set('light', String(lights));
  history.replaceState(null, '', url);
  action('next', tr('Recombine fish', 'Ricombina pesci'), () => reload('spawn', String(Math.floor(Math.random() * 1e9))), stock);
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
  layoutBar();
  addEventListener('resize',layoutBar);
  let timer = 0;
  function wake() {
    document.body.classList.remove('immersed');
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (panel.hidden && !bar.matches(':hover,:has(:focus-visible)') && !tag.matches(':hover,:focus-visible'))
        document.body.classList.add('immersed');
    }, 4300);
  }
  for (const event of ['pointermove', 'wheel', 'keydown', 'focusin']) window.addEventListener(event, wake, { passive: true });
  window.addEventListener(
    'pointerdown',
    (e) => {
      const asleep = document.body.classList.contains('immersed');
      wake();
      if (view.pilot.active || !(e.target as Element).matches('canvas')) return;
      // A tap on the sleeping toolbar or outside the panel should not
      // simultaneously pick a fish under the finger.
      if (!panel.hidden || (asleep && (e.clientY > innerHeight - 74 || e.clientY < 74))) {
        open(false);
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
    if(e.ctrlKey||e.metaKey||e.altKey||document.querySelector('#aquatic-atlas[open]'))return;
    if(!e.repeat && e.code==='KeyI' && !view.pilot.active){browse('atlas');return}
    if(!e.repeat&&e.code==='KeyF' && !eyes.disabled) {enter();return}
    if(view.pilot.active){
      if(e.key==='Escape')view.surface();
      if(e.code==='Space'&&!e.repeat){e.preventDefault();view.release()}
      if(e.key==='0')whole.click();
      return;
    }
    if (e.key === 'Escape') {
      if (!panel.hidden) open(false);
      else whole.click();
    }
    if (e.target === input) return;
    if (e.key === '+' || e.key === '=') view.magnify(1.4);
    if (e.key === '-') view.magnify(1 / 1.4);
    if (e.key === '0') whole.click();
  });
  wake();
  if (q.has('tour')) toggle(true);
  return { select };
}

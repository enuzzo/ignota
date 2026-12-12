import { fieldView } from './ground-view';
import { slideView } from './slide-view';

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const scrub = byId<HTMLInputElement>('scrub');
const toggle = byId<HTMLButtonElement>('playback');
const flags = { contact: true, wind: true, macro: false, agents: true, trails: true, silhouette: false };
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const query = new URLSearchParams(location.search);
let playing = !reduce.matches && !query.has('pause'),
  speed = 1;
let time = Math.min(20, Math.max(0, Number(query.get('t')) || 0)),
  last = 0,
  dirty = true;

function pressed(id: string, on: boolean) {
  byId(id).setAttribute('aria-pressed', String(on));
}

function play(on: boolean) {
  if (time >= 20 && on) time = 0;
  last = 0;
  playing = on;
  toggle.querySelector('use')!.setAttribute('href', on ? '#pause' : '#play');
  toggle.setAttribute('aria-label', on ? 'Pausa' : 'Riproduci');
}

async function init() {
  const field = await fieldView(byId('land'), byId('guides'));
  const slide = slideView(byId('micro'));
  byId('api').textContent = field.api;
  const resize = () => {
    const ratio = Math.min(2, window.devicePixelRatio);
    field.resize(ratio);
    slide.resize(ratio);
    dirty = true;
  };
  const observer = new ResizeObserver(resize);
  for (const frame of document.querySelectorAll('.frame')) observer.observe(frame);
  resize();
  for (const key of Object.keys(flags) as (keyof typeof flags)[]) {
    byId(key).onclick = () => {
      flags[key] = !flags[key];
      pressed(key, flags[key]);
      dirty = true;
      if (!flags.agents && !flags.trails) {
        const other = key === 'agents' ? 'trails' : 'agents';
        flags[other] = true;
        pressed(other, true);
      }
      if (key === 'wind' && flags.macro) {
        flags.wind = true;
        flags.macro = false;
        pressed('macro', false);
      }
      pressed('wind', flags.wind && !flags.macro);
    };
  }
  toggle.onclick = () => play(!playing);
  byId('restart').onclick = () => {
    time = 0;
    play(true);
  };
  for (const [key, value] of [
    ['real', 1],
    ['slow', 0.25],
  ] as const)
    byId(key).onclick = () => {
      speed = value;
      pressed('real', speed === 1);
      pressed('slow', speed === 0.25);
    };
  scrub.oninput = () => {
    play(false);
    time = scrub.valueAsNumber;
    dirty = true;
  };
  document.addEventListener('visibilitychange', () => {
    last = 0;
  });
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      play(!playing);
    }
  });
  reduce.addEventListener('change', () => {
    if (reduce.matches) play(false);
  });
  const feet = byId('feet'),
    turn = byId('turn'),
    counter = byId('time').firstChild!;
  function draw(now: number) {
    if (playing || dirty) {
      if (playing && last) time = (time + ((now - last) * speed) / 1000) % 20;
      const n = field.draw(time, flags);
      const turning = slide.draw(time, flags);
      const count = n + ' / 6 a terra';
      if (feet.textContent !== count) feet.textContent = count;
      const label = flags.agents ? (turning ? 'Alga · svolta' : 'Alga · nuoto') : '';
      if (turn.textContent !== label) turn.textContent = label;
      counter.nodeValue = time.toFixed(2).padStart(5, '0').replace('.', ',') + ' ';
      scrub.value = String(time);
      scrub.style.setProperty('--played', time * 5 + '%');
      dirty = false;
    }
    last = now;
    requestAnimationFrame(draw);
  }
  play(playing);
  toggle.disabled = false;
  requestAnimationFrame(draw);
}
init().catch((error) => {
  const warning = document.querySelector<HTMLElement>('[role=alert]')!;
  warning.hidden = false;
  warning.textContent = 'Rendering non disponibile. ' + error.message;
  console.error(error);
});

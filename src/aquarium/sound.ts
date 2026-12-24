import type { Layout } from './catalog';

// The sound of a tank in a quiet room, made while it is heard: no recording, no loop.
//
// Water is heard through its bubbles. A bubble of radius r rings at about 3.26 / r Hz (Minnaert, r in
// metres), dies away faster the smaller it is, and climbs in pitch as it nears the surface. An outlet is
// many of them, arriving at random. A shower is the same with thousands of tiny ones, so a tank keeps
// them few and large. The synthesis runs in an audio worklet, away from the thread that draws.

export interface Character {
  /** Bubbles a second at the outlet, and how far the flow wanders. */
  flow: number; sway: number;
  /** Smallest and largest radius in millimetres, and how much the small ones prevail. */
  size: [number, number]; fine: number;
  /** Climb in pitch over its life, and how long a bubble rings compared with a real one. */
  rise: number; ring: number;
  /** What keeps a bubble from being a note: the splash as it is born, and the unrest of its pitch. */
  splash: number; unrest: number;
  /** The thin run of water between the bubbles: countless small touches, never a hiss. */
  trickle: number;
  /** Air drawn in: swallows a minute, with the radii of their bubbles. */
  gulps: number; gulp: [number, number];
  /** Water moving, without bubbles: level and pitch in Hz. */
  murmur: number; depth: number;
  /** The pump. */
  hum: number;
  /** Seconds the room takes to fall silent, and how much of it is heard. */
  room: number; wet: number;
  /** Slow voices that no filter makes. */
  glow: number;
  level: number;
}
export type Water = 'planted' | 'reef' | 'ignota';
export const characters: Record<Water, Character> = {
  planted: {
    flow: 45, sway: 0.2, size: [1.8, 7], fine: 1.5, rise: 0.05, ring: 0.6, splash: 0.65, unrest: 0.3, trickle: 0, gulps: 7, gulp: [2, 5.4],
    murmur: 0.06, depth: 300, hum: 0.003, room: 0.6, wet: 0.5, glow: 0, level: 2.3,
  },
  reef: {
    flow: 95, sway: 0.25, size: [1.7, 8.4], fine: 1.5, rise: 0.05, ring: 0.6, splash: 0.65, unrest: 0.3, trickle: 0, gulps: 14, gulp: [2.2, 7.5],
    murmur: 0.12, depth: 360, hum: 0.004, room: 0.65, wet: 0.5, glow: 0, level: 1.45,
  },
  ignota: {
    flow: 9, sway: 0.9, size: [1.8, 10], fine: 1.2, rise: 0.09, ring: 1.15, splash: 0.5, unrest: 0.3, trickle: 0, gulps: 4, gulp: [3.2, 10],
    murmur: 0.1, depth: 190, hum: 0, room: 2.8, wet: 0.55, glow: 0.011, level: 1.35,
  },
};

/** Sent as text to the audio thread: it may use nothing from outside its own body. */
export function synth(rate: number, c: Character, seed: number) {
  const { PI, abs, cos, exp, floor, max, min, pow, sin, sqrt, tanh } = Math;
  let state = seed | 0;
  const chance = () => {
    let t = (state = (state + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a: number, b: number) => a + (b - a) * chance();
  const wait = (perSecond: number) => (-Math.log(1 - chance()) / perSecond) * rate;

  // A value that wanders around zero with unit spread, and forgets itself in `tau` seconds.
  const STEP = 128, dt = STEP / rate;
  const wander = (tau: number) => {
    let x = (chance() + chance() + chance() - 1.5) * 2;
    const keep = exp(-dt / tau), kick = sqrt(1 - keep * keep) * 2;
    return () => (x = x * keep + (chance() + chance() + chance() - 1.5) * kick);
  };

  interface Bubble { wait: number; env: number; fall: number; soft: number; bite: number; phase: number; turn: number; climb: number; left: number; right: number; spray: number; dry: number; unrest: number }
  const bubbles: Bubble[] = [];
  const spare: Bubble[] = [];
  function bubble(delay: number, mm: number, loud: number, pan: number, rise: number, ring: number) {
    if (bubbles.length >= 96) return;
    const r = mm / 1000, f = 3.26 / r;
    // Lost to sound, heat and viscosity (after van den Doel, 2005).
    const loss = (0.13 / r + 0.0072 * pow(r, -1.5)) / ring;
    const b = spare.pop() ?? ({} as Bubble);
    b.wait = max(0, floor(delay));
    b.env = loud;
    b.fall = exp(-loss / rate);
    b.soft = 0;
    b.bite = 1 - exp(-f / (between(0.5, 1.6) * rate));
    b.phase = 0;
    b.turn = (2 * PI * f) / rate;
    b.climb = (b.turn * rise * loss) / rate;
    const angle = (pan + 1) * PI * 0.25;
    b.left = cos(angle);
    b.right = sin(angle);
    b.spray = loud * c.splash * between(0.3, 1.7);
    b.dry = exp(-1 / (rate * between(0.0012, 0.005)));
    b.unrest = c.unrest * (chance() < 0.5 ? -1 : 1) * between(0.4, 1.6);
    bubbles.push(b);
  }
  const radius = ([a, b]: [number, number], fine: number) => a * pow(b / a, pow(chance(), fine));
  const loudness = (mm: number) => pow(mm / 8, 1.05) * (0.1 + 0.7 * pow(chance(), 2.4));

  // Eight delays that feed each other are the room.
  const lengths = [0.0113, 0.0151, 0.0197, 0.0239, 0.0293, 0.0341, 0.0389, 0.0433].map((s) => floor(s * (0.75 + c.room * 0.22) * rate) | 1);
  const lines = lengths.map((n) => new Float32Array(n));
  const heads = lengths.map(() => 0);
  const dull = lengths.map(() => 0);
  const back = lengths.map((n) => pow(10, (-3 * n) / rate / c.room));
  const damp = 1 - exp((-2 * PI * (c.room > 1 ? 1500 : 2600)) / rate);

  const gust = wander(0.7), tide = wander(19), lap = wander(0.9), drift = wander(7), size = wander(11), motor = wander(5), where = wander(13);
  const tones = [82, 122.7, 185.3, 277, 418.9].map((f, i) => ({ f, phase: 0, pan: between(0.25, 0.75), level: 0, swell: wander(9 + i * 3), bend: wander(14 + i * 2) }));
  let nextBubble = wait(c.flow), nextGulp = wait(c.gulps / 60) * 0.5, nextNear = wait(1.4);
  let within = 0, target = 0, hum = 0, humLevel = 0, murmurLevel = 0, rest = 0;
  const water = { l1: 0, l2: 0, l3: 0, r1: 0, r2: 0, r3: 0 };
  const lid = { l1: 0, l2: 0, r1: 0, r2: 0 };
  let cut = 1, murmurCut = 0;
  const dryL = new Float32Array(STEP), dryR = new Float32Array(STEP), sprayL = new Float32Array(STEP), sprayR = new Float32Array(STEP), rough = new Float32Array(STEP);
  const mist = { l1: 0, l2: 0, r1: 0, r2: 0 };
  const mistTop = 1 - exp((-2 * PI * 2300) / rate), mistFoot = 1 - exp((-2 * PI * 420) / rate), roughCut = 1 - exp((-2 * PI * 170) / rate);
  let shake = 0, runL = 0, runR = 0;
  const runFall = exp(-1 / (0.006 * rate));

  let clock = 0;
  function schedule() {
    clock += dt;
    within += (target - within) * (1 - exp(-dt / 0.28));
    const flow = c.flow * exp(c.sway * (0.6 * gust() + 0.55 * tide()) - c.sway * c.sway * 0.33);
    const scale = exp(0.13 * size()), at = 0.28 + 0.16 * where();
    while (nextBubble < STEP) {
      const mm = radius(c.size, c.fine) * scale;
      const loud = loudness(mm) * 0.17, pan = max(-1, min(1, at + between(-0.42, 0.42)));
      bubble(nextBubble, mm, loud, pan, c.rise * between(0.1, 1.8), c.ring * between(0.35, 1.7));
      // Bubbles that touch pull each other out of tune, and no longer sing one note.
      let t = nextBubble;
      for (let near = floor(chance() * 3.4); near > 0; near--) {
        t += between(0.001, 0.014) * rate;
        bubble(t, mm * between(0.78, 1.3), loud * between(0.3, 0.9), pan, c.rise * between(0.1, 1.8), c.ring * between(0.3, 1.2));
      }
      nextBubble += wait(max(0.3, flow));
    }
    nextBubble -= STEP;
    // A swallow: a few bubbles tumble out together, no two alike.
    while (nextGulp < STEP) {
      const n = floor(between(3, 9)), span = between(0.16, 0.7), side = between(-0.55, 0.65), first = radius(c.gulp, 0.8);
      let t = nextGulp;
      for (let i = 0; i < n; i++) {
        const mm = max(1.2, first * between(0.55, 1.15) * (1 - (0.35 * i) / n));
        bubble(t, mm, loudness(mm) * 0.19, side + between(-0.14, 0.14), c.rise * between(0.6, 2.2), c.ring);
        t += (between(0.3, 1.9) * span * rate) / n;
      }
      nextGulp += wait(c.gulps / 60) * 0.85 + 1.1 * rate;
    }
    nextGulp -= STEP;
    // Under water they pass close to the ear.
    while (nextNear < STEP) {
      if (chance() < within) {
        const mm = between(4.5, 12), side = between(-0.95, 0.95);
        bubble(nextNear, mm, loudness(mm) * 0.13, side, 0.16, c.ring * 1.3);
        if (chance() < 0.5) bubble(nextNear + between(0.03, 0.13) * rate, mm * between(0.6, 0.9), loudness(mm) * 0.09, side, 0.16, c.ring * 1.2);
      }
      nextNear += wait(1.4);
    }
    nextNear -= STEP;
    // The muffling glides from an open 9 kHz to 520 Hz.
    cut = 1 - exp((-2 * PI * 9000 * pow(520 / 9000, within)) / rate);
    murmurCut = 1 - exp((-2 * PI * c.depth * exp(0.28 * drift())) / rate);
  }

  function step(L: Float32Array, R: Float32Array, from: number) {
    schedule();
    const lapNow = lap();
    dryL.fill(0);
    dryR.fill(0);
    sprayL.fill(0);
    sprayR.fill(0);
    for (let i = 0; i < STEP; i++) rough[i] = shake += (chance() - 0.5 - shake) * roughCut;
    for (let k = bubbles.length - 1; k >= 0; k--) {
      const b = bubbles[k];
      if (b.wait >= STEP) {
        b.wait -= STEP;
        continue;
      }
      let { env, soft, phase, turn, climb, spray } = b;
      for (let i = b.wait; i < STEP; i++) {
        soft += (1 - soft) * b.bite;
        const s = sin(phase) * env * soft * (1 + 4 * rough[i] * b.unrest);
        phase += turn * (1 + 1.6 * rough[i] * b.unrest);
        turn += climb;
        climb *= b.fall;
        env *= b.fall;
        dryL[i] += s * b.left;
        dryR[i] += s * b.right;
        if (spray > 1e-6) {
          const n = (chance() - 0.5) * spray;
          spray *= b.dry;
          sprayL[i] += n * b.left;
          sprayR[i] += n * b.right;
        }
      }
      b.wait = 0;
      b.env = env;
      b.spray = spray;
      b.soft = soft;
      b.phase = phase % (2 * PI);
      b.turn = turn;
      b.climb = climb;
      if (env < 2e-6 || turn > 2.6) {
        bubbles[k] = bubbles[bubbles.length - 1];
        bubbles.pop();
        spare.push(b);
      }
    }
    // Heavy-tailed touches, a few hundred a second, more when the flow swells.
    const touch = (260 * exp(0.5 * lapNow)) / rate;
    const still = 1 - exp(-3 / STEP);
    const murmurGoal = c.murmur * exp(0.38 * lapNow - 0.07) * (1 + 0.6 * within) * 3.2;
    const humGoal = c.hum * (1 + 0.25 * motor()) * (1 + within);
    const goals = tones.map((t) => {
      const s = t.swell();
      return (c.glow * max(0, s * abs(s))) / sqrt(t.f / 82);
    });
    const turns = tones.map((t) => (2 * PI * t.f * (1 + 0.012 * t.bend())) / rate);
    const wet = c.wet * (1 - 0.55 * within), full = c.level * (1 + 0.12 * within);
    for (let i = 0; i < STEP; i++) {
      murmurLevel += (murmurGoal - murmurLevel) * still * 0.05;
      humLevel += (humGoal - humLevel) * still * 0.05;
      // Two gentle slopes, less what is slower than the ear follows.
      water.l1 += (chance() - 0.5 - water.l1) * murmurCut;
      water.l2 += (water.l1 - water.l2) * murmurCut;
      water.l3 += (water.l2 - water.l3) * 0.013;
      water.r1 += (chance() - 0.5 - water.r1) * murmurCut;
      water.r2 += (water.r1 - water.r2) * murmurCut;
      water.r3 += (water.r2 - water.r3) * 0.013;
      hum += (2 * PI * 50) / rate;
      if (hum > 2 * PI) hum -= 2 * PI;
      const pump = (0.5 * sin(hum) + sin(2 * hum + 0.7) + 0.3 * sin(4 * hum) + 0.16 * sin(6 * hum + 1.9)) * humLevel;
      runL *= runFall;
      runR *= runFall;
      if (chance() < touch) {
        const hit = 0.04 * c.trickle * min(6, 1 / sqrt(chance() + 0.02)), side = chance();
        runL += hit * (1 - 0.7 * side);
        runR += hit * (0.3 + 0.7 * side);
      }
      sprayL[i] += (chance() - 0.5) * runL;
      sprayR[i] += (chance() - 0.5) * runR;
      mist.l1 += (sprayL[i] - mist.l1) * mistTop;
      mist.l2 += (mist.l1 - mist.l2) * mistFoot;
      mist.r1 += (sprayR[i] - mist.r1) * mistTop;
      mist.r2 += (mist.r1 - mist.r2) * mistFoot;
      let left = dryL[i] + mist.l1 - mist.l2 + (water.l2 - water.l3) * murmurLevel + pump;
      let right = dryR[i] + mist.r1 - mist.r2 + (water.r2 - water.r3) * murmurLevel + pump;
      if (c.glow) for (let k = 0; k < tones.length; k++) {
        const t = tones[k];
        t.level += (goals[k] - t.level) * 0.00004;
        t.phase += turns[k];
        if (t.phase > 2 * PI) t.phase -= 2 * PI;
        const s = sin(t.phase) * t.level;
        left += s * (1 - t.pan);
        right += s * t.pan;
      }
      lid.l1 += (left - lid.l1) * cut;
      lid.l2 += (lid.l1 - lid.l2) * cut;
      lid.r1 += (right - lid.r1) * cut;
      lid.r2 += (lid.r1 - lid.r2) * cut;
      let sum = 0, echoL = 0, echoR = 0;
      for (let k = 0; k < 8; k++) {
        const s = (dull[k] += (lines[k][heads[k]] - dull[k]) * damp);
        sum += s;
        if (k & 1) echoL += s;
        else echoR += s;
      }
      // Householder mix: loud as it came in, spread over all the paths.
      sum *= 0.25;
      for (let k = 0; k < 8; k++) {
        lines[k][heads[k]] = (dull[k] - sum) * back[k] + (k & 2 ? lid.l2 : lid.r2) * (k & 4 ? -0.35 : 0.35) + 1e-20;
        if (++heads[k] === lengths[k]) heads[k] = 0;
      }
      L[from + i] = tanh((lid.l2 + echoL * wet) * full);
      R[from + i] = tanh((lid.r2 + echoR * wet) * full);
    }
  }

  // How loud one of many may be, or nothing when it follows too closely.
  interface Crowd { size: number; asked: number; next: number }
  const flakes: Crowd = { size: 0, asked: 0, next: 0 }, mouths: Crowd = { size: 0, asked: 0, next: 0 };
  function heard(crowd: Crowd, forget: number, gap: number, more: number) {
    crowd.size *= exp((crowd.asked - clock) / forget);
    crowd.asked = clock;
    if (clock < crowd.next) return 0;
    crowd.next = clock + gap + more * between(0.2, 1.4) * min(4, crowd.size);
    return 1 / sqrt(1 + 0.35 * crowd.size++);
  }

  return {
    /** Fills both channels. Their length is a multiple of 128. */
    fill(L: Float32Array, R: Float32Array) {
      for (rest = 0; rest < L.length; rest += STEP) step(L, R, rest);
    },
    inside(on: boolean) {
      target = on ? 1 : 0;
    },
    /** A flake meets the surface. A pinch is many: the first is a drop, the rest a soft patter that thins out. */
    plop(pan: number) {
      const loud = heard(flakes, 1.6, 0.1, 0.07);
      if (!loud) return;
      const mm = between(3.4, 5.4) * (0.5 + 0.5 * loud);
      if (loud > 0.8) bubble(0, mm * 1.7, 0.1, pan, 0.02, 0.7);
      bubble(between(0.012, 0.03) * rate, mm, between(0.13, 0.2) * loud * loud, pan, between(0.08, 0.2), between(0.5, 1.1));
      for (let i = floor(between(1, 5) * loud); i > 0; i--)
        bubble(between(0.05, 0.42) * rate, between(1.5, 2.8), between(0.012, 0.04) * loud, pan + between(-0.2, 0.2), 0.1, 0.8);
    },
    /** Lips close on a crumb. A shoal at the food is thinned to a few, softer as they crowd. */
    nibble(pan: number) {
      const loud = heard(mouths, 0.7, 0.07, 0.06);
      if (!loud) return;
      const mm = between(1.5, 2.7), n = chance() < 0.35 ? 1 : 2;
      for (let i = 0; i < n; i++)
        bubble(i * between(0.014, 0.038) * rate, mm * between(0.85, 1.2), (loud * between(0.03, 0.062)) / (1 + i * 0.5), pan, between(0.05, 0.2), between(0.5, 1.1));
    },
  };
}

/** Loads into the audio thread. Everything it needs is in the text of `synth`. */
function thread(make: typeof synth) {
  const scope = globalThis as unknown as {
    sampleRate: number;
    AudioWorkletProcessor: new () => { port: MessagePort };
    registerProcessor(name: string, type: unknown): void;
  };
  scope.registerProcessor('ignota-water', class extends scope.AudioWorkletProcessor {
    water: ReturnType<typeof synth>;
    constructor({ processorOptions: o }: { processorOptions: { character: Character; seed: number } }) {
      super();
      this.water = make(scope.sampleRate, o.character, o.seed);
      this.port.onmessage = ({ data: [what, value] }) => (this.water[what as 'nibble'])(value as never);
    }
    process(_: unknown, [[left, right]]: Float32Array[][]) {
      this.water.fill(left, right ?? left);
      return true;
    }
  });
}

type Act = 'inside' | 'plop' | 'nibble';
export interface Source { node: AudioNode; tell(what: Act, value: number | boolean): void }

/** One tank's water as a node of an audio graph. */
export async function source(ctx: BaseAudioContext, character: Character, seed: number): Promise<Source> {
  if (ctx.audioWorklet) {
    const url = URL.createObjectURL(new Blob([`(${thread})(${synth})`], { type: 'text/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const node = new AudioWorkletNode(ctx, 'ignota-water', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { character, seed } });
    return { node, tell: (...message) => node.port.postMessage(message) };
  }
  // Worklets need https. A phone on the dev server's plain address gets the same water from this thread.
  const node = ctx.createScriptProcessor(4096, 0, 2), water = synth(ctx.sampleRate, character, seed);
  node.onaudioprocess = ({ outputBuffer: o }) => water.fill(o.getChannelData(0), o.getChannelData(1));
  return { node, tell: (what, value) => (water[what as 'nibble'])(value as never) };
}

const KEY = 'ignota.sound';
const VOLUME = 0.8;
let wanted = true;
let kind: Water | undefined;
let ctx: AudioContext | undefined;
let volume: GainNode | undefined;
let water: Source | undefined;
let submerged = false;
let resting = 0;
const watchers = new Set<(on: boolean) => void>();
/** Only Safari has it: the way to say what the sound is for. */
const session = typeof navigator === 'undefined' ? undefined : (navigator as { audioSession?: { type: string } }).audioSession;

/** True while the tank can be heard, not merely when it is allowed to be. */
export const listening = () => wanted && !!water && ctx?.state === 'running';
/** Calls back now and at every change, for the button that shows it. */
export function watch(tell: (on: boolean) => void) {
  watchers.add(tell);
  tell(listening());
}
const announce = () => watchers.forEach((tell) => tell(listening()));

function fade(to: number, tau: number) {
  if (!ctx || !volume) return;
  const now = ctx.currentTime;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setTargetAtTime(to, now, tau);
}
function play(tau: number) {
  if (!wanted || !kind || document.hidden) return;
  clearTimeout(resting);
  if (!ctx) {
    // An iPad or an iPhone has a silent switch that would keep the tank mute with its button lit. Whoever pressed the button
    // wants to hear it; there it never starts by itself (pour).
    if (session) session.type = 'playback';
    const opened = (ctx = new AudioContext({ latencyHint: 'playback' }));
    const out = (volume = opened.createGain());
    out.gain.value = 0;
    out.connect(opened.destination);
    opened.onstatechange = announce;
    source(opened, characters[kind], (Math.random() * 2 ** 32) | 0).then(
      (made) => {
        water = made;
        made.node.connect(out);
        if (submerged) made.tell('inside', true);
        if (wanted && !document.hidden) fade(VOLUME, 1.1);
        announce();
      },
      () => {}
    );
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (water) fade(VOLUME, tau);
}
function hush(tau: number) {
  if (!ctx) return;
  fade(0, tau);
  clearTimeout(resting);
  // Suspended, it costs nothing.
  resting = window.setTimeout(() => ctx?.suspend().catch(() => {}), tau * 6000);
}

/** The person's choice, kept for every tank and every visit. Call it from a click. */
export function listen(on: boolean) {
  wanted = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* It holds until the page closes. */
  }
  if (on) play(0.35);
  else hush(0.12);
  announce();
}

/**
 * Gives the tank its water. It is heard from the first touch, unless the person turned it off. On an iPad or an iPhone it
 * waits for its button: it would speak over a silent switch.
 * A touch on an element marked `data-sound` is left to that button.
 */
export function pour(layout: Layout, alien: boolean) {
  kind = alien || layout === 'galene' ? 'ignota' : layout === 'reef' ? 'reef' : 'planted';
  try {
    const kept = localStorage.getItem(KEY);
    wanted = kept ? kept !== 'off' : !(session && matchMedia('(pointer: coarse)').matches);
  } catch {
    /* Private window: heard by default. */
  }
  const touched = (e: Event) => {
    if (wanted && ctx?.state !== 'running' && !(e.target as Element | null)?.closest?.('[data-sound]')) play(1.1);
  };
  // iOS may take the sound away for a call and ask for another touch, so these stay.
  for (const type of ['pointerup', 'click', 'keydown']) window.addEventListener(type, touched, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hush(0.08);
    else if (ctx) play(0.7);
  });
}

/** The tank is left for good, on a page that stays. */
export function drain() {
  wanted = false;
  ctx?.close().catch(() => {});
}

/** The camera is in the water: muffled and close. */
export function inside(on: boolean) {
  if (on === submerged) return;
  submerged = on;
  water?.tell('inside', on);
}

const aside = (pan: number) => Math.max(-1, Math.min(1, pan || 0)) * 0.7;
/** Food touches the surface: call it for every flake. `pan` runs from -1, left, to 1. */
export const plop = (pan = 0) => void (listening() && water!.tell('plop', aside(pan)));
/** A bite: call it for every mouthful. */
export const nibble = (pan = 0) => void (listening() && water!.tell('nibble', aside(pan)));

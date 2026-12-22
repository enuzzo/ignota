// Renders the sound of the tanks to files and measures it, since a script cannot listen.
// node tools/sound.mjs [out folder] [seconds] [--soak]    exits 1 when a limit is broken
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { characters, synth } from '../src/aquarium/sound.ts';

const RATE = 48000, out = process.argv[2] ?? 'bench-out/sound', seconds = Number(process.argv[3] ?? 240);
mkdirSync(out, { recursive: true });

export function render(character, length, seed = 7, act) {
  const n = Math.floor((length * RATE) / 128) * 128, L = new Float32Array(n), R = new Float32Array(n), s = synth(RATE, character, seed);
  for (let i = 0; i < n; i += 128) {
    act?.(s, i / RATE, 128 / RATE);
    s.fill(L.subarray(i, i + 128), R.subarray(i, i + 128));
  }
  return [L, R];
}
function wav(file, [L, R]) {
  const b = Buffer.alloc(44 + L.length * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + L.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(L.length * 4, 40);
  for (let i = 0; i < L.length; i++) {
    b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4);
  }
  writeFileSync(file, b);
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size *= 2) for (let k = 0; k < size / 2; k++) {
    const a = (-2 * Math.PI * k) / size, c = Math.cos(a), s = Math.sin(a);
    for (let i = k; i < n; i += size) {
      const j = i + size / 2, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
      re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
    }
  }
}
const dB = (x) => 10 * Math.log10(x + 1e-20);
const SIZE = 2048, HOP = 1024, BANDS = 24;
const edges = Array.from({ length: BANDS + 1 }, (_, i) => 80 * (12000 / 80) ** (i / BANDS));

// What the tanks really send for one pinch (feed.ts): some fifty flakes in two seconds, then a hundred odd bites.
export function meal(start = 1) {
  const at = [];
  for (let i = 0; i < 50; i++) at.push([start + 2 * Math.sqrt(Math.random()) * Math.random(), 'plop']);
  for (let i = 0; i < 120; i++) at.push([start + 1.2 + 24 * Math.random() ** 1.5, 'nibble']);
  at.sort((a, b) => a[0] - b[0]);
  return (s, t) => { while (at.length && at[0][0] <= t) s[at.shift()[1]](Math.random() * 1.2 - 0.6); };
}

export function measure([L, R]) {
  const n = L.length;
  let peak = 0, dc = 0, power = 0, jump = 0;
  for (let i = 0; i < n; i++) {
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    dc += L[i]; power += (L[i] ** 2 + R[i] ** 2) / 2;
    // A click bends the wave more sharply than any bubble can: third difference.
    if (i > 2) jump = Math.max(jump, Math.abs(L[i] - 3 * L[i - 1] + 3 * L[i - 2] - L[i - 3]));
  }
  const spectrum = new Float64Array(SIZE / 2), frames = [];
  for (let at = 0; at + SIZE <= n; at += HOP) {
    const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = (L[at + i] + R[at + i]) * 0.5 * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
    fft(re, im);
    const bands = new Float64Array(BANDS);
    for (let k = 1; k < SIZE / 2; k++) {
      const p = re[k] ** 2 + im[k] ** 2, f = (k * RATE) / SIZE;
      spectrum[k] += p;
      const b = Math.floor((Math.log(f / 80) / Math.log(150)) * BANDS);
      if (b >= 0 && b < BANDS) bands[b] += p;
    }
    frames.push(bands);
  }
  let total = 0, centroid = 0, high = 0, low = 0, logs = 0, count = 0;
  for (let k = 1; k < SIZE / 2; k++) {
    const f = (k * RATE) / SIZE;
    if (f < 100 || f > 12000) { if (f < 100) low += spectrum[k]; continue; }
    total += spectrum[k]; centroid += f * spectrum[k]; logs += Math.log(spectrum[k] + 1e-20); count++;
    if (f > 4000) high += spectrum[k];
  }
  // Steady noise keeps every band at one level. Separate bubbles make bands leap: spread in dB, frame by frame.
  const live = frames[0].map((_, b) => b).filter((b) => edges[b] > 350 && edges[b] < 3000);
  let leap = 0;
  const shape = frames.map((f) => Float64Array.from(f, (x) => dB(x)));
  const mean = new Float64Array(BANDS), dev = new Float64Array(BANDS);
  for (const s of shape) for (let b = 0; b < BANDS; b++) mean[b] += s[b] / shape.length;
  for (const s of shape) for (let b = 0; b < BANDS; b++) dev[b] += (s[b] - mean[b]) ** 2 / shape.length;
  for (const b of live) leap += Math.sqrt(dev[b]) / live.length;
  // Repeats: the banded picture of the sound against itself at every lag from 1.5 s on, over the whole render.
  let N = 1; while (N < frames.length * 2) N *= 2;
  const sum = new Float64Array(N);
  for (const b of live) {
    const re = new Float64Array(N), im = new Float64Array(N);
    shape.forEach((s, i) => (re[i] = (s[b] - mean[b]) / Math.sqrt(dev[b])));
    fft(re, im);
    for (let i = 0; i < N; i++) { re[i] = re[i] ** 2 + im[i] ** 2; im[i] = 0; }
    fft(re, im);
    for (let i = 0; i < N; i++) sum[i] += re[i] / N / live.length;
  }
  let again = 0, lag = 0;
  const first = Math.ceil((1.5 * RATE) / HOP), last = Math.floor(frames.length * 0.75);
  for (let i = first; i < last; i++) {
    // A repeat is a sharp peak. Slow swells of the flow only make broad ones, so the surroundings are taken off.
    const at = (k) => sum[k] / (frames.length - k);
    const r = at(i) - (at(i - 14) + at(i - 9) + at(i + 9) + at(i + 14)) / 4;
    if (r > again) { again = r; lag = (i * HOP) / RATE; }
  }
  return {
    rms: dB(power / n), peak: 20 * Math.log10(peak), dc: Math.abs(dc / n), jump: jump / Math.sqrt(power / n), centroid: centroid / total,
    above4k: dB(high / total), below100: dB(low / (low + total)), flatness: Math.exp(logs / count) / (total / count), leap, again, lag,
  };
}
export function loudness(file) {
  const log = spawnSync('ffmpeg', ['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr ?? '';
  const end = log.slice(log.lastIndexOf('Summary'));
  return { lufs: Number(end.match(/I:\s+(-?[\d.]+)/)?.[1]), range: Number(end.match(/LRA:\s+(-?[\d.]+)/)?.[1]) };
}

if (process.argv[1] === import.meta.filename) {
  const rows = {}, fail = [];
  const check = (name, tests) => Object.entries(tests).forEach(([what, ok]) => ok || fail.push(name + ': ' + what));
  const noise = [0, 1].map(() => Float32Array.from({ length: RATE * 60 }, () => (Math.random() - 0.5) * 0.05));
  rows['white noise'] = measure(noise);
  const twenty = render(characters.planted, 20), n = twenty[0].length;
  rows['20 s loop'] = measure(twenty.map((x) => Float32Array.from({ length: n * 5 }, (_, i) => x[i % n])));
  for (const [name, character] of Object.entries(characters)) for (const inside of [false, true]) {
    const start = performance.now();
    const sound = render(character, inside ? 60 : seconds, 7, (s, t) => t === 0 && s.inside(inside));
    const cost = (performance.now() - start) / (sound[0].length / RATE) / 10;
    const id = name + (inside ? ' inside' : ''), file = out + '/' + id.replace(' ', '-') + '.wav';
    wav(file, sound);
    const m = (rows[id] = { ...measure(sound), ...loudness(file), 'cpu %': cost });
    // Splashes and touches are sharp on purpose, so clicks are looked for without them.
    m.jump = measure(render({ ...character, splash: 0, trickle: 0 }, 30, 7, (s, t) => t === 0 && s.inside(inside))).jump;
    check(id, {
      'peak over -6 dBFS': m.peak < -6, 'offset': m.dc < 1e-3, 'click': m.jump < 0.5, 'loudness outside -36..-24 LUFS': m.lufs > -36 && m.lufs < -24,
      'hiss above 4 kHz': m.above4k < -14, 'flat like noise': m.flatness < 0.2, 'steady like noise': m.leap > 5.5,
      'repeats': m.again < 0.2,
    });
  }
  // An hour of each: one bad number would echo in the room for ever.
  if (process.argv.includes('--soak')) for (const [name, character] of Object.entries(characters)) {
    const s = synth(RATE, character, 99), L = new Float32Array(6144), R = new Float32Array(6144);
    let ok = true;
    for (let i = 0; i < (3600 * RATE) / 6144 && ok; i++) {
      s.inside(i % 2000 > 1000);
      if (i % 16 === 0) s.plop(0);
      s.nibble(0);
      s.fill(L, R);
      ok = Number.isFinite(L[6143] + R[6143]);
    }
    check(name, { 'breaks within an hour': ok });
  }
  // The gestures over a silent tank, and the worst case: a shoal at the food.
  const quiet = { ...characters.planted, flow: 0.001, gulps: 0.001, murmur: 0, hum: 0 };
  const act = (every, what) => { let next = 0.2; return (s, t) => { if (t >= next) { s[what](0); next += every; } }; };
  for (const [id, sound] of [
    ['plop', render(quiet, 20, 3, act(1.6, 'plop'))], ['nibble', render(quiet, 20, 3, act(0.8, 'nibble'))],
    ['feeding', render(characters.planted, 40, 5, meal())], ['feeding alone', render(quiet, 40, 5, meal())],
  ]) {
    const file = out + '/' + id + '.wav';
    wav(file, sound);
    rows[id] = { ...measure(sound), ...loudness(file) };
    check(id, { 'peak over -6 dBFS': rows[id].peak < -6 });
  }
  for (const r of Object.values(rows)) for (const k in r) r[k] = Number(r[k].toPrecision(3));
  for (const [id, r] of Object.entries(rows)) console.log(id.padEnd(15), Object.entries(r).map(([k, v]) => k + ' ' + v).join('  '));
  console.log(fail.length ? 'FAIL\n' + fail.join('\n') : 'pass');
  process.exit(fail.length ? 1 : 0);
}

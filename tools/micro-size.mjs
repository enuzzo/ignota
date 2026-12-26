// How much of the field each form of the microscope fills:
//   node tools/micro-size.mjs [seeds of each family] [minutes] [family,family... | --seeds=1,2,3] [--rows]
// Runs the lives without a screen and reads how far from the middle of the field their bodies reach while they wander,
// stretch and pull back. `body` is the skins, `all` adds threads, hairs and grains; both as shares of what the field shows.
import { createServer } from 'vite';
const count = Number(process.argv[2] ?? 24), minutes = Number(process.argv[3] ?? 1.5), listed = process.argv.find((a) => a.startsWith('--seeds='))?.slice(8).split(',').map(Number), only = process.argv[4]?.startsWith('--') ? undefined : process.argv[4]?.split(',');
globalThis.innerWidth = 1280; globalThis.innerHeight = 800; globalThis.self ??= globalThis;
const noScreen = { name: 'no-screen', enforce: 'pre', load: id => (id.endsWith('/render/stage.ts') ? 'export const renderer = {}, forceWebGL = false, stage = {};' : null) };
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', plugins: [noScreen], logLevel: 'error' });
const pick = (list, share) => { const s = [...list].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(share * s.length))]; };
try {
  const { fromSeed } = await vite.ssrLoadModule('/src/genome/genome.ts'), { microForm } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const { families } = await vite.ssrLoadModule('/src/micro/families.ts'), { Drop, keyOf } = await vite.ssrLoadModule('/src/micro/life.ts');
  const kin = new Map(Object.keys(families).filter((f) => !only || only.includes(f)).map((f) => [f, []]));
  if (listed) for (const seed of listed) kin.get(microForm(fromSeed(seed)))?.push(seed);
  else for (const first of [2100000000, 2120000000, 2130000000]) for (let i = 5; i < 4000; i++) { const seed = first + i * 977, list = kin.get(microForm(fromSeed(seed))); if (list && list.length < count) list.push(seed); }
  const forms = new Map();
  for (const [family, seeds] of kin) for (const seed of seeds) {
    const g = fromSeed(seed), life = families[family].build(g), drop = new Drop(keyOf(g), life.company), body = [], all = [];
    let b = 0, a = 0;
    const far = (x, y, r = 0) => { const d = Math.max(Math.abs(x), Math.abs(y)) + r; if (d > a) a = d; return d; };
    const bench = { view: { x: 0, y: 0, w: 2.6, h: 1.7 },
      grains: { put: (x, y, _z, r, path) => { if (Math.abs(path) > .02) far(x, y, r); } }, nuclei: { put: (x, y, _z, r) => { b = Math.max(b, far(x, y, r)); } },
      cilia: { put: (x, y, _z, angle, l) => { far(x + Math.cos(angle) * l * .7, y + Math.sin(angle) * l * .7); } },
      threads: { start() {}, to(x, y, _z, w) { if (w > .002) far(x, y, w); }, stop() {} },
      skins: { add(shape) { const o = { x: 0, y: 0, z: 0 }; for (let i = 0; i < 48; i++) { const t = Math.PI * i / 24; shape(Math.cos(t), Math.sin(t), o); b = Math.max(b, far(o.x, o.y)); } } } };
    for (const k of ['grains', 'nuclei', 'cilia', 'threads']) bench[k].ink = { value: { set() {} } };
    for (let i = 0; i < minutes * 1200; i++) {
      life.step(.05, bench, drop); drop.step(.05, life.current && ((x, y, out) => life.current(x, y, out)));
      if (i < 60 || i % 10) continue;
      b = a = 0; life.draw(bench); body.push(b); all.push(a);
    }
    const key = `${family.padEnd(9)} ${life.motus[0]}`, half = Math.max(1.6, (life.reach ?? 1.257) * 2.1) / 2;
    if (!forms.has(key)) forms.set(key, []);
    forms.get(key).push({ seed, asks: life.reach, half, body: [.5, .95, 1].map((s) => pick(body, s)), all: [.5, .95, 1].map((s) => pick(all, s)) });
  }
  const two = (x) => x.toFixed(2);
  for (const [key, list] of [...forms].sort()) {
    const row = (q, i) => `${two(pick(list.map((l) => l[q][i]), 0))}-${two(pick(list.map((l) => l[q][i]), .5))}-${two(pick(list.map((l) => l[q][i]), 1))}`;
    console.log(`${key.padEnd(52)} n ${String(list.length).padStart(2)}  half ${two(pick(list.map((l) => l.half), .5))}  body mid ${row('body', 0)}  p95 ${row('body', 1)}  all p95 ${row('all', 1)}`);
  }
  if (process.argv.includes('--rows')) for (const [key, list] of forms) for (const l of list) console.log(key, l.seed, l.half.toFixed(2), l.body.map(two).join(' '), l.all.map(two).join(' '));
} finally { await vite.close(); }

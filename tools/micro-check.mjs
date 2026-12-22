// Lives of the microscope without a screen: node tools/micro-check.mjs [minutes]
// Runs eight siblings of every family for some minutes of their time. It fails on a value that is not a
// number, on a body that leaves the field, and on a layer that needs more room than the optics give it.
import { createServer } from 'vite';
const minutes = Number(process.argv[2] ?? 3);
globalThis.innerWidth = 1280; globalThis.innerHeight = 800; globalThis.self ??= globalThis;
// The stage opens a renderer as soon as it loads, so an empty one takes its place.
const noScreen = { name: 'no-screen', enforce: 'pre', load: id => (id.endsWith('/render/stage.ts') ? 'export const renderer = {}, forceWebGL = false, stage = {};' : null) };
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', plugins: [noScreen] });
let failed = 0;
try {
  const { fromSeed } = await vite.ssrLoadModule('/src/genome/genome.ts'), { microForm } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const { families } = await vite.ssrLoadModule('/src/micro/families.ts'), { Drop, ROOM, keyOf } = await vite.ssrLoadModule('/src/micro/life.ts');
  const siblings = new Map(Object.keys(families).map(f => [f, []]));
  for (const first of [1000000000, 2100000000, 2120000000, 2130000000]) for (let i = 5; i < 400; i++) { const seed = first + i * 977, list = siblings.get(microForm(fromSeed(seed))); if (list && list.length < 8) list.push(seed); }
  for (const [family, seeds] of siblings) {
    const peak = { grains: 0, nuclei: 0, skins: 0, cilia: 0, threads: 0 }, faults = new Set(), room = { ...ROOM, ...families[family].room }; let cost = 0, frames = 0;
    for (const seed of seeds) {
      const g = fromSeed(seed), life = families[family].build(g), drop = new Drop(keyOf(g), life.company), n = { ...peak }, at = { x: 0, y: 0 }; let start = 0;
      const sound = (where, ...v) => { for (const x of v.flat()) if (x !== undefined && !Number.isFinite(x)) faults.add(`${seed} ${where} not a number`); };
      const put = layer => ({ put: (...v) => { n[layer]++; sound(layer, ...v); }, ink: { value: { set: (...v) => sound('ink', ...v) } } });
      const bench = { view: { x: 0, y: 0, w: 2.6, h: 1.7 }, grains: put('grains'), nuclei: put('nuclei'), cilia: put('cilia'),
        threads: { start(...v) { start = n.threads; sound('threads', ...v); }, to(...v) { n.threads++; sound('threads', ...v); }, stop() { if (n.threads > start) n.threads += 3; } },
        skins: { add(shape, look, rings = 18, sectors = 120) { n.skins += rings * sectors + 1; const o = { x: 0, y: 0, z: 0 }; for (let i = 0; i < 24; i++) { const a = Math.PI * i / 12; sound('skin', shape(Math.cos(a), Math.sin(a), o), o.x, o.y); } sound('skin', look.ink ?? 0, look.rimInk ?? 0, look.path, look.rim); } } };
      for (let i = 0; i < minutes * 60 * 20; i++) {
        life.step(.05, bench, drop); drop.step(.05, life.current && ((x, y, out) => life.current(x, y, out)));
        if (i % 25) continue;
        for (const k in n) n[k] = 0; const t0 = performance.now(); drop.draw(bench); life.draw(bench); cost += performance.now() - t0; frames++;
        for (const k in n) { peak[k] = Math.max(peak[k], n[k]); if (n[k] > room[k]) faults.add(`${seed} ${k} over ${room[k]}`); }
        life.centre(at); sound('centre', at.x, at.y); if (Math.hypot(at.x, at.y) > 1.6) faults.add(`${seed} strays to ${Math.hypot(at.x, at.y).toFixed(1)}`);
      }
    }
    if (faults.size || seeds.length < 8) failed++;
    console.log(family.padEnd(8), `${seeds.length} seeds`, Object.entries(peak).map(([k, v]) => `${k} ${v}`).join(' '), `draw ${(cost / frames).toFixed(2)} ms`, faults.size ? `\n  ${[...faults].slice(0, 8).join('\n  ')}` : '');
  }
} finally { await vite.close(); }
process.exitCode = failed ? 1 : 0;

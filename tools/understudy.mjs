/**
 * The next creature is built while another is on the screen (src/render/understudy.ts), and both are described by the
 * same uniforms. Without a browser, one of every family after one of another: is each uniform of the first back in its
 * place after every slice, and does the second wear in the end what it would if it had been built alone?
 *
 *   node tools/understudy.mjs [--rounds=2]
 *
 * Exit code 1 when a uniform is missing from the wardrobe (src/creature/wardrobe.ts): it says who made it.
 */
import { createServer } from 'vite';

const rounds = Number(process.argv.find((a) => a.startsWith('--rounds='))?.slice(9) ?? 2);
globalThis.location ??= { search: '' };
// The photographed skins never arrive here, and what is painted stays blank: both are the same for everybody.
globalThis.fetch = () => new Promise(() => {});
const blank = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'data' ? new Uint8ClampedArray(4 * 512 * 512) : blank), set: () => true, apply: () => blank });
const sheet = () => ({ width: 1, height: 1, style: {}, getContext: () => blank, addEventListener() {}, removeEventListener() {} });
globalThis.document ??= { createElement: sheet, createElementNS: sheet, documentElement: { lang: '', classList: { contains: () => false, add() {}, remove() {} } } };
globalThis.Image ??= class { addEventListener() {} };
let dice = 20261224;
Math.random = () => { dice = (dice + 0x6d2b79f5) | 0; let t = Math.imul(dice ^ (dice >>> 15), 1 | dice); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Every uniform there is, by the line that made it.
const { UniformNode } = await import('three/webgpu');
const all = new Map(), held = Symbol('value');
Object.defineProperty(UniformNode.prototype, 'value', {
  configurable: true,
  get() { return this[held]; },
  set(v) {
    if (!all.has(this)) all.set(this, new Error().stack.split('\n').find((l) => l.includes('/src/') && !l.includes('/three/'))?.replace(/.*\/src\//, 'src/').replace(/:\d+\)?$/, '') ?? 'three');
    this[held] = v;
  },
});
const flat = (v) => (v?.toArray ? v.toArray().join() : Array.isArray(v) || ArrayBuffer.isView(v) ? Array.from(v, flat).join() : v?.isTexture ? v.uuid : String(v));
const look = () => new Map([...all.keys()].map((u) => [u, flat(u[held])]));

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, ssr: { external: ['three'] }, appType: 'custom', logLevel: 'error' });
let bad = 0;
try {
  const load = (name) => vite.ssrLoadModule(`/src/${name}.ts`);
  const [{ raiseCreature, buildCreature }, { dress, undress }, { draw }, { plotOf, layBed }, { items }, { charted, settle, quarry }] =
    await Promise.all(['creature/creature', 'creature/wardrobe', 'genome/collection', 'render/plot', 'ui/worlds', 'render/anchorage'].map(load));
  await charted;
  const { whole } = await load('slices');
  const land = (g) => g.habitat.kind === 'terrestrial';
  const compare = (was, is, what, who) => {
    const wrong = new Set([...was].filter(([u, v]) => is.get(u) !== v).map(([u]) => all.get(u)));
    if (wrong.size) { bad++; console.log(`${what} ${who}: ${[...wrong].join(', ')}`); }
  };
  const families = items.filter((i) => !i.tank).map((i) => i.id);
  let n = 0, rocks = 0, slices = 0, longest = 0, whose = '';
  for (let round = 0; round < rounds; round++) {
    const cast = families.map((id) => draw('all', id)).filter((g) => g.habitat.kind !== 'micro').sort(() => Math.random() - 0.5);
    for (let i = 0; i + 1 < cast.length; i++) {
      const [first, second] = [cast[i], cast[i + 1]], who = `${second.seeds} behind ${first.seeds}`;
      const present = buildCreature(first);
      if (land(first)) whole(layBed(plotOf(present, first)));
      const its = whole(settle(first, present, land(first)));
      if (its) whole(await quarry(its, present, 'low'));
      const before = look();
      let worn = undress(), own;
      const inside = (work) => { own = undress(own); dress(worn); try { return work(); } finally { worn = undress(worn); dress(own); } };
      const carve = (work) => { for (;;) { const from = performance.now(), slice = inside(() => work.next()); const ms = performance.now() - from; if (ms > longest) { longest = ms; whose = String(second.seeds); } slices++; if (slice.done) return slice.value; } };
      const creature = carve(raiseCreature(second));
      inside(() => creature.setDensity(0.7));
      if (land(second)) carve(layBed(inside(() => plotOf(creature, second))));
      // The rock of one that lives anchored. No worker here: its form is drawn in slices too.
      const hold = carve(settle(second, creature, land(second)));
      if (hold) { const work = await quarry(hold, creature, 'low'); carve(work); rocks++; }
      compare(before, look(), 'NOT GIVEN BACK', who);
      dress(worn);
      const ready = look();
      dress(own);
      const alone = buildCreature(second);
      alone.setDensity(0.7);
      if (land(second)) whole(layBed(plotOf(alone, second)));
      whole(settle(second, alone, land(second)));
      compare(look(), ready, 'WEARS SOMETHING ELSE', who);
      n++;
    }
  }
  console.log(`${n} changes, ${rocks} with a rock, ${all.size} uniforms, ${slices} slices, the longest ${Math.round(longest)} ms (${whose}): ${bad} wrong`);
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);

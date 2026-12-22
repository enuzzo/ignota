// node tools/sheet-rates.mjs <checkout>
// Mean beats per second of the sheets, before a touch, per family (min to max over seeds).
import { createServer } from 'vite';
const root = process.argv[2] ?? process.cwd();
const vite = await createServer({ root, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const families = {
  veiled: [1018040, 1026897, 1035278, 1035856], velifer: [1000649, 1003046, 1003165, 1014504],
  angel: [1009591, 1012753, 1021882, 1037471], curler: [1000530, 1000802, 1001720, 1002060],
  bell: [1000054, 1000224, 1000411, 1000717],
};
try {
  globalThis.location = new URL('http://localhost/');
  const load = (name) => vite.ssrLoadModule('/src/' + name + '.ts');
  const { fromSeed } = await load('genome/genome'), { Behaviour } = await load('motion/behaviour');
  const { buildCreature } = await load('creature/creature'), { sway, setMotion } = await load('motion/sway');
  for (const [family, seeds] of Object.entries(families)) {
    const sheet = [], pulse = [];
    for (const seed of seeds) {
      const genome = fromSeed(seed), body = buildCreature(genome); setMotion();
      const m = new Behaviour(genome, body.waves, body, () => 0.42); let turns = 0, a = 0;
      for (let f = 1; f <= 1800; f++) {
        m.update(1 / 30, f / 30);
        if (f === 150) a = sway.pulse.value.x;
        if (f > 150) turns += sway.stroke.value.w * sway.finRatio.value / 30 / (2 * Math.PI);
      }
      sheet.push(turns / 55); pulse.push((sway.pulse.value.x - a) / 55);
    }
    const f = (l) => l.map((x) => x.toFixed(2)).join(' ');
    console.log(family, 'sheet Hz', f(sheet), '| pulse clock', f(pulse));
  }
} finally { await vite.close(); }

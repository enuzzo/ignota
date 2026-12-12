// Check the shared skin in rest space, including inputs to GPU deformation.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;
try {
  const load = f => vite.ssrLoadModule('/src/' + f + '.ts');
  const { fromSeed } = await load('genome/genome');
  const { buildPlan } = await load('creature/plans');
  const { creatureKey } = await load('creature/coat');
  const { newSample } = await load('creature/parts');
  for (const offset of [0, 22, 79, 1685, 41762, 9999999]) {
    const g = fromSeed(2000000000 + offset);
    const plan = buildPlan(g, creatureKey(g));
    assert.equal(plan.family, 'umbra');
    const { body } = plan;
    assert.equal(body.parts.length, 7);
    const at = (part, t, j) => body.sample(part, t, 2 * Math.PI * j / body.parts[part].sides, newSample());
    function same(a, b) {
      for (const field of ['px','py','pz','cx','cy','cz','g','f']) {
        assert.ok(Math.abs(a[field] - b[field]) < 1e-6, field + ' mismatch at seed ' + offset);
      }
    }
    for (let k = 0; k < 6; k++) {
      for (let j = 0; j <= 16; j++) {
        const a = at(k + 1, 0, j), b = at(0, 1, k * 16 + j);
        same(a, b);
        assert.ok(Math.abs(a.r - b.r) < 1e-6);
        assert.ok(a.nx * b.nx + a.ny * b.ny + a.nz * b.nz > .99999);
      }
      for (let j = 0; j <= 8; j++) same(at(k + 1, 0, 16 + j), at((k + 1) % 6 + 1, 0, 32 - j));
    }
  }
  console.log('Six Umbra specimens passed rim and radial seam checks.');
} finally { await vite.close(); }

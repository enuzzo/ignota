// Run with node tools/marine.mjs. Exercise the real coat, including geometry
// changes at macro scale, without requiring any particular GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  globalThis.location = new URL('http://localhost/');
  const load = name => server.ssrLoadModule('/src/' + name + '.ts');
  const { fromSeed } = await load('genome/genome');
  const { buildCreature } = await load('creature/creature');
  const { sway } = await load('motion/sway');
  const seeds = [151, 29, 7, 9, 1, 20, 2, 6, 72, 9008406, 2707778, 4250354, 2974287, 6866869, 2000001685, 7978538, 9269111, 7922304, 8232781];
  let thinned = 0, protectedCount = 0;
  for (const seed of seeds) {
    const creature = buildCreature(fromSeed(seed));
    try {
      while (creature.bakedMs === undefined) creature.work(100);
      const meshes = creature.space.children.filter(mesh => mesh.userData.elements);
      // Check the ring ID range independently of the renderer's priority flag.
      const organs = meshes.flatMap(mesh => mesh.userData.elements).filter(e => e.site.id >= 0x100000 || e.look[0] === 4);
      if (seed === 151) {
        assert.equal(organs.filter(e => e.kind === 'lappet').length, 2);
        assert.equal(organs.filter(e => e.kind === 'finger').length, 2);
      }
      if (seed === 7) assert.equal(organs.filter(e => e.kind === 'tentacle').length, 12);
      protectedCount += organs.length;
      const body = creature.space.children[0].geometry;
      // Sweep both sides of the hysteresis band in both directions.
      for (const mesh of meshes) {
        const { elements, radius, geometries } = mesh.userData;
        const kind = elements[0].kind;
        const limit = kind === 'grain' ? 12 : kind === 'bead' && !elements.some(e => e.look[0] === 4) ? 16 : 0;
        for (const [px, full] of [[1, false], [limit - 1, false], [limit + 1, true], [limit - 1, true], [1, false]]) {
          sway.pixel.value = radius / Math.max(1, px);
          creature.work(4);
          assert.equal(mesh.geometry, limit && !full ? geometries.light : geometries.full);
          assert.equal(mesh.geometry.instanceCount, elements.length);
        }
      }
      for (const share of [1, .7, .42, .7, 1]) {
        creature.setDensity(share);
        for (const pixel of [.05, .00001, .05]) {
          sway.pixel.value = pixel;
          creature.work(4);
          assert.equal(creature.space.children[0].geometry, body);
          const drawn = new Set();
          for (const mesh of meshes) {
            const elements = mesh.userData.elements;
            if (pixel < .0001) assert.equal(mesh.geometry, mesh.userData.geometries.full);
            assert.ok(mesh.geometry.instanceCount >= 1 && mesh.geometry.instanceCount <= elements.length);
            if (share === 1) assert.equal(mesh.geometry.instanceCount, elements.length);
            thinned += elements.length - mesh.geometry.instanceCount;
            const root = mesh.geometry.attributes.iRoot;
            for (let i = 0; i < mesh.geometry.instanceCount; i++) {
              for (let j = 0; j < 3; j++) assert.equal(root.getComponent(i, j), Math.fround(elements[i].root[j]));
              drawn.add(elements[i]);
            }
          }
          for (const organ of organs) assert.ok(drawn.has(organ), 'Missing ' + organ.kind + ' on #' + seed + ' at density ' + share);
        }
      }
    } finally { creature.dispose(); }
  }
  assert.ok(thinned > 0, 'density still needs to reduce the scattered coat');
  console.log(seeds.length, 'marine specimens,', protectedCount, 'structural organs retained at all tiers and pixel scales.');
} finally { await server.close(); }

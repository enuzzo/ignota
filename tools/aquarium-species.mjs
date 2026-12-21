// Exercise all field-guide profiles independently of GPU availability.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

globalThis.location = new URL('http://localhost/?aquarium');
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { freshwater, marine, defaultCount, communityStock, strain } =
    await server.ssrLoadModule('/src/aquarium/species.ts');
  const { stream } = await server.ssrLoadModule('/src/aquarium/nature/stream.ts');
  const { silhouette, proportions } = await server.ssrLoadModule('/src/aquarium/anatomy.ts');
  const all = [...freshwater, ...marine];
  assert.equal(new Set(all.map(f => f.id)).size, 30);
  for (const [layout, count] of Object.entries(defaultCount)) {
    assert(count >= 60 && count <= 100);
    const stock = communityStock(layout);
    assert.equal(new Set(stock).size, layout === 'reef' ? 6 : 3);
    assert(stock.every(f => (layout === 'reef' ? marine : freshwater).includes(f)));
  }
  const depths = {};
  for (const f of all) {
    const query = new URLSearchParams({ scape: marine.includes(f) ? 'reef' : 'ryuboku', species: f.id });
    assert.equal(strain(query), f);
    query.set('alien', '');
    assert.equal(strain(query), undefined);
    const { fish, update } = stream(4821, 'rummy', () => -2.2, () => -2.5, f);
    const { genome, clock } = fish[0];
    assert.equal(proportions(genome, 'rummy', f).form, f.form);
    for (const level of ['macro', 'near', 'mid', 'far']) {
      const mesh = silhouette(genome, level, 'rummy', f);
      const { position, organ, socket } = mesh.attributes;
      assert(mesh.index.array.every(i => i < position.count), f.id);
      for (const attr of Object.values(mesh.attributes)) assert(attr.array.every(Number.isFinite), f.id);
      const eyes = new Set();
      let hinges = 0;
      for (let i = 0; i < position.count; i++) {
        if (organ.getZ(i) === 1) eyes.add(Math.sign(position.getZ(i)));
        if (organ.getZ(i) !== 5 || organ.getY(i) !== 0) continue;
        for (const get of ['getX', 'getY', 'getZ']) assert.equal(position[get](i), socket[get](i), f.id);
        hinges++;
      }
      assert(eyes.has(-1) && eyes.has(1), f.id + ' eyes ' + level);
      if (level === 'macro') assert(hinges > 0, f.id);
      mesh.dispose();
    }
    for (let i = 0; i < 180; i++) {
      const before = clock.phase;
      update(1/60, 8, 'high', 6);
      const d = clock.phase - before;
      assert(Math.atan2(Math.sin(d), Math.cos(d)) > 0, f.id);
    }
    assert(fish.slice(0,8).every(a => a.specimen === f && a.group.visible));
    depths[f.id] = fish.slice(0,8).reduce((y, a) => y + a.group.position.y / 8, 0);
  }
  assert(depths.hatchet > depths.cory + 1);
  console.log('Passed', all.length, 'profiles at four mesh densities and three seconds of swimming each.');
} finally {
  await server.close();
}

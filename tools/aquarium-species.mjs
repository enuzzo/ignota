// Exercise all field-guide profiles independently of GPU availability.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';

globalThis.location = new URL('http://localhost/?aquarium');
const server = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { freshwater, marine, communities, fit, groupOf, linesOf, strain } =
    await server.ssrLoadModule('/src/aquarium/species.ts');
  const { headcount } = await server.ssrLoadModule('/src/aquarium/population.ts');
  const { stream } = await server.ssrLoadModule('/src/aquarium/nature/stream.ts');
  const { silhouette, proportions } = await server.ssrLoadModule('/src/aquarium/anatomy.ts');
  const all = [...freshwater, ...marine];
  assert.equal(new Set(all.map(f => f.id)).size, all.length);
  const tetras = ['cardinal', 'rummy', 'ember'];
  for (const [layout, people] of Object.entries(communities)) {
    const ids = Object.keys(people), total = headcount(people);
    const here = layout === 'reef' ? marine : freshwater;
    assert(ids.length >= 8 && total >= 80 && total <= 160, layout);
    assert(ids.every(id => here.some(f => f.id === id) || (layout !== 'reef' && tetras.includes(id))), layout);
    // Somebody at every level of the water.
    const zones = new Set(ids.map(id => here.find(f => f.id === id)?.zone ?? 'open'));
    for (const zone of ['open', 'hover', 'bottom']) if (layout !== 'iwagumi' || zone !== 'hover') assert(zones.has(zone), layout + ' ' + zone);
    for (const [id, n] of Object.entries(people)) assert(n <= groupOf(id).most, id);
    for (const n of [0, 1, ids.length, 60, 300]) assert.equal(headcount(fit(people, n)), n);
    assert.equal(Object.keys(fit(people, 40)).length, ids.length);
    assert.deepEqual(fit(people, total), people);
  }
  for (const id of [...tetras, ...all.map(f => f.id)]) {
    const { portion, most } = groupOf(id);
    assert(portion >= 1 && portion <= most && most <= 300, id);
    assert(existsSync(new URL(`../public/aquarium/portraits/${id}.webp`, import.meta.url)), id + ' portrait');
  }
  const depths = {};
  const lines = all.flatMap(linesOf);
  assert(linesOf(all.find(f => f.id === 'guppy')).length >= 6);
  for (const f of lines) {
    const query = new URLSearchParams({ scape: marine.includes(f) ? 'reef' : 'ryuboku', species: f.id });
    assert.equal(strain(query)?.id, f.id);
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
    assert(fish.slice(0,8).every((a, i) => a.specimen === (f.plate ? f : linesOf(f)[i % linesOf(f).length]) && a.group.visible));
    if (!f.plate) depths[f.id] = fish.slice(0,8).reduce((y, a) => y + a.group.position.y / 8, 0);
  }
  // A mixed shoal holds the same number of every line, and stays one shoal.
  const guppy = linesOf(all.find(f => f.id === 'guppy'));
  const tank = stream(4821, 'rummy', () => -2.2, () => -2.5, undefined, [], { guppy: guppy.length * 3 });
  tank.update(1/60, 300, 'high', 6);
  const seen = tank.fish.filter(a => a.specimen?.id === 'guppy');
  assert.equal(seen.length, guppy.length * 3);
  for (const line of guppy) assert.equal(seen.filter(a => a.specimen === line).length, 3, line.plate);
  assert.deepEqual(tank.census(), { guppy: guppy.length * 3 });
  assert(depths.hatchet > depths.cory + 1);
  console.log('Passed', all.length, 'profiles and', lines.length - all.length, 'bred lines at four mesh densities and three seconds of swimming each.');
} finally {
  await server.close();
}

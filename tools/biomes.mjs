// Regress the legacy URL namespace and selection without a browser or GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { BIOMES, fromSeed, fromHash, toHash, newSeed, cross, MICRO_FIRST, MICRO_LAST } =
    await vite.ssrLoadModule('/src/genome/genome.ts');
  const { specimenName } = await vite.ssrLoadModule('/src/genome/names.ts');
  for (const seed of [0, 1, 100405, 999999, 1000000, 1000071, 9999999, 10000000, 999999999, MICRO_FIRST, MICRO_LAST]) {
    const g = fromSeed(seed);
    assert.equal(g.habitat.kind, seed >= MICRO_FIRST ? 'micro' : seed > 999999 && g.habitat.land < 0.4 ? 'terrestrial' : 'aquatic');
    assert.deepEqual(fromHash(toHash(g)), g);
    assert.deepEqual(fromHash(toHash(cross(seed, MICRO_FIRST))), cross(seed, MICRO_FIRST));
  }
  for (const seed of [2000000000, 2000001685, 2009999999]) {
    const g = fromHash('#' + seed);
    assert.equal(g.plan.umbra, true);
    assert.equal(g.habitat.kind, 'aquatic');
    assert.deepEqual(fromHash(toHash(cross(seed, 9))), cross(seed, 9));
  }
  assert.ok(!fromHash('#1685').plan.umbra);
  for (const text of ['#2010000000', '#1x2010000000', '#-1', '#', '#xyz', '#1x23x4']) assert.equal(fromHash(text), null);
  for (const filter of BIOMES) {
    const seen = new Set();
    for (let i = 0; i < 1000; i++) seen.add(fromSeed(newSeed(filter)).habitat.kind);
    const allowed = filter === 'all' ? ['aquatic','terrestrial','micro'] : filter === 'both' ? ['aquatic','terrestrial'] : [filter];
    assert.deepEqual(seen, new Set(allowed));
  }
  for (const [seed, plan, family] of [[100405,'drifter','veiled'], [1000010,'flora','maw'], [MICRO_FIRST,'valve','']]) {
    const g = fromSeed(seed);
    const name = specimenName(g, plan, family);
    assert.match(name, /^Ignota [a-z]+$/);
    assert.equal(name, specimenName(fromHash(toHash(g)), plan, family));
  }
  console.log('Links, crosses, five draw filters and deterministic epithets passed.');
} finally { await vite.close(); }

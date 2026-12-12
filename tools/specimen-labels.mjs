// Run node tools/specimen-labels.mjs from the project root. No browser or GPU.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
try {
  const { fromSeed, cross, planOf } = await vite.ssrLoadModule('/src/genome/genome.ts');
  const { category, collections } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const { specimenName, specimenLabel } = await vite.ssrLoadModule('/src/genome/names.ts');
  const { buildPlan } = await vite.ssrLoadModule('/src/creature/plans.ts');
  const { creatureKey } = await vite.ssrLoadModule('/src/creature/coat.ts');
  const digest = createHash('sha256'), seen = new Set(), names = new Set();
  function check(g) {
    const id = category(g), link = g.seeds.join('x');
    // Use the real builder's family, which can be finer than the draw filter.
    const { kind, family } = g.habitat.kind === 'micro' ? { kind: id }
      : planOf(g) === 'flora' ? { kind: 'flora', family: id } : buildPlan(g, creatureKey(g));
    const label = specimenLabel(g, kind, family);
    assert.equal(label.name, specimenName(g, kind, family), link);
    assert.equal(label.family, collections[g.habitat.kind][id], link);
    for (const note of [label.meaning, label.meaningIt]) {
      assert.match(note, /[a-z]{3}/i, link);
      assert.notEqual(note, label.name, link);
      assert.doesNotMatch(note, /undefined|null|NaN/, link);
    }
    assert.notEqual(label.meaningIt, label.meaning, link);
    digest.update(link + ' ' + label.name + '\n');
    seen.add(id);
    names.add(label.name);
  }
  const bases = [0, 1000000, 1000000000, 2000000000, 2020000000, 2100000000, 2120000000];
  for (const a of bases) {
    for (let i = 0; i < (a < 2000000 ? 512 : 64); i++) check(fromSeed(a + i));
    for (const b of bases) for (let i = 0; i < 8; i++) check(cross(a + i, b + 2 * i + 1));
  }
  // Frozen with the previous specimenName at c3d6c0d, including 392 crosses.
  assert.equal(digest.digest('hex'), '87fffab2ada9c13fb6e940afa7190718e8d1892abdec3fb895a9e795c9a1038c');
  const families = new Set(Object.values(collections).flatMap(Object.keys));
  families.delete('cephalopods'); // A group filter for Umbra and Velata.
  assert.deepEqual(seen, families);
  // The ?umbra preview overrides the ordinary draw category of #1685.
  const preview = fromSeed(1685);
  assert.equal(category(preview), 'veiled');
  assert.equal(specimenLabel(preview, 'drifter', 'umbra').family, 'Umbra');

  // Spindles count the ends bearing tufts, regardless of filaments per tuft.
  const g = fromSeed(2120000017);
  const at = fringe => specimenLabel({ ...g, plan: { ...g.plan, fringe } }, 'spindle');
  const one = at(.5), two = at(.5 + Number.EPSILON);
  assert.equal(one.name, 'Ignota unicaudata');
  assert.equal(two.name, 'Ignota bicaudata');
  assert.equal(one.family, 'Fusiformia');
  assert.notEqual(one.meaning, two.meaning);
  assert.notEqual(one.meaningIt, two.meaningIt);
  for (const [seed, count, name] of [[2120000017, 7, one.name], [2120000032, 5, one.name], [2120000006, 3, two.name]]) {
    const label = specimenLabel(fromSeed(seed), 'spindle');
    assert.equal(label.name, name);
    assert.ok(label.meaning.includes(count + ' filaments'), label.meaning);
    assert.ok(label.meaningIt.includes(count + ' filamenti'), label.meaningIt);
  }
  console.log(`Verified ${names.size} names across ${seen.size} families, including crosses and spindle polarity.`);
} finally { await vite.close(); }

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
  const { underLens, underScope } = await vite.ssrLoadModule('/src/ui/observation.ts');
  const digest = createHash('sha256'), seen = new Set(), names = new Set();
  const ancestry = new Map(), genera = new Set(), species = new Set();
  const kingdoms = { aquatic: 'Pelagia', terrestrial: 'Telluria', micro: 'Microsomia' };
  function check(g) {
    const id = category(g), link = g.seeds.join('x');
    // Use the real builder's family, which can be finer than the draw filter.
    const { kind, family, mode } = g.habitat.kind === 'micro' ? { kind: id }
      : planOf(g) === 'flora' ? { kind: 'flora', family: id, mode: 'rooted' } : buildPlan(g, creatureKey(g));
    const label = specimenLabel(g, kind, family);
    assert.deepEqual(specimenLabel(g, kind, family), label, link);
    assert.equal(label.name, specimenName(g, kind, family), link);
    assert.equal(label.family, collections[g.habitat.kind][id], link);
    assert.equal(label.regnum, kingdoms[g.habitat.kind], link);
    assert.equal(label.species, label.name.replace(/^Ignota /, label.genus + ' '), link);
    genera.add(label.genus);
    species.add(label.species);
    const levels = [label.regnum, label.classis, label.ordo, label.family, label.genus];
    for (const [i, taxon] of levels.entries()) {
      assert.match(taxon, /^[A-Z][a-z]+$/, link);
      const path = levels.slice(0, i).join('/');
      if (ancestry.has(taxon)) assert.equal(ancestry.get(taxon), path, taxon + ' has conflicting parents');
      ancestry.set(taxon, path);
    }
    assert.deepEqual(label.parents, g.seeds.length === 1 ? [] : g.seeds.map(seed => {
      const p = fromSeed(seed);
      return collections[p.habitat.kind][category(p)];
    }), link);
    const counts = note => note.match(/\d+/g);
    assert.ok(counts(label.detail[0]), link);
    assert.deepEqual(counts(label.detail[0]), counts(label.detail[1]), link);
    const pairs = [[label.meaning, label.meaningIt], label.form, label.detail, label.gloss];
    if (mode) {
      const { motus, method } = underLens({ plan: kind, mode, family, genome: g, palette: g.palette });
      pairs.push(motus, method);
    }
    for (const note of pairs.flat()) {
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
  assert.equal(genera.size, families.size);
  assert.deepEqual(specimenLabel(fromSeed(14), 'spiral', 'shell').form, ['Coiled shell', 'Guscio a spirale']);
  assert.equal(underScope({ plan: 'spindle', technique: 'SEM', substrate: 'water' }).motus[1], 'Alla deriva');
  assert.equal(underScope({ plan: 'helix', technique: 'DF', substrate: 'water' }).motus[1], 'Rotazione assiale');
  assert.equal(underScope({ plan: 'lance', technique: 'DF', substrate: 'water' }).motus[1], 'Battito ciliare');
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
  assert.equal(one.species, 'Fusigemma unicaudata');
  assert.equal(two.species, 'Fusigemma bicaudata');
  assert.equal(one.gloss[1], 'fuso di gemme');
  const example = specimenLabel(fromSeed(2120000032), 'spindle');
  assert.equal(example.detail[1], '14 coste, 16 perle per costa');
  assert.notDeepEqual(example.detail, one.detail);
  assert.notEqual(one.meaning, two.meaning);
  assert.notEqual(one.meaningIt, two.meaningIt);
  const { Tissue } = await vite.ssrLoadModule('/src/micro/tissue.ts');
  const { virion } = await vite.ssrLoadModule('/src/micro/virions.ts');
  class Spindle extends Tissue {
    balls = 0;
    filaments = 0;
    ball(...args) { this.balls++; super.ball(...args); }
    tube(...args) { this.filaments++; super.tube(...args); }
  }
  for (const [seed, count, name] of [[2120000017, 7, one.name], [2120000032, 5, one.name], [2120000006, 3, two.name]]) {
    const specimen = fromSeed(seed), label = specimenLabel(specimen, 'spindle');
    assert.equal(label.name, name);
    assert.ok(label.meaning.includes(count + ' filaments'), label.meaning);
    assert.ok(label.meaningIt.includes(count + ' filamenti'), label.meaningIt);
    const mesh = new Spindle();
    virion(mesh, specimen, 'spindle');
    const [ribs, beads] = label.detail[0].match(/\d+/g).map(Number);
    assert.equal(mesh.filaments, count * (name === one.name ? 1 : 2));
    // Subtract the two polar caps and the bead at each filament tip.
    assert.equal(mesh.balls - 2 - mesh.filaments, ribs * beads);
  }
  console.log(`Verified ${names.size} plate names, ${species.size} binomials and ${genera.size} genera, including crosses and spindle polarity.`);
} finally { await vite.close(); }

// Run node tools/specimen-labels.mjs from the project root. No browser or GPU.
// Add aquatic, terrestrial or micro to check one kingdom alone.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

// The land builders read a few page globals at load (query flags); an empty page is enough here.
globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;

const only = process.argv[2];
assert.ok(!only || ['aquatic', 'terrestrial', 'micro'].includes(only), only);

const noScreen = { name: 'no-screen', enforce: 'pre', load: id => id.endsWith('/render/stage.ts')
  ? 'export const renderer = {}, forceWebGL = false, stage = {};' : null };
const vite = await createServer({ configFile: false, appType: 'custom', plugins: [noScreen],
  server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
try {
  const { fromSeed, cross, planOf } = await vite.ssrLoadModule('/src/genome/genome.ts');
  const { category, collections } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const { specimenName, specimenLabel } = await vite.ssrLoadModule('/src/genome/names.ts');
  const { buildPlan } = await vite.ssrLoadModule('/src/creature/plans.ts');
  const { creatureKey } = await vite.ssrLoadModule('/src/creature/coat.ts');
  const { underLens } = await vite.ssrLoadModule('/src/ui/observation.ts');
  const digests = { aquatic: createHash('sha256'), terrestrial: createHash('sha256'), micro: createHash('sha256') }, seen = new Set(), names = new Set();
  const { landKey } = await vite.ssrLoadModule('/src/genome/landDraws.ts');
  const { TERRA } = await vite.ssrLoadModule('/src/flora/terra/index.ts');
  const { Seed } = await vite.ssrLoadModule('/src/flora/terra/seed.ts');
  const { Weave } = await vite.ssrLoadModule('/src/flora/terra/weave.ts');
  const { whole } = await vite.ssrLoadModule('/src/slices.ts');
  const { gardenTally } = await vite.ssrLoadModule('/src/flora/garden.ts');
  // The parts of a land specimen that its note counts, as really built.
  function landParts(g, id) {
    if (id === 'sporangia') return [buildPlan(g, creatureKey(g)).body.parts.filter(p => p.role === 'stalk').length];
    if (!TERRA[id]) return gardenTally(g, id);
    const weave = new Weave();
    const work = TERRA[id](new Seed(g)).draw(weave, 0);
    if (work) whole(work);
    return [weave.tally];
  }
  let measured = 0;
  const ancestry = new Map(), genera = new Set(), species = new Set();
  const kingdoms = { aquatic: 'Pelagia', terrestrial: 'Telluria', micro: 'Microsomia' };
  function check(g) {
    if (only && g.habitat.kind !== only) return;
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
    if (g.habitat.kind === 'terrestrial') {
      assert.equal(landKey(g), creatureKey(g), link);
      assert.deepEqual(counts(label.detail[0]).map(Number), landParts(g, id), link + ' ' + id + ': ' + label.detail[0]);
      measured++;
    }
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
    digests[g.habitat.kind].update(link + ' ' + label.name + '\n');
    seen.add(id);
    names.add(label.name);
  }
  const bases = [0, 1000000, 1000000000, 2000000000, 2020000000, 2100000000, 2120000000];
  for (const a of bases) {
    for (let i = 0; i < (a < 2000000 ? 512 : 64); i++) check(fromSeed(a + i));
    for (const b of bases) for (let i = 0; i < 8; i++) check(cross(a + i, b + 2 * i + 1));
  }
  // The pond and tissue families live in seeds of their own.
  for (let i = 0; i < 96; i++) check(fromSeed(2130000000 + i));
  // Names frozen by kingdom, including 392 crosses. Sea: specimenName at c3d6c0d. Micro and land:
  // 2026-12-22, when new architectures and families took names of their own (docs/DECISIONS.md).
  const frozen = {
    aquatic: 'e7efc7af230fcab13b627616322c657a581416591aefbc881274365edaec5c9e',
    micro: '7c3796fca652fae0e6eda4603bc1bccea8d5f5f26068c4446d2f8d4219e41a45',
    terrestrial: 'b8c4a102ae0b4cd00d340934615de0c3c80e764cba8590519f9e926a38353879',
  };
  for (const [kingdom, names] of Object.entries(frozen)) if (!only || only === kingdom)
    assert.equal(digests[kingdom].digest('hex'), names, kingdom + ' names moved');
  const families = new Set(Object.entries(collections).filter(([kingdom]) => !only || only === kingdom).flatMap(([, list]) => Object.keys(list)));
  families.delete('cephalopods'); // A group filter for Umbra and Velata.
  assert.deepEqual(seen, families);
  assert.equal(genera.size, families.size);
  assert.deepEqual(specimenLabel(fromSeed(14), 'spiral', 'shell').form, ['Coiled shell', 'Guscio a spirale']);
  // Every microscope family says how it moves, in both languages.
  const { families: builders } = await vite.ssrLoadModule('/src/micro/families.ts');
  for (const form of Object.keys(collections.micro)) {
    let seed = form in builders ? 0 : assert.fail(form);
    for (const from of [1000000000, 2100000000, 2120000000, 2130000000]) for (let i = 0; !seed && i < 200; i++) if (category(fromSeed(from + i)) === form) seed = from + i;
    const { motus } = builders[form].build(fromSeed(seed));
    for (const text of motus) assert.match(text, /[a-z]{3}/i, form);
    assert.notEqual(motus[0], motus[1], form);
  }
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
  // The label counts the filaments that the drawing ends with a small bead, on the one in focus.
  const { fusiformia } = await vite.ssrLoadModule('/src/micro/virus.ts');
  const { spindleKind } = await vite.ssrLoadModule('/src/genome/microKinds.ts');
  let growers = 0;
  for (let seed = 2120000000; seed < 2120000200; seed++) {
    const specimen = fromSeed(seed);
    if (category(specimen) !== 'spindle' || spindleKind(specimen) !== 'grower') continue;
    const label = specimenLabel(specimen, 'spindle');
    let tips = 0;
    const none = () => {}, pen = { add: none, start: none, to: none, stop: none, put: none };
    fusiformia(specimen).draw({ skins: pen, threads: pen, cilia: pen, nuclei: pen, grains: { put: (...a) => { if (a[2] === 0 && a[3] === .012) tips++; } } });
    const count = +label.meaning.match(/\d+/)[0];
    assert.equal(+label.meaningIt.match(/\d+/)[0], count);
    assert.equal(tips, count * (label.name === two.name ? 2 : 1), String(seed));
    growers++;
  }
  console.log(`Verified ${names.size} plate names, ${species.size} binomials and ${genera.size} genera, including crosses and spindle polarity. Counted the parts of ${measured} land specimens.`);
} finally { await vite.close(); }

// Regress the legacy URL namespace and selection without a browser or GPU.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { BIOMES, fromSeed, fromHash, toHash, newSeed, cross, planOf, MICRO_FIRST, MICRO_LAST } =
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
  const { collections, category, draw, groups, crossing, isRetired, microForm, fishForm } = await vite.ssrLoadModule('/src/genome/collection.ts');
  const fish = [
    [2020000015, 'sail', 'velidorsa'], [2020000002, 'wing', 'alipinna'],
    [2020000000, 'ribbon', 'taeniura'], [2020000006, 'moon', 'lunipinnis'],
    [2029999999, 'moon', 'lunipinnis'],
  ];
  for (const [id, form, epithet] of fish) {
    const g = fromHash('#' + id);
    assert.deepEqual(g, fromSeed(id));
    assert.equal(toHash(g), '#' + id);
    assert.equal(g.habitat.kind, 'aquatic');
    assert.equal(planOf(g), 'swimmer');
    assert.equal(g.plan.pisces, true);
    assert.equal(g.move.gait, 'undulate');
    assert.equal(category(g), 'pisces');
    assert.equal(fishForm(g), form);
    assert.equal(specimenName(g, planOf(g), category(g)), 'Ignota ' + epithet);
    // A crossed plan keeps its parent family's interpretation of the form unit.
    for (const other of [...fish.map(([seed]) => seed), 100405, 2000001685, 1000010, MICRO_FIRST, 2100000003, 2120000002]) {
      const mate = fromSeed(other);
      for (const child of [cross(id, other), cross(other, id)]) {
        assert.deepEqual(fromHash(toHash(child)), child);
        const donor = child.plan.family === g.plan.family ? g : mate;
        assert.equal(child.habitat.kind, donor.habitat.kind);
        assert.equal(category(child), category(donor));
        assert.equal(child.plan.pisces, donor.plan.pisces);
        if (child.plan.pisces) {
          assert.equal(fishForm(child), fishForm(donor));
          assert.equal(child.move.gait, 'undulate');
        }
      }
    }
  }
  const forms = new Set();
  for (let i = 0; i < 1000; i++) forms.add(category(fromSeed(newSeed('micro'))));
  assert.deepEqual(forms, new Set(Object.keys(collections.micro)));
  for (const [biome, list] of Object.entries(collections)) {
    for (const family of Object.keys(list)) {
      if (family === 'chain' || family === 'globe') continue;
      for (let i=0; i<12; i++) {
        const g = draw(biome, family);
        assert.equal(g.habitat.kind,biome);
        assert.ok(family === 'cephalopods' ? ['umbra','veiled'].includes(category(g)) : category(g) === family);
        assert.deepEqual(fromHash(toHash(g)),g);
      }
    }
  }
  // Retired families: out of every draw, cross and list, yet their links still open them.
  const gone = { chain: 2120000001, globe: 2130005798, gland: 2130039993 };
  for (const [form, seed] of Object.entries(gone)) {
    const g = fromHash('#' + seed);
    assert.equal(microForm(g), form === 'gland' ? 'mitosis' : form);
    assert.ok(isRetired(g), form);
    // A retired specimen on the page, or among those seen, never passes its form on.
    for (const seen of [[], [seed], [2120000022, seed], Object.values(gone)]) for (const a of [seed, 2130005798, 2120000022, 100405]) {
      const child = crossing(a, seen, 'micro');
      assert.ok(!isRetired(child), toHash(child));
      assert.deepEqual(fromHash(toHash(child)), child);
    }
  }
  for (const b of BIOMES) {
    const offered = groups(b).flatMap(([, list]) => Object.keys(list));
    assert.ok(!offered.includes('chain') && !offered.includes('globe'));
    for (let i = 0; i < 800; i++) assert.ok(!isRetired(draw(b, '')));
  }
  // An old address that names a retired family falls back on the whole biome.
  for (let i = 0; i < 100; i++) for (const family of ['chain', 'globe', 'mitosis']) assert.ok(!isRetired(draw('micro', family)));
  for (const seed of [2100000000,2109999999]) {
    assert.deepEqual(fromHash(toHash(cross(seed,100405))),cross(seed,100405));
  }
  // Links, genes and families are frozen. The epithet says what is seen, so it follows the architecture.
  // Freeze the older microscope links, including both orders of a cross.
  for (const [hash, form, epithet] of [
    ['#1000000000','valve','microporosa'], ['#2100000000','corona','coroniciliata'],
    ['#2100000002','lance','lanceocrinita'], ['#2100000003','lobe','lobiciliata'],
    ['#1000000000x1000000010','valve','angulosa'], ['#1000000010x1000000000','valve','paxillosa'],
    ['#2100000002x2100000003','lobe','lobicrinita'], ['#2100000003x2100000002','lobe','lobiciliata'],
    // A legacy valve x plankton link always reads the plankton table, even for a valve donor.
    ['#1000000000x2100000000','lance','lanceociliata'], ['#2100000000x1000000000','corona','coroniciliata'],
    ['#1000000000x2100000002','lance','lanceocrinita'], ['#2100000002x1000000000','lance','lanceociliata'],
    ['#2120000000','phage','longicauda'], ['#2120000002','capsid','coronifera'],
    ['#2120000006','spindle','bicaudata'], ['#2120000001','chain','lunulata'],
    ['#2120000009','rod','constricta'], ['#2120000022','helix','bicirrata'],
    ['#2129999999','rod','bacilliformis'],
    ['#2120000000x2100000003','lobe','lobicrinita'], ['#2100000003x2120000000','phage','brevicauda'],
    ['#1000000000x2120000003','valve','microporosa'], ['#2120000003x1000000000','phage','brevicauda'],
    ['#100405x2120000002','capsid','coronifera'], ['#2120000002x100405','capsid','coronifera'],
    ['#2130009706','flow','multipes'], ['#2130015568','stalk','gregaria'], ['#2130005798','globe','materna'],
    ['#2130008729','rotor','birotata'], ['#2130010683','horn','concors'], ['#2130004821','mitosis','ovularis'],
    ['#2130004821x2100000003','lobe','lobiciliata'], ['#100405x2130009706','flow','multipes'],
  ]) {
    const g = fromHash(hash);
    assert.equal(toHash(g), hash);
    assert.equal(g.habitat.kind, 'micro');
    assert.equal(microForm(g), form);
    assert.equal(specimenName(g, form), 'Ignota ' + epithet);
  }
  // In new hybrids the family unit and the table interpreting it must travel together.
  const modern = [2120000000,2120000002,2120000006,2120000001,2120000009,2120000022];
  for (const a of modern) for (const b of [...modern,1000000000,2100000000,2100000002,2100000003]) {
    for (const child of [cross(a,b), cross(b,a)]) {
      const donor = child.seeds.map(fromSeed).find(parent => parent.plan.family === child.plan.family);
      assert.ok(donor);
      assert.equal(microForm(child), microForm(donor), toHash(child));
    }
  }
  for (const [a, b, habitat] of [
    [2120000000,2129999999,'micro'], [2120000000,2100000001,'micro'],
    [100405,2120000001,'micro'], [2120000001,100405,'aquatic'],
  ]) {
    const child = cross(a,b);
    assert.equal(child.habitat.kind, habitat);
    assert.deepEqual(fromHash(toHash(child)), child);
    assert.deepEqual(fromHash('#' + a + '%20%C3%97%20' + b), child);
  }
  for (const id of [2010000000,2019999999,2030000000,2099999999,2110000000,2119999999,2140000000]) {
    assert.equal(fromHash('#' + id),null);
    assert.equal(fromHash('#2120000000x' + id),null);
  }
  console.log('Links, crosses, five draw filters, four fish forms, sixteen microscope families and deterministic epithets passed.');
} finally { await vite.close(); }

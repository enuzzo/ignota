import { communities, defaultCount, fit, freshwater, marine, strain } from './species';
import { Relief } from './nature/field';
import { nocturne } from './nature/nocturne';
import { type BufferGeometry, Group, Mesh, NeutralToneMapping, Vector2, Vector3 } from 'three/webgpu';
import { camera, isWebGPU, renderer, scene } from '../render/stage';
import { built, prepared, reveal } from '../ui/genesis';
import { colony } from './grazers/colony';
import { printFrom } from './sunprint';
import { suspension } from './suspension';
import { renderFrame, setRatio, shapeAperture, warm } from '../render/pipeline';
import { floors, handheld, pace, printPixels, tankPixels } from '../render/pixels';
import { rehearse } from '../render/rehearse';
import { Pacer, TIERS, type Tier } from '../render/pacer';
import { pump } from './current';
import { causticProjector } from './irradiance';
import { slopeField } from './interface';
import { shadows } from './penumbra';
import { skylight } from './nature/canopy';
import { rockHeight, makeRocks } from './rocks';
import { makeCoral, coralDetail } from './coral';
import { layoutOf, natural, placeOf, planted, readStock, saveTank, tankOf, tankURL, homecoming } from './catalog';
import { garden } from './nature/garden';
import { stream } from './nature/stream';
import { feeder } from './feed';
import { froth } from './froth';
import { onLeave, travel } from '../ui/travel';
import { headcount, readPopulation, type Population } from './population';
import { communityOf, stocking, tetras, type Resident } from './stocking';
import { drain, inside as underwater, nibble, plop, pour } from './sound';
import { toHash, type Genome } from '../genome/genome';
import { makeSchool } from './school';
import { refineSkins, skinsReady } from './specimen';
import { makeShoal } from './shoal';
import { glass, waterColumn } from './glass';
import { darkroom } from './darkroom';
import { medium } from './medium';
import { dayOf, room } from './room';
import { filtration, fittings } from './filtration';
import { screenOf } from './screens';
import { setScreen } from './backdrop';
import { findPlate, tours, type Plate } from './plates';
import { controls } from './controls';
import { seconds, lamp, sea } from './light';
import { viewfinder, type Animal } from './view';
import { enter, floor, seas } from './ignota/realm';
import { openTank } from './scapes/open';
import { cover } from '../ui/cover';
import { fill } from './scapes/water';

export async function aquarium() {
  document.title = 'Aquarium · Vita Ignota';
  document.body.classList.add('aquarium');
  for (const el of document.querySelectorAll('.chrome,#sheet')) el.remove();
  await renderer.init();
  built('renderer');
  renderer.toneMapping = NeutralToneMapping;
  const stage = document.getElementById('stage')!;
  const canvas = renderer.domElement;
  stage.append(canvas);
  const url = tankURL();
  const query = url.searchParams;
  const place = placeOf(query), entry = tankOf(place);
  // A tank of the collection brings its own water, lamp, ground and company. `layout` is the first tank it takes after.
  const layout = layoutOf(query);
  query.set('scape', place);
  if (!natural(layout)) query.set('alien', '');
  if (entry) query.delete('alien');
  const own = entry && (await openTank(entry.id)), scape = own?.scape;
  if (scape) fill(scape.water);
  const fresh = planted(layout), clear = fresh || !!own;
  const alien = query.has('alien');
  nocturne(alien && planted(layout) ? layout : undefined);
  const strange = alien || scape?.kind === 'ignota';
  const realm = !strange || fresh ? undefined : layout === 'galene' ? 'galene' : 'thalassa';
  enter(realm);
  const distance = clear ? 42 : 15;
  const lighting = scape ? scape.water.lighting
    : realm
    ? seas[realm].lighting
    : alien
    ? [
        [new Vector3(0.31, 0.62, 1.08), new Vector3(0.055, 0.25, 0.43)],
        [new Vector3(0.64, 0.36, 0.61), new Vector3(0.28, 0.14, 0.32)],
        [new Vector3(0.078, 0.16, 0.39), new Vector3(0.012, 0.064, 0.16)],
      ]
    : fresh
    ? [
        [new Vector3(1, 1, 1), new Vector3(1, 1, 1)],
        [new Vector3(1.29, 0.89, 0.56), new Vector3(1.56, 0.78, 0.38)],
        [new Vector3(0.17, 0.31, 0.52), new Vector3(0.012, 0.054, 0.089)],
      ]
    : [
        [new Vector3(1, 1, 1), new Vector3(0.009, 0.132, 0.318)],
        [new Vector3(1.24, 0.83, 0.53), new Vector3(0.149, 0.196, 0.157)],
        [new Vector3(0.093, 0.22, 0.76), new Vector3(0.006, 0.025, 0.147)],
      ];
  let light = Number(query.get('light'));
  if (!Number.isInteger(light) || !lighting[light]) light = 0;
  const seed = Number(query.get('spawn') ?? 4821) >>> 0;
  const shell = own ? 'sanzon' : layout;
  const rear = waterColumn(shell);
  const water = medium(shell);
  scene.add(room(shell));
  const planting = !own && planted(layout) ? garden(layout) : null;
  const kit = own?.build();
  const life = realm ? await (await import('./ignota')).inhabit(realm, seed, kit) : undefined;
  const nature = kit ? kit.finish(life?.shade) : planting;
  const reef = nature || realm ? null : makeCoral();
  const open = realm === 'galene';
  if (nature) scene.add(nature.group);
  const stone = nature || open ? undefined : Object.assign(makeRocks(), { name: 'stone' });
  if (stone) scene.add(stone);
  if (reef) scene.add(Object.assign(reef, { name: 'coral' }));
  if (life) scene.add(life.garden);
  const bed = open ? floor() : undefined;
  if (bed) scene.add(bed);
  if (!open && !own) scene.add(filtration(fresh, !alien && (layout === 'iwagumi' || layout === 'ryuboku')));
  const develop = printFrom([nature?.group, stone, reef, life?.garden, bed].filter((o) => !!o), fresh);
  built('habitat');
  const colonies: BufferGeometry[] = [...(life?.shade ?? [])];
  if (reef) for (const o of reef.children) {
    if (o instanceof Mesh && o.geometry.index) colonies.push(o.geometry);
  }
  const substrate = nature ?? { bed:open ? () => -2.7 : rockHeight, gap:skylight(colonies,[]) };
  const habitat = {
    bed: substrate.bed,
    gap(x: number, y: number, z: number, radius: number) {
      const free = substrate.gap(x, y, z, radius);
      return open || own ? free : Math.min(free, fittings(x, y, z, fresh));
    },
  };
  const flow = pump(substrate, !fresh);
  const chosen=strain(query);
  // A tank its owner has stocked holds exactly that, and nothing else that swims.
  const known = (id: string) =>
    life ? life.drifters.some((d) => toHash(d.genome).slice(1) === id)
    : layout === 'reef' ? marine.some((f) => f.id === id)
    : tetras.some(([tetra]) => tetra === id) || (!alien && freshwater.some((f) => f.id === id));
  const asked = readPopulation(query, known);
  const pelagic=!asked && !fresh && !realm && query.get('species')==='pelagic';
  if (!chosen && !pelagic) query.delete('species');
  // Nobody has chosen: the company of this tank, or as many of it as an older link asks for.
  const usual = realm || alien || chosen || pelagic || layout === 'galene' ? undefined : scape?.people ?? communities[layout];
  const people = asked ?? (usual && fit(usual, Number(query.get('fish') ?? headcount(usual)) || 0));
  const shoal = fresh || realm || chosen || people ? { group: new Group(), fish: [] as Animal[], update: () => {}, dismissed: true, dismiss: (_?: unknown) => {} } : makeShoal(seed);
  const species = layout === 'iwagumi' ? 'cardinal' : layout === 'sanzon' ? 'ember' : 'rummy';
  // Food lies where the fish that look for it can stand.
  let ground: (x: number, z: number) => number = life?.ground ?? habitat.bed;
  const food = feeder(seed, (x, z) => ground(x, z), flow.at, { land: (x) => plop(x / 6), bite: (x) => nibble(x / 6) });
  const bubbles = froth(seed, (x) => nibble(x / 6));
  life?.serve(food);
  function community(){
    if(nature) {
      ground=nature.terrain;
      return stream(seed,species,ground,nature.front,chosen,[],people,warm,food,bubbles.tuft);
    }
    if(pelagic) return makeSchool(seed);
    const relief=new Relief();
    for (const geometry of colonies) relief.raster(geometry);
    const front=relief.front();
    ground=(x,z)=>Math.max(rockHeight(x,z),relief.top(x,z));
    return stream(seed,'rummy',ground,front,chosen,[],people,warm,food,bubbles.tuft);
  }
  const residentGenes = readStock(query);
  const school=life ? { group:life.water, fish:life.drifters as Animal[], swim:() => {}, show:() => {} } : community();
  // The skins arrive while the shaders are built: those need to know that there is a picture, not which.
  const skinned = life && !residentGenes.length ? undefined : skinsReady();
  skinned?.catch(() => {});
  const initial = life ? life.drifters.length : defaultCount[layout];
  let count = people ? headcount(people) : Math.max(0, Math.min(life?.drifters.length ?? 300, Math.floor(Number(query.get('fish') ?? initial) || 0)));
  if (life) {
    const left: Population = { ...people };
    life.drifters.forEach((d, i) => {
      const id = toHash(d.genome).slice(1);
      d.absent = people ? !(left[id]-- > 0) : i >= count;
    });
    count = life.drifters.length;
  }
  // The anatomy of the studio is a third of the page: a tank asks for it only when somebody from there moves in.
  let guests = residentGenes.length ? await import('./residents') : undefined;
  const residents: (Resident & ReturnType<typeof import('./residents').inhabitant>)[] = residentGenes.map((g, i) => guests!.inhabitant(g, i, nature?.terrain));
  const large: Animal[] = [...shoal.fish, ...residents];
  built('bodies');
  lamp.value.copy(lighting[0][0]);
  sea.value.copy(lighting[0][1]);
  const backdrop = screenOf(query.get('bg'));
  setScreen(backdrop);
  const expose = causticProjector(renderer, slopeField);
  const reflect = glass(shell, rear);
  if (backdrop === 'natural') query.delete('bg');
  lamp.value.copy(lighting[light][0]);
  sea.value.copy(lighting[light][1]);
  dayOf(light, 1);
  for (const r of residents) scene.add(r.group);
  scene.add(shoal.group, school.group, food.mesh, bubbles.mesh);
  const study = (import.meta.env.DEV || import.meta.env.MODE === 'study') && fresh && query.has('hybrid');
  const graft = study ? await import('./grazers/transfer').then(m => m.loadGraft()) : undefined;
  const grazers = planting && planted(layout) ? colony(layout, planting, query, seed, graft) : undefined;
  if (grazers) scene.add(grazers.group);
  const population: Animal[] = [...shoal.fish, ...school.fish, ...residents];
  const view = viewfinder(
    camera,
    canvas,
    () => population,
    (a, inside, manual, plate) => {
      ui.select(a, inside, manual, plate);
      underwater(!!inside);
      if (plate?.micro && view.moving) query.set('individual', String(view.moving.index + 1));
      else query.delete('individual');
      if (plate) query.set('focus', plate.id);
      else query.delete('focus');
      if (view.mode === 'free' || view.mode === 'orbit') query.set('view', view.mode);
      else query.delete('view');
      if (inside && view.mode === 'pov') query.set('pov', '');
      else query.delete('pov');
      if (a) query.set('follow', String(population.indexOf(a) + 1));
      else query.delete('follow');
      if (!query.has('tour')) history.replaceState(null, '', url);
    },
    habitat,
    distance,
    () => grazers?.visible ?? [],
    scape?.look
  );
  const forced = query.get('tier') as Tier;
  if (!TIERS.includes(forced)) query.delete('tier');
  query.set('spawn', String(seed));
  const resize = () => {
    const { tier, scale } = pacer.state;
    const optical = clear && tier === 'high' ? Math.min(1.52, Math.sqrt(2_800_000 / (innerWidth * innerHeight))) : 1;
    renderer.setSize(innerWidth, innerHeight);
    setRatio(Math.min(Math.max(optical, devicePixelRatio), tankPixels[tier]) * scale, printPixels(tier));
  };
  function quality(tier: Tier) {
    resize();
    nature?.quality(tier);
    shapeAperture(tier === 'high' ? 32 : tier === 'medium' ? 20 : 12, 9, 0.72);
  }
  let pacer = new Pacer({ setScale: resize, setTier: quality }, TIERS.includes(forced) ? forced : 'high', floors, handheld, pace);
  pacer.locked = TIERS.includes(forced);
  function changeTier(value: Tier | 'auto') {
    pacer = new Pacer({ setScale: resize, setTier: quality }, value === 'auto' ? 'high' : value, floors, handheld, pace);
    pacer.locked = value !== 'auto';
    quality(pacer.state.tier);
    pacer.grace();
  }
  quality(pacer.state.tier);
  let next = Infinity,
    shot = 0;
  function show(plate?: Plate, index = 0) {
    if (!plate) return view.reset();
    if (plate.micro) {
      const target = grazers?.get(plate.micro, index);
      if (target) view.inspect(target);
      return;
    }
    if (plate.at) view.examine(...plate.at, plate);
    else {
      const fish = school.fish.find((f) => f.group.visible);
      if (fish) view.follow(fish);
    }
  }
  const tour = [
    () => view.reset(),
    ...(realm || own ? [] : tours[layout]).map((id) => () => show(findPlate(id))),
    () => {
      const fish = population.find((a) => a.group.visible);
      if (fish) view.follow(fish);
      else view.reset();
    },
    () => {
      const company = residents.filter((r) => !r.absent), others = school.fish.filter((f) => f.group.visible);
      if (company.length) view.follow(company[0]);
      else if (life && others.length) view.follow(others[Math.min(1, others.length - 1)]);
      else if (clear && others.length > 1) view.follow(others[Math.floor(others.length * 0.47)]);
      else if (clear) view.reset();
      else view.examine(-2.7, -1.33, 0.65, 1.45);
    },
  ];
  /** Live: who swims in this tank from now on. */
  async function restock(next: Population) {
    if (!('stock' in school)) {
      // The old link to a shoal of the studio's own fish knows no other company.
      // Its link is complete once the shelf has written the rest of the tank.
      await Promise.resolve();
      saveTank(url);
      travel(url, true);
      return;
    }
    shoal.dismiss(bubbles.tuft);
    count = headcount(next);
    await school.stock(next, view.tracking);
  }
  /** One more animal of the studio, without leaving the page. */
  function welcome(genome: Genome) {
    const r = guests!.inhabitant(genome, residents.length, nature?.terrain);
    residents.push(r);
    large.push(r);
    population.push(r);
    scene.add(r.group);
    pacer.grace();
    return r;
  }
  const stock = stocking({
    query,
    swimmers: people ?? (chosen ? { [chosen.id]: count } : life ? {} : pelagic ? { pelagic: count } : communityOf(layout, alien, Math.max(0, count - shoal.fish.length))),
    residents,
    drifters: life?.drifters,
    grazers,
    usual: scape?.people,
    restock: (next) => void restock(next),
    welcome,
    ready: () => !!guests,
    puff: (r) => bubbles.tuft(r.group.position, r.group.scale.x),
  });
  let ferment = 0;
  const spot = new Vector3();
  const ui = controls(
    url,
    view,
    () => pacer,
    light,
    changeTier,
    (i) => (light = i),
    (on) => {
      next = on ? seconds.value : Infinity;
      shot = 1;
      if (on) query.set('tour', '');
      else query.delete('tour');
      history.replaceState(null, '', url);
    },
    show,
    {
      ...stock,
      ready(id) {
        return 'prepare' in school ? school.prepare(id) : Promise.resolve();
      },
      coming(names) {
        clearInterval(ferment);
        // The water stirs where somebody is about to be.
        if (names.length) ferment = window.setInterval(() => bubbles.tuft(spot.set(8 * (Math.random() - 0.5), 2.4 * (Math.random() - 0.6), 1.6 * (Math.random() - 0.3)), 0.24 + 0.3 * Math.random()), 320);
      },
      write(next) {
        stock.write(next);
        // A fish that leaves releases the view by itself, a grazer does not.
        const watched = view.moving;
        if (watched && (watched.kind === 'shrimp' || watched.kind === 'snails') && watched.index >= (next[watched.kind] ?? 0))
          view.reset();
      },
    },
    () => feed()
  );
  // Food is offered only where somebody knows how to eat it.
  const eaters = [school, life].filter((place) => place && 'feed' in place) as unknown as { feed(x?: number, z?: number): void }[];
  let pinches = 0;
  const ray = new Vector3();
  /** Over a point of the surface, or where one is looking: a phone shows a third of the tank. */
  function feed(x?: number, z?: number) {
    if (x === undefined) {
      // Where the line of sight crosses a plane near the front glass, a little left or right of it.
      ray.set(0.8 * (((0.5 + 0.618 * pinches++) % 1) - 0.5), 0, 0.5).unproject(camera).sub(camera.position).normalize();
      if (ray.z < -0.5) x = Math.max(-2.8, Math.min(2.8, camera.position.x + (ray.x / ray.z) * (0.9 - camera.position.z)));
    }
    for (const place of eaters) place.feed(x, z);
  }
  document.getElementById('feed')!.hidden = !eaters.length;
  const perspective = query.get('view');
  const focal = findPlate(query.get('focus'));
  if (!query.has('tour') && ((!own && focal?.layout === layout) || (focal?.micro && grazers))) {
    show(focal, Math.floor(Number(query.get('individual'))) - 1);
  }
  const board = query.has('pov') && !query.has('tour');
  const selected = Number(query.get('follow')) - 1;
  if (!query.has('tour') && population[selected] && (selected < count || selected >= 300)) view.follow(population[selected]);
  pacer.grace(950);
  darkroom(fresh, strange, clear, distance);
  const particles = suspension(seed, !fresh, flow, nature?.floor ?? substrate.bed);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => pacer.grace());
  const debug = document.getElementById('debug')!;
  debug.hidden = !(query.has('fps') || query.has('debug'));
  let live = false;
  const occlusion = () => (pacer.state.tier === 'high' ? 10 : pacer.state.tier === 'medium' ? 6 : 0);
  function frame(now: number) {
    if (cover.on && live) {
      pacer.grace();
      requestAnimationFrame(frame);
      return;
    }
    // While the shaders are being built every frame is late, and none of it says how fast the tank will run.
    if (!live) pacer.grace();
    const dt = pacer.tick(now);
    seconds.value += dt;
    const fade = 1 - Math.exp(-dt * 2.2);
    lamp.value.lerp(lighting[light][0], fade);
    sea.value.lerp(lighting[light][1], fade);
    dayOf(light, fade);
    if (seconds.value >= next) {
      tour[shot]();
      shot = (shot + 1) % tour.length;
      next = seconds.value + 6.8;
    }
    view.navigate(dt);
    const pilot = view.pilot;
    for (const r of residents) if (!r.absent) r.update(dt, pilot);
    if (!shoal.dismissed) shoal.fish.forEach((a, i) => (a.group.visible = i < count));
    shoal.update(dt, residents, pilot);
    grazers?.advance(dt);
    food.update(dt);
    bubbles.update(dt);
    school.swim(dt, count - shoal.fish.length, large, pilot);
    // The camera comes after the fish it may be riding. When it read where they had been the picture before, it was late by a
    // frame, and as the frames of a phone are never of one length, late by a different way each time: it trembled.
    view.update(dt);
    grazers?.draw(camera);
    // How many times the height of the tank is larger than the picture. The zoom says it only on a wide screen seen from the front.
    const close = pilot.active ? 4.6 : 6.36 / view.span;
    nature?.focus(pilot.active ? 1 : view.zoom, pacer.state.tier, undefined, pilot.active ? 1 : close);
    if (reef) coralDetail(pilot.active ? 25 / camera.projectionMatrix.elements[5] : view.span);
    life?.update(dt, count, pacer.state.tier, camera, close, open ? undefined : habitat.gap, view.tracking?.group);
    school.show(pacer.state.tier, pilot.active ? 3.6 : view.zoom, camera, pilot);
    flow.update(dt, seconds.value, population);
    particles.update(dt, seconds.value, pacer.state.tier);
    shadows(population);
    expose(pacer.state.tier);
    develop(pacer.state.tier);
    water(pilot.active, pacer.state.tier);
    const samples = occlusion();
    reflect(pacer.state.tier === 'high', pilot.active, view.mode === 'orbit');
    if (pilot.active) nature?.focus(4.6, pacer.state.tier, camera.position, close);
    const borrowed = pilot.target?.group;
    if (borrowed) borrowed.visible = false;
    renderFrame(dt, samples);
    if (borrowed) borrowed.visible = true;
    if (!debug.hidden) debug.textContent = `${pacer.state.fps.toFixed(1)} fps ${pacer.state.tier} ${(Math.min(devicePixelRatio, tankPixels[pacer.state.tier]) * pacer.state.scale).toFixed(2)} px/pt`;
    if (live) requestAnimationFrame(frame);
  }
  pour(layout, strange);
  onLeave(drain);
  built('camera');
  // Everything the first pictures need, while the splash still covers the stage. Both faces of the
  // moving surface and its mirror too: a first drag must never do this work.
  await rehearse(() => {
    const high = pacer.state.tier === 'high';
    frame(performance.now());
    reflect(high, false, true, true);
    renderFrame(0, occlusion());
    reflect(high);
  }, prepared);
  await skinned;
  // A link to a view from inside, or round the tank, opens on it.
  if (board) view.dive();
  else if (!query.has('tour')) {
    if (perspective === 'orbit') view.rotate();
    if (perspective === 'free') view.explore();
  }
  if (view.mode !== 'front') await rehearse(() => frame(performance.now()), prepared);
  live = true;
  pacer.grace(950);
  // Somebody came in with the visitor: they are the first thing to see.
  const guest = homecoming(), newcomer = guest && residents.find((r) => toHash(r.genome) === guest);
  if (newcomer) {
    bubbles.tuft(newcomer.group.position, newcomer.group.scale.x);
    view.follow(newcomer);
  }
  frame(performance.now());
  if (life) {
    // A tap, not the end of a drag. The view answers to it on its own.
    let from = [0, 0];
    canvas.addEventListener('pointerdown', (e) => (from = [e.clientX, e.clientY]));
    canvas.addEventListener('click', (e) => {
      if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8)
        life.touch((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, camera);
    });
  }
  Object.assign(window, {
    __ignota: {
      get pacer() {
        return pacer;
      },
      view,
      shoal,
      school,
      restock,
      food,
      residents,
      stock,
      feed,
      nature,
      life,
      grazers,
      show,
      /** The three lights of the lamp, for the photographer (tools/wall.mjs). */
      illuminate: (i: number) => (light = i),
      flow,
      layout,
      /** Resolves when every fish wears its full plate, for the photographers. */
      dressed: refineSkins,
      scene: () => scene,
      camera: () => camera,
      backend: () => (isWebGPU() ? 'webgpu' : 'webgl2'),
      size: () => renderer.getDrawingBufferSize(new Vector2()).toArray().join('x'),
    },
  });
  // The first pinch, the first bubbles, the first turn and the first dive must not wait for their shaders.
  // One after the other: the renderer compiles one list at a time.
  void refineSkins();
  void (async () => {
    for (const mesh of [food.mesh, bubbles.mesh, ...reflect.unseen()]) await warm(mesh);
    // Then the guests one may still invite.
    guests ??= await import('./residents');
  })();
  stage.classList.add('live');
  // Once the lines of the loader have left the picture.
  reveal(() => setTimeout(() => view.enter(), 1050));
}

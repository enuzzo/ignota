import { Quaternion, Vector2, Vector3 } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCreature, type Creature } from './creature/creature';
import { setFaunaRefs } from './creature/photophores';
import { buildPalette } from './creature/palette';
import { setLook } from './creature/material';
import { abyssal, cross, fromHash, fromSeed, label, newSeed, toHash, type Genome } from './genome/genome';
import { Behaviour } from './motion/behaviour';
import { setCurrent, sway } from './motion/sway';
import { applyLens, depthOfField, framingDistance, lens, lensUniforms } from './render/lens';
import { Pacer, TIERS, type Tier } from './render/pacer';
import { FOCUS_RANGE, frameHeight, moteField, post, renderFrame, shapeAperture } from './render/pipeline';
import { camera, fitShadow, initStage, isWebGPU, renderer, scene, setStudio } from './render/stage';
import { SURFACES } from './render/ground';
import { enterLand, land, LAND_VIEW, layMoss, leaveLand, refreshLand, setMossShare, updateLand } from './render/landStage';
import { gardenStage } from './flora/garden';
import { initUi, setSpecimen, showLens, showReticle } from './ui/ui';
import { composePlate } from './ui/plate';
import { setFlesh } from './creature/flesh';

const query = new URLSearchParams(location.search);
const debug = query.has('debug');
/** ?terra=A|B|C puts any creature on land under that rig (to compare rigs on known seeds). */
const forceLand = query.has('terra');
const onLand = (genome: Genome) => forceLand || genome.habitat.kind === 'terrestrial';

/** What each quality tier draws. Lower tiers thin out, shrink or shorten; none drops frames. */
const QUALITY: Record<Tier, { taps: number; blur: number; shadow: number; density: number; motes: number; ratio: number }> = {
  high: { taps: 48, blur: 44, shadow: 2048, density: 1, motes: 520, ratio: 1.5 },
  medium: { taps: 32, blur: 32, shadow: 1024, density: 0.7, motes: 380, ratio: 1.5 },
  low: { taps: 20, blur: 20, shadow: 512, density: 0.42, motes: 220, ratio: 1.15 },
};

let creature: Creature | null = null;
let behaviour: Behaviour | null = null;
let controls: OrbitControls;
let pacer: Pacer;
let tier: Tier = 'high';
let time = 0;
/** Camera distance as a multiple of the distance that frames the subject. */
let zoom = 1;
/** The pose the animal was born in: close up it stays near it. */
const restPose = new Quaternion();
const moteVelocity = new Vector3();
const motePrevious = new Vector3();
let wantStill = false;
/** Species seen, most recent last: the cross button pairs the current one with the one before. */
const seen: number[] = [];

const baseRatio = () => Math.min(window.devicePixelRatio || 1, QUALITY[tier].ratio);

function applyTier(next: Tier) {
  tier = next;
  const q = QUALITY[tier];
  shapeAperture(q.taps, lens.blades, lensUniforms.roundness.value);
  if (!land.active) moteField.setCount(q.motes * (creature ? 0.4 + creature.genome.habitat.murk * 0.6 : 1));
  if (creature) {
    creature.setDensity(q.density);
    fitShadow(creature.reach, q.shadow);
    refreshLand();
  }
  setMossShare(Math.min(1, q.density * 0.85));
  renderer.setPixelRatio(baseRatio() * (pacer?.state.scale ?? 1));
}

function show(genome: Genome, record = true) {
  if (creature) {
    scene.remove(creature.group);
    creature.dispose();
  }
  creature = buildCreature(genome);
  behaviour = new Behaviour(genome, creature.waves, { mode: creature.mode, size: creature.size });
  restPose.copy(behaviour.quaternion);
  scene.add(creature.group);
  setStudio(creature.palette);
  setFlesh(creature.palette.skin, creature.palette.inner, creature.reach);
  sway.flex.value = 0.35 + genome.move.vigor * 0.35;
  setCurrent(genome.seeds[0], creature.reach * 2, 0.6 + genome.habitat.current * 0.8, creature.meanLength);
  const q = QUALITY[tier];
  creature.setDensity(q.density);
  fitShadow(creature.reach, q.shadow);
  const reach = creature.reach;
  moteField.uniforms.box.value.set(reach * 7.3, reach * 4.5, reach * 7.3);
  moteField.uniforms.reach.value = reach;
  moteField.uniforms.surge.value.set(0, 0, 0);
  moteField.uniforms.centre.value.set(0, 0, 0);
  motePrevious.copy(behaviour.position);
  moteField.uniforms.level.value = 0.55;
  moteField.tint(creature.palette.backdrop);
  moteField.setCount(q.motes * (0.4 + genome.habitat.murk * 0.6));
  post.focusPoint.value.set(0.5, 0.5);
  placeCamera();
  stageHabitat(genome);
  setSpecimen({ name: label(genome), seeds: genome.seeds, night: creature.palette.night, habitat: genome.habitat.kind });
  if (record) {
    history.replaceState(null, '', toHash(genome));
    if (genome.seeds.length === 1 && seen[seen.length - 1] !== genome.seeds[0]) seen.push(genome.seeds[0]);
  }
  pacer?.grace();
}

/** Water or land for this creature: on land it stands upright on the ground, a little turned to the lens. */
function stageHabitat(genome: Genome) {
  if (!creature || !behaviour) return;
  const shadow = QUALITY[tier].shadow;
  if (!onLand(genome)) {
    if (land.active) {
      leaveLand(creature.palette, creature.reach, shadow);
      controls.maxPolarAngle = Math.PI;
    }
    return;
  }
  behaviour.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.5);
  restPose.copy(behaviour.quaternion);
  let lowest = Infinity;
  for (const p of creature.outline) lowest = Math.min(lowest, p.y);
  const named = (SURFACES as readonly string[]).indexOf(query.get('suolo') ?? '');
  // A garden chooses its ground and light by family (flora/garden.ts gardenStage).
  const garden = creature.plan === 'flora' ? gardenStage : null;
  const own = garden ? (SURFACES as readonly string[]).indexOf(garden.surface) : -1;
  const moss = (SURFACES as readonly string[]).indexOf('moss');
  const surfaceUnit = named >= 0 ? (named + 0.5) / SURFACES.length : own >= 0 ? (own + 0.5) / SURFACES.length : (moss + 0.5) / SURFACES.length;
  // Animals stand in the one moss of the land (render/moss.ts); the bed under it keeps a trace of its relief.
  enterLand(creature.palette, creature.reach, lowest, surfaceUnit, genome.seeds[0], shadow, garden?.rig, garden ? { backdrop: garden.backdrop, relief: garden.relief, detail: garden.detail, sink: garden.sink, surface: named >= 0 ? undefined : garden.surface } : { relief: 0.05, detail: 0.05, sink: creature.reach * 0.004 });
  if (!garden) {
    let foot = 0;
    for (const p of creature.outline) if (p.y < lowest + creature.reach * 0.06) foot = Math.max(foot, Math.hypot(p.x, p.z));
    layMoss(genome.seeds[0], creature.reach, Math.max(foot, creature.reach * 0.1), lowest);
  }
  // Air, not water: a few specks of dust and pollen, hardly moving.
  moteField.setCount(6 + 30 * genome.habitat.air);
  moteField.uniforms.level.value = 0.25;
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  // A garden may ask for its own camera height (the desert maw is shot from the ground).
  camera.position.copy(controls.target).add(garden?.view ?? LAND_VIEW);
  // Each land subject is framed afresh: a zoom the last one's nearest distance clamped (a small desert
  // plant) must not push the next one back until its ground ends in a disc.
  zoom = 1;
  placeCamera();
}

/**
 * Radius that framingDistance should frame so the creature's longest side as seen from the
 * camera, body and organs together, spans about 1.05 of the frame's short side. Measured on
 * points of the creature, not its box: a box seen at an angle is much wider than the animal.
 */
let frameReach = 1;
const corner = new Vector3(), right = new Vector3(), up = new Vector3();
function measureFraming(direction: Vector3) {
  if (!creature || !behaviour) return;
  right.crossVectors(camera.up, direction).normalize();
  up.crossVectors(direction, right).normalize();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of creature.outline) {
    corner.copy(p).applyQuaternion(behaviour.quaternion);
    const x = corner.dot(right), y = corner.dot(up);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  // In units of the frame's short side: the long side of the animal spans about 1.05 of it,
  // but never past 92% of the frame's own width or 88% of its height.
  const aspect = window.innerWidth / window.innerHeight;
  const roomX = Math.min(1.05, 0.92 * Math.max(aspect, 1)), roomY = Math.min(1.05, 0.88 * Math.max(1 / aspect, 1));
  const need = Math.max((x1 - x0) / roomX, (y1 - y0) / roomY, creature.size * 0.5);
  frameReach = (need * lens.fill) / 2;
}

/** Puts the camera where the current lens frames the subject, keeping the viewing direction and zoom. */
function placeCamera() {
  if (!creature) return;
  const direction = camera.position.clone().sub(controls.target);
  if (direction.lengthSq() < 1e-6) direction.set(0.25, 0.12, 1);
  measureFraming(direction.clone().normalize());
  const framing = framingDistance(frameReach);
  camera.position.copy(controls.target).addScaledVector(direction.normalize(), framing * zoom);
  controls.minDistance = Math.max(framing * 0.4, (lens.focal * 1.3) / 10 + creature.reach * 0.5);
  controls.maxDistance = framing * 2.4;
}

const ray = new Vector3(), toCentre = new Vector3(), hit = new Vector3();

/** A tap on the picture: the focus point moves there, and the animal feels it if it was touched. */
function tap(x: number, y: number) {
  const w = window.innerWidth, h = window.innerHeight;
  post.focusPoint.value.set(x / w, y / h);
  showReticle(x, y);
  if (!creature || !behaviour) return;
  // Where the tap's ray passes closest to the animal's centre.
  ray.set((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  toCentre.copy(creature.group.position).sub(camera.position);
  hit.copy(camera.position).addScaledVector(ray, toCentre.dot(ray));
  if (hit.distanceTo(creature.group.position) > creature.reach * 0.75) return;
  behaviour.touch(creature.space.worldToLocal(hit.clone()));
}

function saveStill() {
  if (!creature) return;
  const genome = creature.genome;
  const name = label(genome).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  // Copied in the frame that drew it: the drawing buffer is not kept after it.
  const frame = document.createElement('canvas');
  frame.width = renderer.domElement.width;
  frame.height = renderer.domElement.height;
  frame.getContext('2d')?.drawImage(renderer.domElement, 0, 0);
  void composePlate(frame, { name: label(genome), seeds: genome.seeds, night: creature.palette.night, habitat: genome.habitat.kind }).then((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
}

/** The camera drifts slowly round the animal; a hand on it stops the drift, which comes back softly. */
const orbit = { idle: 99, speed: 0 };

/** Captures hold the scene still (time, animal, orbit) while focus and post keep running. */
let held = false;

function step(frameDt: number) {
  const dt = held ? 0 : frameDt;
  time += dt;
  orbit.idle += dt;
  const want = orbit.idle > 3 ? 0.55 : 0;
  orbit.speed += (want - orbit.speed) * Math.min(1, dt * 0.6);
  // Close up every motion is magnified on screen: the orbit, the swell and the turns calm down
  // with the zoom, so the animal stays gentle at macro framing.
  const calm = Math.min(Math.max(zoom, 0.2), 1);
  controls.autoRotateSpeed = orbit.speed * calm;
  controls.update(dt);
  if (creature && behaviour) {
    creature.work(4);
    behaviour.update(dt, time);
    if (land.active) {
      creature.group.quaternion.copy(restPose);
      creature.group.position.set(0, 0, 0);
    } else {
      creature.group.quaternion.slerpQuaternions(restPose, behaviour.quaternion, calm);
      creature.group.position.copy(behaviour.position).multiplyScalar(calm);
    }
    sway.fieldAmp.value *= 0.4 + 0.6 * calm;
    // The animal's travel only nudges the water: each mote keeps its own drift. The water parts
    // round the animal where it is, and its surges push the nearest motes (velocity eased).
    moteField.uniforms.drift.value.copy(behaviour.waterDrift).multiplyScalar(0.25);
    // The surge is the animal's own motion (before the zoom calms it on screen), capped.
    if (dt > 0 && !land.active) {
      moteVelocity.subVectors(behaviour.position, motePrevious).divideScalar(dt).clampLength(0, creature.reach * 0.5);
      moteField.uniforms.surge.value.lerp(moteVelocity, Math.min(1, dt * 2));
    }
    motePrevious.copy(behaviour.position);
    moteField.uniforms.centre.value.copy(creature.group.position);
    const distance = camera.position.distanceTo(controls.target);
    zoom = distance / framingDistance(frameReach);
    post.subjectDistance.value = distance;
    updateLand(distance, camera, controls.target);
    // On land the near plane comes in to the blurred bank of floor halfway to the subject (fringe.ts).
    camera.near = Math.max(0.5, land.active ? Math.min(distance * 0.4, distance - creature.reach * 5) : distance - creature.reach * 5);
    camera.far = distance + creature.reach * 14;
    applyLens(camera, distance, frameHeight(), { depth: creature.reach, framing: framingDistance(frameReach) });
    showLens();
    // The autofocus ignores changes smaller than a fifth of the depth of field: never a
    // fixed distance, which close up was wider than the sharp zone itself.
    post.focusBand.value = (0.2 * depthOfField(distance)) / FOCUS_RANGE;
    sway.pixel.value = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / frameHeight();
    // Full-resolution pixels. A macro look, not a smear: the widest disc is 3% of the frame.
    post.maxRadius.value = Math.min(QUALITY[tier].blur, Math.max(8, frameHeight() * 0.03));
    moteField.uniforms.maxBlur.value = post.maxRadius.value;
  }
  moteField.uniforms.time.value = time;
  renderFrame(frameDt);
}

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = pacer.tick(now);
  step(dt);
  if (wantStill) { wantStill = false; saveStill(); }
  if (debug) showDebug();
}

const debugBox = document.getElementById('debug')!;
let debugTick = 0;
function showDebug() {
  if (debugTick++ % 10) return;
  const s = pacer.state;
  const size = renderer.getDrawingBufferSize(new Vector2());
  debugBox.textContent = [
    `${s.fps.toFixed(0)} fps  ${s.frameMs.toFixed(1)} ms`,
    `${isWebGPU() ? 'webgpu' : 'webgl2'}  ${s.tier}  x${s.scale.toFixed(2)}`,
    `${size.x}x${size.y}  miss ${(s.missRate * 100).toFixed(0)}%`,
    `${lens.focal} mm  f/${lens.stop}  ${behaviour?.mood ?? ''}`,
  ].join('\n');
}

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

async function start() {
  await initStage(document.getElementById('stage')!);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.7;
  controls.autoRotate = true;
  controls.addEventListener('start', () => ((orbit.idle = -1e9), (orbit.speed = 0)));
  controls.addEventListener('end', () => (orbit.idle = 0));

  // First guess of the tier: phones start in the middle. The pacer corrects it from there.
  const forced = query.get('tier') as Tier | null;
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  const first: Tier = forced && TIERS.includes(forced) ? forced : phone ? 'medium' : 'high';
  pacer = new Pacer({
    setScale: (scale) => renderer.setPixelRatio(baseRatio() * scale),
    setTier: applyTier,
  }, first, 0.6);
  pacer.locked = forced !== null;
  tier = first;
  resize();
  applyLens(camera, 30, frameHeight());
  applyTier(first);
  window.addEventListener('resize', resize);

  initUi({
    newSpecies: () => show(fromSeed(newSeed())),
    cross: () => {
      if (!creature) return;
      const a = creature.genome.seeds[0];
      // With the species seen before this one; a stranger if there is none.
      const before = [...seen].reverse().find((s) => s !== a);
      show(cross(a, before ?? newSeed()));
    },
    lensChanged: () => {
      applyLens(camera, post.subjectDistance.value, frameHeight());
      shapeAperture(QUALITY[tier].taps, lens.blades, lensUniforms.roundness.value);
      placeCamera();
    },
    still: () => { wantStill = true; },
    copyLink: async () => {
      try { await navigator.clipboard.writeText(location.href); return true; } catch { return false; }
    },
    tap,
  });
  window.addEventListener('hashchange', () => {
    const genome = fromHash(location.hash);
    if (genome && creature && toHash(genome) !== toHash(creature.genome)) show(genome);
  });

  show(fromHash(location.hash) ?? fromSeed(newSeed()));
  if (debug) {
    debugBox.hidden = false;
    void import('./ui/debug').then((m) => m.initDebug());
  }
  document.getElementById('stage')!.classList.add('live');
  requestAnimationFrame(frame);

  // What `npm run bench` reads.
  (window as unknown as { __ignota: unknown }).__ignota = {
    pacer,
    backend: () => (isWebGPU() ? 'webgpu' : 'webgl2'),
    size: () => { const s = renderer.getDrawingBufferSize(new Vector2()); return `${s.x}x${s.y}`; },
    bakedMs: () => creature?.bakedMs,
    build: () => creature && { ms: creature.buildMs, stages: creature.timings, instances: creature.instances },
    plan: () => creature?.plan,
    family: () => creature?.family,
    retract: () => sway.retract.value,
    hold: (on: boolean) => { held = on; },
    /** Camera distance as a multiple of the framing distance (stills and A/B tools). */
    zoomTo: (z: number) => { zoom = z; placeCamera(); },
    /** Review switch on a frozen pose: the deep-sea round of 2026-12-11 off (false) or on. */
    fauna: (on: boolean) => {
      if (!creature || onLand(creature.genome)) return;
      setFaunaRefs(on);
      const palette = buildPalette(creature.genome.palette, on && abyssal(creature.genome));
      setLook(palette, creature.genome.pattern);
      setStudio(palette);
      setFlesh(palette.skin, palette.inner, creature.reach);
      moteField.tint(palette.backdrop);
    },
    /** The scene and camera, for inspection by tools. */
    scene: () => scene,
    camera: () => camera,
  };
}

start().catch((error) => {
  console.error(error);
  document.body.dataset.error = String(error);
});

import { NeutralToneMapping } from 'three/webgpu';
import { camera, isWebGPU, renderer, scene } from '../../render/stage';
import { post, print, renderFrame, shapeAperture, warm } from '../../render/pipeline';
import { pump } from '../current';
import { feeder } from '../feed';
import { glass, waterColumn } from '../glass';
import { inhabit } from '../ignota';
import { enter } from '../ignota/realm';
import { slopeField } from '../interface';
import { causticProjector } from '../irradiance';
import { lamp, sea, seconds } from '../light';
import { medium } from '../medium';
import { nocturne } from '../nature/nocturne';
import { stream } from '../nature/stream';
import { shadows } from '../penumbra';
import { room } from '../room';
import { skinsReady } from '../specimen';
import { suspension } from '../suspension';
import { viewfinder, type Animal } from '../view';
import { Kit } from './kit';
import { collection } from './list';
import { openTank } from './open';
import { fill } from './water';

/** One sketch, alone on a page: ?id=<tank>. The clock is stepped by the photograph tool. */
const query = new URLSearchParams(location.search);
const known = collection.find((t) => t.id === query.get('id'));
// Ideas that nobody has chosen yet live beside the collection, never in it.
const scape = known ? (await openTank(known.id)).scape : (await import('./sketches-ignota')).ignota.find((s) => s.id === query.get('id'))!;
const seed = 4821, distance = Number(query.get('distance') ?? 42);
document.title = scape.name;
await renderer.init();
renderer.toneMapping = NeutralToneMapping;
document.getElementById('stage')!.append(renderer.domElement);
fill(scape.water);
nocturne(scape.night);
enter(scape.kind === 'ignota' && !scape.night ? 'thalassa' : undefined);
const layout = 'sanzon';
const rear = waterColumn(layout), water = medium(layout);
scene.add(room());
const t0 = performance.now();
const kit = new Kit(scape);
scape.build(kit);
const life = kit.settlers.length || kit.swimmers.length ? await inhabit('thalassa', seed, kit) : undefined;
const nature = kit.finish(life?.shade);
scene.add(nature.group);
if (life) scene.add(life.garden, life.water);
const flow = pump(nature, kit.sea);
const food = feeder(seed, nature.terrain, flow.at);
const school = stream(seed, 'rummy', nature.terrain, nature.front, undefined, [], scape.people ?? {}, warm, food);
await skinsReady();
const [bright, tint] = scape.water.lighting[Number(query.get('light') ?? 0)];
lamp.value.copy(bright);
sea.value.copy(tint);
const expose = causticProjector(renderer, slopeField);
expose('high');
const large: Animal[] = [], reflect = glass(large, distance, layout, rear);
scene.add(school.group);
const population: Animal[] = [...school.fish, ...(life?.drifters ?? [])];
const view = viewfinder(camera, renderer.domElement, () => population, () => {}, nature, distance);
const particles = suspension(seed, kit.sea, flow, nature.floor);
const fresh = !kit.sea;
shapeAperture(32, 9, 0.72);
post.grain.value = 0.006;
post.vignette.value = 0.071;
post.occlusion.value = 1.7;
post.occlusionReach.value = 0.18 / distance;
print.contrast.value = fresh ? 1.11 : 1.19;
print.saturation.value = fresh ? 0.92 : 1;
print.black.value = fresh ? -0.009 : -0.017;
print.aberration.value = fresh ? 0.00021 : 0.0003;
const size = () => {
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
};
size();
addEventListener('resize', size);
nature.quality('high');
const count = school.fish.length;
const state = { steps: Number(query.get('steps') ?? 1e9), built: performance.now() - t0, backend: () => (isWebGPU() ? 'webgpu' : 'webgl2'), view, triangles: () => renderer.info.render.triangles, calls: () => renderer.info.render.drawCalls };
let first = true, sick = false;
function frame() {
  if (state.steps-- > 0) {
    // One animal lost to NaN takes the focus of the whole picture with it.
    const lost = sick ? -1 : school.fish.findIndex((f) => !Number.isFinite(f.group.position.length() + f.group.quaternion.length()));
    if (lost >= 0 || (!sick && !first && !Number.isFinite(view.optics.focus + view.optics.stop))) {
      sick = true;
      console.error('not finite', lost, JSON.stringify(view.optics), JSON.stringify(scape.people));
    }
    const dt = 1 / 30;
    seconds.value += dt;
    view.navigate(dt);
    view.update(dt);
    nature.focus(view.zoom, 'high');
    life?.update(dt, life.drifters.length, 'high', camera, nature.gap);
    food.update(dt);
    school.update(dt, count, 'high', view.zoom, camera, large, view.pilot);
    flow.update(dt, seconds.value, population);
    particles.update(dt, seconds.value, 'high');
    shadows(population);
    expose('high');
    water(false, 'high');
    if (first) reflect(true, false, true, true);
    first = false;
    reflect(true, false, view.mode === 'orbit');
    // The water settles without paying for the picture; the focus then needs some frames to arrive.
    if (state.steps < 70 || state.steps > 1e6) renderFrame(dt, 10);
  }
  requestAnimationFrame(frame);
}
Object.assign(window, { __sketch: state });
frame();

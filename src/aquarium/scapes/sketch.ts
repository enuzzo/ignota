import { NeutralToneMapping } from 'three/webgpu';
import { camera, isWebGPU, renderer, scene } from '../../render/stage';
import { renderFrame, shapeAperture, warm } from '../../render/pipeline';
import { pump } from '../current';
import { feeder } from '../feed';
import { glass, waterColumn } from '../glass';
import { inhabit } from '../ignota';
import { enter } from '../ignota/realm';
import { slopeField } from '../interface';
import { causticProjector } from '../irradiance';
import { lamp, sea, seconds } from '../light';
import { darkroom } from '../darkroom';
import { medium } from '../medium';
import { nocturne } from '../nature/nocturne';
import { stream } from '../nature/stream';
import { shadows } from '../penumbra';
import { room } from '../room';
import { refineSkins } from '../specimen';
import { printFrom, sunprint } from '../sunprint';
import { suspension } from '../suspension';
import { viewfinder, type Animal } from '../view';
import { Kit } from './kit';
import { collection } from './list';
import { openTank } from './open';
import { fill } from './water';

/** One sketch, alone on a page: ?id=<tank>. The clock is stepped by the photograph tool. */
const query = new URLSearchParams(location.search);
const { scape } = await openTank(collection.find((t) => t.id === query.get('id'))!.id);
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
const develop = printFrom(life ? [nature.group, life.garden] : [nature.group], !kit.sea);
for (const [name, value] of Object.entries(sunprint)) if (query.has(name)) value.value = Number(query.get(name));
const flow = pump(nature, kit.sea);
const food = feeder(seed, nature.terrain, flow.at);
const school = stream(seed, 'rummy', nature.terrain, nature.front, undefined, [], scape.people ?? {}, warm, food);
await refineSkins();
const illuminate = (hour: number) => {
  const [bright, tint] = scape.water.lighting[hour];
  lamp.value.copy(bright);
  sea.value.copy(tint);
};
illuminate(Number(query.get('light') ?? 0));
const expose = causticProjector(renderer, slopeField);
expose('high');
const large: Animal[] = [], reflect = glass(layout, rear);
scene.add(school.group);
const population: Animal[] = [...school.fish, ...(life?.drifters ?? [])];
const view = viewfinder(camera, renderer.domElement, () => population, () => {}, nature, distance, undefined, scape.look);
const particles = suspension(seed, kit.sea, flow, nature.floor);
const fresh = !kit.sea;
shapeAperture(32, 9, 0.72);
darkroom(fresh, scape.kind === 'ignota', true, distance);
const size = () => {
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
};
size();
addEventListener('resize', size);
nature.quality('high');
const count = school.fish.length;
const state = { illuminate, sunprint, steps: Number(query.get('steps') ?? 1e9), built: performance.now() - t0, backend: () => (isWebGPU() ? 'webgpu' : 'webgl2'), view, triangles: () => renderer.info.render.triangles, calls: () => renderer.info.render.drawCalls };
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
    nature.focus(view.zoom, 'high', undefined, 6.36 / view.span);
    life?.update(dt, life.drifters.length, 'high', camera, 6.36 / view.span, nature.gap);
    food.update(dt);
    school.update(dt, count, 'high', view.zoom, camera, large, view.pilot);
    flow.update(dt, seconds.value, population);
    particles.update(dt, seconds.value, 'high');
    shadows(population);
    expose('high');
    develop('high');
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

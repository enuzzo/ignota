// One fish under a macro lens: the mesh, the skin and the pose of the tank, turned as asked,
// before a backdrop of water. Called by fish-look.mjs through Vite.
import { Color, Mesh, NeutralToneMapping, PerspectiveCamera, Quaternion, Euler, Scene, Vector2, Vector3, Vector4, WebGPURenderer } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { freshwater, linesOf, marine } from '../src/aquarium/species';
import { lamp, sea, seconds } from '../src/aquarium/light';
import { species } from '../src/aquarium/school';
import { makeShoal } from '../src/aquarium/shoal';
import { fishSkin, silhouette } from '../src/aquarium/fish';
import { proportions } from '../src/aquarium/anatomy';
import { fromHash } from '../src/genome/genome';
import { skylight } from '../src/aquarium/nature/canopy';
import { nocturne } from '../src/aquarium/nature/nocturne';
import { plateOf, skinsReady } from '../src/aquarium/specimen';

const tetras = ['cardinal', 'rummy', 'ember'], levels = ['near', 'mid', 'far', 'macro'];
// A crossed fish is asked for by its link, #<seed>x<seed>, or as shoal-0 to 5, the large ones of the
// tank, and school-0 to 2, the small ones.
function crossed(scene, id) {
  const [kind, n] = id.split('-');
  if (kind === 'school') {
    const b = species(4821, Number(n), scene);
    return { ...b, pose: (turn, phase, fin, bend, beat) => {
      b.poses.array.set([0, 0.4, 0, 1, turn.x, turn.y, turn.z, turn.w, phase, 0.68, bend, fin, beat, bend]);
      b.poses.needsUpdate = true;
    } };
  }
  const genome = kind === 'shoal' ? makeShoal(4821).fish[Number(n)].genome : fromHash(id.slice(1));
  const phase = new Vector4(), breath = { value: new Vector4() }, swim = new Vector2();
  const meshes = levels.map((level) => silhouette(genome, level));
  const mesh = new Mesh(meshes[3], fishSkin(genome, uniform(phase), uniform(breath.value), false, uniform(swim)));
  mesh.frustumCulled = false;
  mesh.position.y = 0.4;
  scene.add(mesh);
  const { eyeX, eyeY } = proportions(genome);
  return { mesh, meshes, breath, eye: [eyeX, eyeY], pose: (turn, angle, fin, bend, beat, open) => {
    mesh.quaternion.copy(turn);
    phase.set(angle, 0.68, bend, fin);
    swim.set(beat, bend);
    breath.value.w = open;
  } };
}
export async function studio({ width, height, webgl, night }) {
  if (night) nocturne(night);
  const renderer = new WebGPURenderer({ antialias: true, forceWebGL: webgl });
  await renderer.init();
  renderer.setSize(width, height);
  renderer.toneMapping = NeutralToneMapping;
  document.body.style.margin = '0';
  document.body.replaceChildren(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(13, width / height, 0.05, 50);
  scene.background = new Color(night ? '#0b1a2b' : '#1d4a55');
  lamp.value.setScalar(1.18);
  sea.value.set(0.012, 0.15, 0.2);
  // Open water above, no reef over it. The far voxel keeps the baker happy.
  skylight([], []);
  const cast = new Map();
  const at = new Vector3(), away = new Vector3(), turn = new Quaternion();
  return async (shot) => {
    const { id, yaw = 0, pitch = 0, roll = 0, u, y = 0, span = 1.1, time = 0.6, look = 0, tilt = 0, flip = 0, traits = [0.5, 0.5, 0.5, 0.38],
      fins = [0.35, 0.35, 0.8, 0.8], phase = 0.54, beat = 0.25, fin = 0.72, bend = 0 } = shot;
    let b = cast.get(id);
    if (!b) {
      if (/^(#|shoal-|school-)/.test(id)) cast.set(id, (b = crossed(scene, id)));
    }
    if (!b) {
      const model = [...freshwater, ...marine].flatMap(linesOf).find((f) => (f.plate ?? f.id) === id);
      cast.set(id, (b = species(4821, 6, scene, tetras.includes(id) ? id : 'rummy', model)));
    }
    for (const other of cast.values()) other.mesh.visible = other === b;
    const [eyeX, eyeY] = b.eye ?? plateOf(night && tetras.includes(id) ? 'alien-' + id : id.startsWith('school-') ? 'ignota-' + ['ribbon', 'sail', 'wing'][id.at(-1)] : id).eye;
    b.mesh.geometry = b.meshes[levelOf(shot.level)] ?? b.meshes[0];
    if (b.poses) b.mesh.count = 1;
    turn.setFromEuler(new Euler(roll, yaw + (flip ? Math.PI : 0), pitch, 'YZX'));
    b.breath.value.x = time * 5.38;
    seconds.value = time;
    if (b.pose) b.pose(turn, phase, fin, bend, beat, fins[0]);
    else {
      b.poses.array.set([0, 0.4, 0, 1, turn.x, turn.y, turn.z, turn.w, phase, 0.68, bend, fin, ...traits, beat, bend, ...fins]);
      b.poses.needsUpdate = true;
    }
    // The lens looks at a place on the animal, given along the body; the eye by default.
    at.set(0.5 - (u ?? (span < 0.5 ? eyeX : 0.5)), y + (u === undefined && span < 0.5 ? eyeY : 0), 0.0).applyQuaternion(turn).add(new Vector3(0, 0.4, 0));
    const far = span / (2 * Math.tan((camera.fov * Math.PI) / 360));
    away.set(Math.sin(look) * Math.cos(tilt), Math.sin(tilt), Math.cos(look) * Math.cos(tilt)).multiplyScalar(far);
    camera.position.copy(at).add(away);
    camera.lookAt(at);
    await skinsReady();
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
    renderer.render(scene, camera);
  };
}
const levelOf = (name = 'macro') => levels.indexOf(name);

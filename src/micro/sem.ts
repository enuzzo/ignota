import { DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, OrthographicCamera, PlaneGeometry, Scene, Vector3 } from 'three/webgpu';
import { attribute, float, hash, mix, mx_noise_float, mx_worley_noise_float, normalView, positionGeometry, positionLocal, screenCoordinate, uniform, vec2, vec3 } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Genome } from '../genome/genome';
import type { N } from '../tsl';
import { renderer } from '../render/stage';
import { microForm } from '../genome/collection';
import { unitAt } from '../genome/hash';
import { specimen } from './specimen';
import { plankton } from './plankton';
import { valve } from './valve';
import type { Microscope } from './scope';

// Several depths behind the specimen give the liquid parallax under a tilt.
function suspension(seed: number) {
  const mat = new MeshBasicNodeMaterial({transparent:true, depthWrite:false, toneMapped:false});
  const r = (positionGeometry as N).xy.length();
  mat.opacityNode = float(1).sub(r.smoothstep(.02, .48)).mul(.14);
  mat.colorNode = vec3(.15, .32, .38);
  const flecks = new InstancedMesh(new PlaneGeometry(), mat, 320);
  const m = new Matrix4();
  for (let i = 0; i < flecks.count; i++) {
    const size = .016 + .076 * unitAt(seed, i, 93) ** 3;
    m.makeScale(size, size, size);
    m.setPosition(10 * unitAt(seed, i, 94) - 5, 10 * unitAt(seed, i, 95) - 5, -1.4 - .97 * unitAt(seed, i, 96));
    flecks.setMatrixAt(i, m);
  }
  return flecks;
}

// Only the silica family needs the second perforated layer and the large round imprint.
function mountValve(scene: Scene, genome: Genome, gain: N) {
  const p = positionLocal as N;
  const noise = (scale: number): N => (mx_noise_float as N)(p.mul(scale));
  const normal = normalView as N;
  const detector = normal.dot(vec3(-0.74,0.53,0.27)).mul(0.74).add(0.76);
  const rim = float(1).sub(normal.z.abs()).pow(1.75);
  const signal = attribute('signal','vec2') as N;
  const yieldSE = detector.mul(rim.mul(0.72).add(0.24)).mul(signal.x)
    .mul(noise(136).mul(0.36).add(noise(47).mul(0.26)).add(1));
  const uneven = noise(9).mul(0.4).add(noise(3).mul(0.4)).add(0.94);
  const falloff = p.y.mul(0.31).add(0.85).sub(p.x.mul(0.16));
  const hue = mix(vec3(0.32,0.60,0.68),vec3(0.69,0.75,0.77),signal.y);
  const silica = new MeshBasicNodeMaterial({side:DoubleSide,toneMapped:false});
  silica.colorNode = hue.mul(yieldSE).mul(uneven).mul(falloff).add(yieldSE.pow(3).mul(0.14)).mul(gain);
  const shell = new Mesh(valve(genome),silica);
  scene.add(shell);
  // The cribrum is recessed under the openings. Its finer mesh is resolved only at close range.
  const sieve = new MeshBasicNodeMaterial({toneMapped:false});
  const radius = p.xy.length();
  const grid = p.xy.mul(78).add(noise(19).mul(0.39));
  const row = grid.y.floor().mod(2).mul(0.5);
  const uv = grid.add(vec2(row,0)).fract().sub(0.5);
  const dist = uv.length().add(noise(240).mul(0.08));
  const pores = dist.smoothstep(0.24,0.35);
  const lip = float(1).sub(dist.smoothstep(0.35,0.46));
  const shade = noise(13).mul(0.55).add(noise(32).mul(0.3)).add(0.75);
  sieve.colorNode = vec3(0.044,0.087,0.095).mul(pores).mul(lip.mul(1.25).add(0.72)).mul(gain).mul(shade);
  const screen = new PlaneGeometry(2,2,72,72);
  const coords = screen.attributes.position;
  for(let i=0;i<coords.count;i++){
    const x=coords.getX(i),y=coords.getY(i);
    coords.setZ(i,(0.09+0.14*genome.plan.tall)*(1-x*x-y*y)-0.038);
  }
  sieve.opacityNode = float(1).sub(radius.smoothstep(0.995,1.001));
  sieve.alphaTest = 0.5;
  scene.add(new Mesh(screen,sieve));

  const substrate = new MeshBasicNodeMaterial({toneMapped:false});
  const warp = noise(3).mul(0.72);
  const cell = (mx_worley_noise_float as N)(p.xy.mul(11).add(warp),1);
  const pit = cell.smoothstep(0.08,0.22);
  const ridge = pit.mul(float(1).sub(cell.smoothstep(0.27,0.34)));
  const contact = p.xy.add(0.025).length().smoothstep(1.01,1.16);
  const texture = noise(22).mul(0.44).add(noise(108).mul(0.4)).add(0.84);
  substrate.colorNode = vec3(0.015,0.024,0.029).mul(texture).mul(pit.add(ridge.mul(0.44)))
    .mul(contact.mul(0.68).add(0.31)).mul(gain);
  return { substrate, dispose() {
    shell.geometry.dispose();
    screen.dispose();
    silica.dispose();
    sieve.dispose();
  }};
}

export function electron(genome: Genome): Microscope {
  const plan = microForm(genome);
  const fossil = plan === 'valve';
  const scene = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,0.1,32);
  camera.up.set(0,0,1);
  camera.position.set(1.8,-3.2,6.8);
  if (plan === 'phage') camera.position.set(2.8,-5.6,4.7);
  const orbit = new OrbitControls(camera,renderer.domElement);
  orbit.enablePan = false;
  orbit.minPolarAngle = 0.04;
  orbit.maxPolarAngle = 1.16;
  orbit.minZoom = 0.6;
  orbit.maxZoom = 12;
  orbit.enableDamping = true;
  const phase = uniform(0);
  const pixel = screenCoordinate as N;
  const grain = hash(pixel.x.add(pixel.y.mul(4099))).sub(0.5);
  const scan = hash(pixel.y.floor().add(phase)).sub(0.5);
  const gain = grain.mul(.19).add(scan.mul(.018)).add(1);
  const p = positionLocal as N;
  const noise = (scale: number): N => (mx_noise_float as N)(p.mul(scale));
  const modern = plan === 'valve' || plan === 'corona' || plan === 'lance' || plan === 'lobe'
    ? null : specimen(genome, plan, gain);
  const living = modern ?? plankton(genome);
  scene.add(living.root);
  if (fossil) living.root.scale.setScalar(.125);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const silica = fossil ? mountValve(scene, genome, gain) : null;
  const substrate = silica?.substrate ?? new MeshBasicNodeMaterial({toneMapped:false});
  const bed = new Mesh(new PlaneGeometry(40,40),substrate);
  const attached = modern?.floor !== undefined;
  const flecks = fossil || attached ? null : suspension(genome.seeds[0]);
  if (flecks) scene.add(flecks);
  if (attached) {
    substrate.colorNode = modern.bedColour(p)!;
  } else if (!fossil) {
    const uneven = noise(9).mul(.4).add(noise(3).mul(.4)).add(.94);
    substrate.colorNode = vec3(.004,.012,.019).mul(uneven.mul(.8).add(.25)).mul(gain);
  }
  bed.position.z = fossil ? -.192 : (modern?.floor ?? -2.6);
  scene.add(bed);
  const technique = fossil || (modern && plan !== 'helix') ? 'SEM' : 'DF';
  const diameter = modern?.diameter ?? (38 + Math.round(genome.plan.size*22));
  const bar = document.getElementById('scale')!;
  const line = document.getElementById('lensline')!;
  let last = '';
  const target = new Vector3();
  let lastZoom = 1;
  let sweep: Animation | undefined;
  // A detector sweep affects the whole scan. It has no aperture bokeh.
  function focus() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    sweep?.cancel();
    sweep = renderer.domElement.animate([
      {filter:'blur(0px)'}, {filter:'blur(2.1px)', offset:0.21},
      {filter:'blur(0.12px)',offset:0.58}, {filter:'blur(0.52px)',offset:0.77},
      {filter:'blur(0px)'}
    ], {duration:1180, easing:'ease-out'});
  }
  let t = 0;
  function pose() {
    phase.value = Math.floor(t*10);
    living.animate(t);
    if (flecks) flecks.position.set(.16 * Math.sin(.14*t), .09 * Math.cos(.21*t), 0);
    if (fossil) {
      // The silica stays rigid. A much smaller grazer moves above its dome.
      const a = .13*t + .26*Math.sin(.36*t);
      const d = .41 + .31*Math.cos(.24*t);
      living.root.position.set(d*Math.cos(a),d*Math.sin(a),.104+(.09+.14*genome.plan.tall)*(1-d*d));
      living.root.rotation.z += a;
    }
  }
  pose();
  function draw(centre: number, half: number) {
    const width = half * innerWidth / innerHeight;
    camera.top = target.y + half;
    camera.bottom = target.y - half;
    camera.right = centre + width;
    camera.left = centre - width;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function render(dt: number, capture?: () => void) {
    // Integrate a slower clock under magnification without jumping on zoom or pause.
    if (dt > 0 && !reduce.matches) {
      t += dt / Math.sqrt(Math.max(1, camera.zoom));
      pose();
    }
    orbit.rotateSpeed = Math.min(1, 1 / camera.zoom);
    orbit.update();
    if (Math.abs(Math.log(camera.zoom/lastZoom)) > 0.25) {
      lastZoom = camera.zoom;
      if (sweep?.playState !== 'running') focus();
    }
    // Centre the field in the available slide, clear of the portrait tool strip.
    const inset = innerWidth <= 640 && innerHeight > 480 && !document.body.classList.contains('bare')
      ? Math.min(66, innerWidth * .21) : 0;
    const half = inset ? Math.max(1.48, 1.32*innerHeight/(innerWidth-inset)) : 1.48 / Math.min(1,innerWidth/innerHeight);
    // A curved colony can have an empty centre. Ease towards a fixed anatomical
    // point in camera space so high magnification stays on the same cell.
    target.set(0,0,0);
    if (modern && camera.zoom > 1) {
      camera.updateMatrixWorld();
      target.copy(modern.focus).applyQuaternion(living.root.quaternion).add(living.root.position)
        .applyMatrix4(camera.matrixWorldInverse).multiplyScalar(1 - 1 / camera.zoom ** 2);
    }
    const pixels = innerHeight*camera.zoom/(half*diameter);
    const max = Math.min(innerWidth*.27, 150) / pixels;
    const decade = 10 ** Math.floor(Math.log10(max));
    const length = (max >= 5*decade ? 5 : max >= 2*decade ? 2 : 1) * decade;
    // Nominal magnification at a 100 mm print width.
    const mag = Math.round(100000*pixels/innerWidth/10)*10;
    const text = technique+' · '+mag+'×';
    const key = text + '/' + pixels;
    if(last!==key) {
      line.textContent=text;
      bar.textContent=length < 1 ? Math.round(length*1000)+' nm' : length+' µm';
      bar.style.width=length*pixels+'px';
      last=key;
    }
    // A printed plate has no side controls. Reuse the pose and calibration.
    if (capture) {
      draw(target.x, half);
      capture();
      if (!inset) return;
    }
    draw(target.x + half * inset / (innerHeight * camera.zoom), half);
  }
  return { genome, scene, camera, render, focus, plan,
    motus: fossil ? ['Still', 'Immobile'] : attached ? ['Attached', 'Ancorato'] : ['Drift', 'Alla deriva'],
    method: technique === 'DF' ? ['Dark field', 'Campo scuro'] : ['SEM', 'SEM'],
    dispose() {
      sweep?.cancel();
      orbit.dispose();
      living.dispose();
      flecks?.dispose();
      flecks?.geometry.dispose();
      flecks?.material.dispose();
      silica?.dispose();
      bed.geometry.dispose();
      substrate.dispose();
    }
  };
}

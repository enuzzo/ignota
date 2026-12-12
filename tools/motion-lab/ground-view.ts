import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { ground, pebble, walk, type Vec } from './walk';
import { plants, type Branch } from './wind';

const eye = new Vector3(0, 0.95, 1).normalize();
const above = new Vector3(0, 4, 1).normalize();
const yAxis = new Vector3(0, 1, 0);
const into = (v: Vec) => new Vector3(v.x, v.y, v.z);

// Build the visible stone and plane from the very same height field as the feet.
function bed() {
  const mesh = new BufferGeometry(),
    pos: number[] = [],
    colors: number[] = [],
    ids: number[] = [];
  const nx = 192,
    nz = 216;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = (i - nx / 2) / 16,
        z = (j - nz / 2) / 16 - 2,
        y = ground(x, z);
      pos.push(x, y, z);
      const stone = ((x - pebble.x) / pebble.rx) ** 2 + ((z - pebble.z) / pebble.rz) ** 2;
      const light = Math.exp(-0.043 * (x * x + z * z));
      const grid = i % 12 === 0 || j % 12 === 0;
      const c = new Color(0x0d191c).lerp(new Color(0x263d40), light * 0.94);
      if (grid) c.lerp(new Color(0x426465), 0.19);
      if (stone < 1) {
        // A cool edge and a lit shoulder make the crest visible from above.
        const face = new Color(0x9b9e8d).lerp(new Color(0x384448), stone ** 1.6);
        face.multiplyScalar(0.84 - 0.4 * (x - pebble.x) + 0.034 * Math.sin(24 * x + Math.cos(z * 15)));
        c.lerp(face, Math.min(1, (1 - stone) * 12));
      }
      const shade = [-2.85, 0, 2.85].reduce(
        (s, root) => s - 0.76 * Math.exp(-3 * (x - root) ** 2 - 8 * (z + 1.35) ** 2),
        1,
      );
      colors.push(...c.multiplyScalar(shade).toArray());
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i,
          b = a + nx + 1;
        ids.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  mesh.setIndex(ids);
  mesh.setAttribute('position', new Float32BufferAttribute(pos, 3));
  mesh.setAttribute('color', new Float32BufferAttribute(colors, 3));
  mesh.computeVertexNormals();
  return new Mesh(mesh, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

// Soft occlusion follows the terrain beneath the insect, including on the ramp.
function footprint() {
  const mesh = new BufferGeometry(),
    pos: number[] = [],
    colors: number[] = [],
    ids: number[] = [];
  for (let j = 0; j <= 18; j++)
    for (let i = 0; i <= 32; i++) {
      pos.push(0, 0, 0);
      colors.push(0, 0, 0, 0.7 * Math.exp(-4 * ((i / 16 - 1) ** 2 + (j / 9 - 1) ** 2)));
      if (j < 18 && i < 32) {
        const a = j * 33 + i;
        ids.push(a, a + 33, a + 1, a + 1, a + 33, a + 34);
      }
    }
  mesh.setIndex(ids);
  const coords = new Float32BufferAttribute(pos, 3);
  mesh.setAttribute('position', coords);
  mesh.setAttribute('color', new Float32BufferAttribute(colors, 4));
  const shadow = new Mesh(
    mesh,
    new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  );
  shadow.frustumCulled = false;
  return {
    shadow,
    move(p: Vec) {
      for (let j = 0; j <= 18; j++)
        for (let i = 0; i <= 32; i++) {
          const x = p.x + (i - 16) * 0.072,
            z = p.z + (j - 9) * 0.078;
          coords.setXYZ(j * 33 + i, x, ground(x, z) + 0.004, z);
        }
      coords.needsUpdate = true;
    },
  };
}

// Keep the markers in the depth buffer so a rear foot never draws through
// the abdomen. Each ring follows the same slope as the planted foot.
function prints() {
  const sides = 32;
  const mesh = new BufferGeometry(),
    indices: number[] = [];
  const points = new Float32BufferAttribute(new Float32Array(6 * sides * 2 * 3), 3);
  for (let k = 0; k < 6; k++)
    for (let i = 0; i < sides; i++) {
      const a = 2 * (k * sides + i),
        b = 2 * (k * sides + ((i + 1) % sides));
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  mesh.setIndex(indices);
  mesh.setAttribute('position', points);
  const rings = new Mesh(mesh, new MeshBasicMaterial({ color: 0xffc674, side: DoubleSide }));
  rings.frustumCulled = false;
  function draw(pose: ReturnType<typeof walk>, radius: number) {
    let n = 0;
    for (const leg of pose.legs) {
      if (!leg.stance) continue;
      for (let i = 0; i < sides; i++) {
        const a = (i * 2 * Math.PI) / sides;
        for (let j = 0; j < 2; j++) {
          const r = radius * (j === 0 ? 0.78 : 1);
          const x = leg.anchor.x + r * Math.cos(a),
            z = leg.anchor.z + r * Math.sin(a);
          points.setXYZ((n * sides + i) * 2 + j, x, ground(x, z) + 0.01, z);
        }
      }
      n++;
    }
    mesh.setDrawRange(0, 6 * sides * n);
    points.needsUpdate = true;
  }
  return { rings, draw };
}

const lit = new MeshStandardMaterial({ roughness: 0.54 });
const plain = new MeshBasicMaterial({ color: 0xf4e6cd, side: DoubleSide });
class Parts {
  readonly mesh: InstancedMesh;
  private mat = new Matrix4();
  private shade = new Color();
  private axis = new Vector3();
  private at = new Vector3();
  private size = new Vector3();
  private rot = new Quaternion();
  constructor(shape: BufferGeometry, capacity: number) {
    this.mesh = new InstancedMesh(shape, lit, capacity);
    this.mesh.frustumCulled = false;
  }
  begin(flat: boolean) {
    this.mesh.count = 0;
    this.mesh.material = flat ? plain : lit;
  }
  private put(q: Quaternion, color: number, flat: boolean) {
    const i = this.mesh.count++;
    this.mesh.setMatrixAt(i, this.mat.compose(this.at, q, this.size));
    this.mesh.setColorAt(i, this.shade.set(flat ? 0xffffff : color));
  }
  oval(p: Vec, x: number, y: number, z: number, color: number, q: Quaternion = new Quaternion()) {
    this.at.copy(p);
    this.size.set(x, y, z);
    this.put(q, color, this.mesh.material === plain);
  }
  link(a: Vec, b: Vec, r: number, color: number) {
    this.at.copy(a).lerp(b, 0.5);
    const v = this.axis.subVectors(b, a);
    this.size.set(r, v.length() + 0.003, r);
    this.put(this.rot.setFromUnitVectors(yAxis, v.normalize()), color, this.mesh.material === plain);
  }
  end() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

// A blade is a shallow folded surface. Roll about its own midrib, keeping
// both the attachment and the very tip in the model's coordinate frame.
function foliage(count: number) {
  const geom = new BufferGeometry(),
    ids: number[] = [],
    colours: number[] = [];
  const points = new Float32BufferAttribute(new Float32Array(count * 11 * 5 * 3), 3);
  for (let k = 0; k < count; k++)
    for (let j = 0; j <= 10; j++)
      for (let i = 0; i < 5; i++) {
        const a = k * 55 + j * 5 + i;
        const c = new Color([0x58b58b, 0x95bc77, 0x3db79f, 0x81ca99][k % 4]);
        c.lerp(new Color(0xeafbb7), (0.18 * j) / 10 + (i === 2 ? 0.18 : 0));
        colours.push(...c.toArray());
        if (j < 10 && i < 4) ids.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
      }
  geom.setIndex(ids);
  geom.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geom.setAttribute('position', points);
  const mat = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.7 });
  const mesh: Mesh = new Mesh(geom, mat);
  mesh.frustumCulled = false;
  function update(k: number, leaf: Branch) {
    const base = into(leaf.path[leaf.path.length - 1]),
      axis = into(leaf.tip).sub(base).normalize();
    const side = new Vector3().crossVectors(eye, axis).normalize().applyAxisAngle(axis, leaf.roll);
    const face = new Vector3().crossVectors(axis, side);
    const pt = new Vector3();
    for (let j = 0; j <= 10; j++) {
      const u = j / 10;
      const arc = Math.sin(Math.PI * u);
      const width = 0.5 * leaf.width * (0.004 + arc ** 0.76) * (1.18 - 0.36 * u);
      for (let i = 0; i < 5; i++) {
        const v = i / 2 - 1;
        pt.copy(base)
          .lerp(leaf.tip, u)
          .addScaledVector(side, width * v)
          .addScaledVector(face, width * (0.34 - 0.39 * Math.abs(v)));
        pt.y += 0.075 * arc;
        points.setXYZ(k * 55 + j * 5 + i, pt.x, pt.y, pt.z);
      }
    }
  }
  return {
    mesh,
    update,
    end(flat: boolean) {
      mesh.material = flat ? plain : mat;
      points.needsUpdate = true;
      geom.computeVertexNormals();
    },
  };
}

export async function fieldView(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
  const renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL: new URLSearchParams(location.search).has('webgl'),
  });
  await renderer.init();
  const scene = new Scene(),
    camera = new OrthographicCamera(-5, 5, 3.125, -3.125, 0.1, 55);
  const spheres = new Parts(new SphereGeometry(1, 18, 12), 64);
  const bones = new Parts(new CylinderGeometry(0.91, 1, 1, 9), 240);
  const leaves = foliage(plants(0).reduce((sum, p) => sum + p.branches.length, 0));
  const floor = bed(),
    contact = footprint(),
    marks = prints();
  const key = new DirectionalLight(0xffe8c8, 2.3);
  key.position.set(-6, 5, 2);
  const rim = new DirectionalLight(0xadfff2, 2);
  rim.position.set(2, 3, -4);
  scene.add(
    key,
    rim,
    new HemisphereLight(0xe0f4ff, 0x68817f, 1.3),
    floor,
    contact.shadow,
    bones.mesh,
    spheres.mesh,
    leaves.mesh,
    marks.rings,
  );
  const ctx = overlay.getContext('2d')!;
  const target = new Vector3(),
    screen = new Vector3();
  const project = (v: Vec) => {
    screen.copy(v).project(camera);
    return { x: (screen.x + 1) * 0.5 * overlay.width, y: (1 - screen.y) * 0.5 * overlay.height };
  };
  function insect(state: ReturnType<typeof walk>, t: number, marked: boolean) {
    const q = new Quaternion().setFromEuler(new Euler(0, -state.yaw, state.pitch, 'YZX'));
    const local = (x: number, y: number, z: number) =>
      new Vector3(x, y, z).applyQuaternion(q).add(state.body);
    const dark = 0x492b1c,
      honey = 0xeb8933,
      light = 0xffbe67;
    for (const leg of state.legs) {
      bones.link(leg.hip, leg.knee, 0.048, honey);
      bones.link(leg.knee, leg.foot, 0.032, light);
      spheres.oval(leg.knee, 0.059, 0.059, 0.059, 0xb85c28);
      spheres.oval(leg.foot, 0.044, 0.038, 0.044, marked && leg.stance ? 0xffd587 : dark);
    }
    spheres.oval(local(-0.39, 0.015, 0), 0.452, 0.267, 0.305, 0xa04421, q);
    spheres.oval(local(0.136, 0, 0), 0.355, 0.231, 0.266, honey, q);
    spheres.oval(local(0.56, 0.017, 0), 0.214, 0.187, 0.217, light, q);
    for (const sign of [-1, 1]) {
      spheres.oval(local(-0.396, 0.106, 0.125 * sign), 0.427, 0.221, 0.181, 0xf39937, q);
      spheres.oval(local(0.65, 0.09, 0.153 * sign), 0.081, 0.079, 0.077, 0x1c2323, q);
      const end = local(0.758, 0.175, 0.1 * sign);
      const elbow = local(0.922, 0.33, (0.183 + 0.033 * Math.cos(t * 2.9)) * sign);
      const feeler = local(
        1.18,
        0.386 + 0.061 * Math.sin(t * 3 + sign),
        (0.317 + 0.071 * Math.cos(t * 2.2)) * sign,
      );
      bones.link(end, elbow, 0.019, honey);
      bones.link(elbow, feeler, 0.014, light);
      spheres.oval(feeler, 0.03, 0.03, 0.03, light);
    }
  }
  function draw(t: number, flags: { silhouette: boolean; macro: boolean; contact: boolean; wind: boolean }) {
    const pose = walk(t),
      vegetation = plants(t),
      flat = flags.silhouette;
    const zoom = flags.macro ? 2.53 : 1;
    if (flags.macro) target.set(pose.body.x + 0.08, 0.42, 0.78);
    else target.set(0, 1.36, 0);
    camera.position.copy(target).addScaledVector(flags.macro ? above : eye, 15);
    camera.lookAt(target);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    spheres.begin(flat);
    bones.begin(flat);
    contact.shadow.visible = !flat;
    floor.visible = !flat;
    if (!flat) contact.move(pose.body);
    marks.rings.visible = flags.contact;
    if (flags.contact) marks.draw(pose, flags.macro ? 0.085 : 0.135);
    insect(pose, t, flags.contact);
    let k = 0;
    for (const plant of vegetation) {
      const s = plant.stem;
      for (let i = 1; i < s.length; i++) bones.link(s[i - 1], s[i], 0.036 - (0.016 * i) / 16, 0x7ba86e);
      for (const leaf of plant.branches) {
        const path = leaf.path;
        for (let i = 1; i < path.length; i++) bones.link(path[i - 1], path[i], 0.019, 0x9abd70);
        leaves.update(k++, leaf);
      }
    }
    leaves.end(flat);
    spheres.end();
    bones.end();
    renderer.setClearColor(0x0d1a1b);
    renderer.render(scene, camera);
    const w = overlay.width,
      h = overlay.height;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (flags.wind && !flags.macro)
      for (const p of vegetation) {
        const x = project(p.stem[0]).x,
          y = h * 0.087;
        const span = (0.045 + 0.165 * p.wind) * w;
        const rad = w * 0.009,
          start = x - w * 0.065,
          end = start + span;
        ctx.strokeStyle = '#86eddb';
        ctx.globalAlpha = 0.53 + p.wind * 0.46;
        ctx.lineWidth = Math.max(1.6, w * (0.002 + 0.002 * p.wind));
        ctx.beginPath();
        ctx.moveTo(start, y);
        ctx.lineTo(end, y);
        ctx.moveTo(end - rad, y - rad * 0.65);
        ctx.lineTo(end, y);
        ctx.lineTo(end - rad, y + rad * 0.65);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    return pose.legs.filter((l) => l.stance).length;
  }
  function resize(ratio: number) {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    overlay.width = Math.round(width * ratio);
    overlay.height = Math.round(height * ratio);
    renderer.setSize(overlay.width, overlay.height, false);
  }
  return { draw, resize, api: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2' };
}

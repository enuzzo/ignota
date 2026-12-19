import { Group, MathUtils, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu';
import { Pilot, swimInput, type Habitat } from './pilot';
import type { Plate } from './plates';
import type { Genome } from '../genome/genome';
import { lensUniforms } from '../render/lens';
import { frameHeight, post } from '../render/pipeline';

export interface Animal {
  group: Group;
  genome: Genome;
  kind?: number | import('./anatomy').Tetra;
}

const clamp = MathUtils.clamp;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function viewfinder(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  population: () => Animal[],
  select: (target?: Animal, inside?: boolean, manual?: boolean, plate?:Plate) => void,
  habitat:Habitat,
  distance = 15
) {
  const front = distance - 2.5;
  const aspect = () => innerWidth / innerHeight;
  const height = () => Math.max(6.36, 12.78 / aspect());
  const centre = new Vector2(),
    goal = new Vector2(),
    screen = new Vector3();
  let zoom = aspect() < 1 ? height() / 6.8 : 1,
    target = zoom;
  let tracking: Animal | undefined, subject:Plate|undefined;
  const maximum = () => height() / .365;
  const pilot = new Pilot(habitat);
  const forward = new Vector3(), eye = new Vector3();
  const input = swimInput(canvas,pilot,manual=>select(tracking,true,manual));
  function surface() {
    if(!pilot.active)return;
    input.clear();
    pilot.board();
    camera.position.set(0,0,distance);
    camera.rotation.set(0,0,0);
    camera.near=distance-5; camera.far=distance+6;
    post.subjectDistance.value=distance;
    post.occlusionReach.value=.18/distance;
    select(tracking);
  }
  function lookout() {
    // For a quick dive choose a trailing fish looking into the school.
    // A specimen explicitly selected by the owner always has priority.
    let score=-Infinity, observer:Animal|undefined;
    for(const a of population()) {
      if(!a.group.visible || !a.genome.plan.pisces)continue;
      const p=a.group.position;
      const facing=Math.cos(a.group.rotation.y);
      const value=p.z - .83*facing*p.x +.68*p.y-.29*Math.abs(p.y-.71);
      if(value>score){score=value;observer=a}
    }
    return observer;
  }
  function dive(animal?:Animal) {
    if(pilot.active) { surface(); return; }
    const fish = animal ?? (tracking?.genome.plan.pisces ? tracking : lookout());
    if(!fish || !fish.genome.plan.pisces || !fish.group.visible)return;
    if(fish!==tracking)follow(fish);
    pilot.board(fish);
    pilot.elevation=-.138;
    camera.clearViewOffset();
    camera.near=.014;
    camera.far=19;
    post.subjectDistance.value=2.8;
    post.occlusionReach.value=.042;
    select(fish,true,false);
  }
  function release() {
    if(!pilot.active)return;
    input.clear();
    if(pilot.manual) pilot.school();
    else pilot.take();
    select(tracking,true,pilot.manual);
  }
  function swimmingEye(dt:number) {
    const g=pilot.target!.group;
    const aspectRatio=aspect();
    const yaw=pilot.heading, pitch=pilot.inclination;
    const h=Math.cos(pitch);
    forward.set(h*Math.cos(yaw),Math.sin(pitch),-h*Math.sin(yaw));
    eye.set(.341,.026,0).multiplyScalar(g.scale.x).applyQuaternion(g.quaternion).add(g.position);
    eye.x=clamp(eye.x,-5.94,5.94);
    eye.z=clamp(eye.z,-2.44,2.44);
    eye.y=clamp(eye.y,-2.45,2.61);
    camera.position.copy(eye);
    camera.lookAt(eye.add(forward));
    if(!reduced.matches)camera.rotateZ(pilot.roll*.29);
    camera.fov=clamp(77-18*(aspectRatio-1),58,89);
    camera.aspect=aspectRatio;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    post.trackedDepth.value=1.1;
    post.macro.value=0;
    lensUniforms.blur.value=frameHeight()*.00125;
    post.maxRadius.value=Math.min(16,frameHeight()*.015);
    zoom+= (target-zoom)*(1-Math.exp(-dt*9));
  }
  let lastAspect = aspect(),
    lastHeight = height();
  function constrain(point: Vector2, mag: number) {
    const edge = (size: number, span: number) => Math.max(0, size - span / (2 * mag));
    const dx = edge(6.38, height() * aspect()),
      dy = edge(3.15, height());
    point.set(clamp(point.x, -dx, dx), clamp(point.y, -dy, dy));
  }
  function track(animal?: Animal) {
    surface();
    if (tracking !== animal || subject) select(animal);
    subject=undefined;
    tracking = animal;
  }
  function reset() {
    track();
    target = 1;
    goal.set(0, 0);
  }
  function magnify(factor: number, x = innerWidth / 2, y = innerHeight / 2) {
    if(pilot.active)return;
    const next = clamp(target * factor, 1, maximum());
    if (next === 1) return reset();
    if(subject && !tracking && (x!==innerWidth/2||y!==innerHeight/2))track();
    const shift = (height() * (1 / target - 1 / next)) / innerHeight;
    if (!tracking) goal.set(goal.x + (x - innerWidth / 2) * shift, goal.y - (y - innerHeight / 2) * shift);
    target = next;
    constrain(goal, target);
  }
  function pick(x: number, y: number) {
    let best = Infinity,
      hit: Animal | undefined;
    for (const a of population()) {
      if (!a.group.visible) continue;
      const p = a.group.position;
      screen.copy(p).project(camera);
      const r = ((((a.group.scale.x * front) / (distance - p.z)) * zoom) / height()) * innerHeight;
      const dx = (screen.x + 1) * innerWidth * 0.5 - x,
        dy = (1 - screen.y) * innerHeight * 0.5 - y;
      const score = Math.hypot(dx / Math.max(15, 0.53 * r), dy / Math.max(15, 0.31 * r));
      if (score <= 1 && score < best) {
        best = score;
        hit = a;
      }
    }
    return hit;
  }
  function follow(animal: Animal) {
    track(animal);
    const span = animal.genome.plan.pisces ? Math.max(0.89, 1.18 / aspect()) : 1.54 / Math.min(1, aspect());
    target = clamp(height() / (animal.group.scale.x * span), 1.2, maximum());
  }
  function tap(x: number, y: number) {
    const animal = pick(x, y);
    if (animal && animal !== tracking) return follow(animal);
    if (tracking) return reset();
    track();
    const scale = height() / zoom / innerHeight;
    goal.set(centre.x + (x - innerWidth / 2) * scale, centre.y - (y - innerHeight / 2) * scale);
    target = clamp(Math.max(height() / 2.4, zoom * 1.85), 1, maximum());
    constrain(goal, target);
  }
  const fingers = new Map<number, Vector2>();
  let start: Vector2 | undefined;
  const pinch = () => {
    const [a, b] = fingers.values();
    return Math.max(1, a.distanceTo(b));
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, new Vector2(e.clientX, e.clientY));
    start = fingers.size === 1 ? new Vector2(e.clientX, e.clientY) : undefined;
  };
  canvas.onpointermove = (e) => {
    const last = fingers.get(e.pointerId);
    const x = e.clientX,
      y = e.clientY;
    if (!last) {
      canvas.style.cursor = pick(x, y) ? 'pointer' : zoom > 1.01 ? 'grab' : 'zoom-in';
      return;
    }
    if (fingers.size === 2) {
      const distance = pinch();
      last.set(x, y);
      const [a, b] = fingers.values();
      magnify(pinch() / distance, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (fingers.size === 1 && (!start || Math.hypot(x - start.x, y - start.y) > 5)) {
      start = undefined;
      track();
      const scale = height() / target / innerHeight;
      goal.x -= (x - last.x) * scale;
      goal.y += (y - last.y) * scale;
      constrain(goal, target);
      last.set(x, y);
    }
  };
  canvas.onpointerup = (e) => {
    fingers.delete(e.pointerId);
    if (start) tap(e.clientX, e.clientY);
    start = undefined;
  };
  canvas.onpointercancel = (e) => {
    fingers.delete(e.pointerId);
    start = undefined;
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      magnify(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.012 : 0.0028), -0.52, 0.52)), e.clientX, e.clientY);
    },
    { passive: false }
  );

  camera.position.set(0, 0, distance);
  camera.near = distance - 5;
  camera.far = distance + 6;
  post.subjectDistance.value = distance;
  post.focusStep.value = 0.012;
  post.focusBand.value = 0.002;
  post.focusPoint.value.set(0.5, 0.5);
  return {
    reset,
    follow,
    dive,
    release,
    surface,
    pilot,
    navigate(dt:number) {
      if(!pilot.active)return;
      if(!pilot.target?.group.visible) return reset();
      input.step(dt);
      pilot.step(dt,population());
    },
    magnify,
    examine(x: number, y: number, z: number, span: number, plate?:Plate) {
      track();
      subject=plate;
      if(plate)select(undefined,false,false,plate);
      goal.set(x, y).multiplyScalar(front / (distance - z));
      target = clamp(height() / span, 1, maximum());
      constrain(goal, target);
    },
    get tracking() {
      return tracking;
    },
    get zoom() {
      return zoom;
    },
    update(dt: number) {
      if(pilot.active)return swimmingEye(dt);
      const h = height(),
        k = reduced.matches ? 1 : 1 - Math.exp(-dt * 9);
      if (lastAspect !== aspect()) {
        if (tracking) follow(tracking);
        else if (target > 1) target *= h / lastHeight;
        lastAspect = aspect();
        lastHeight = h;
      }
      target = clamp(target, 1, maximum());
      zoom += (target - zoom) * k;
      if (tracking) {
        const p = tracking.group.position;
        goal.set(p.x, p.y).multiplyScalar(front / (distance - p.z));
      }
      constrain(goal, target);
      centre.lerp(goal, tracking ? 1 - (1 - k) ** 2 : k);
      constrain(centre, zoom);
      const span = h / zoom;
      camera.fov = (2 * Math.atan(span / (2 * front)) * 180) / Math.PI;
      camera.setViewOffset(span * aspect(), span, centre.x, -centre.y, span * aspect(), span);
      const close = clamp((6.36 / span - 1) / 4, 0, 1);
      post.macro.value = close;
      // A tracking point may pass over gaps between the fins.
      if (tracking) {
        const { position, rotation, scale } = tracking.group;
        // The snout can come a third of a body length towards the lens.
        // Follow the nearer eye, but keep the flank sharp as it turns away.
        const eye = tracking.genome.plan.pisces ? 0.067 - 0.335 * Math.min(0, Math.sin(rotation.y)) : 0.035;
        post.trackedDepth.value = distance - position.z - scale.x * eye;
      } else post.trackedDepth.value = 0;
      lensUniforms.blur.value = frameHeight() * 0.001 * (distance / 15) * (2 + close * 180 + Math.max(0, 6.36 / span - 5) * 44);
      post.maxRadius.value = Math.min(30, frameHeight() * 0.026);
      camera.updateMatrixWorld();
    },
  };
}

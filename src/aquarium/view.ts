import { night } from './nature/nocturne';
import { Box3, Group, MathUtils, PerspectiveCamera, Ray, Vector2, Vector3 } from 'three/webgpu';
import { Turntable } from './orbit';
import { closeness, photographer, workingDistance } from './photographer';
import { Glide } from './glide';
import { Pilot, swimInput, type Habitat } from './pilot';
import { plates, type Plate } from './plates';
import type { Target } from './grazers/walk';
import type { Genome } from '../genome/genome';
import { lensUniforms } from '../render/lens';
import { frameHeight, post, widest } from '../render/pipeline';

export interface Animal {
  group: Group;
  genome: Genome;
  kind?: number | import('./anatomy').Tetra;
  specimen?: import('./species').Species;
}

const clamp = MathUtils.clamp;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
/** From the middle of the tank: up to the rim of its front pane, down to its foot, and where its lamp hangs (`pendant`, aquarium/room.ts). */
const RIM = 3.05, FOOT = 3.2, LAMP = { bottom: 4.4, back: -0.79, top: 4.53, front: 0.72 };

export function viewfinder(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  population: () => Animal[],
  select: (target?: Animal, inside?: boolean, manual?: boolean, plate?: Plate) => void,
  habitat: Habitat,
  distance = 15,
  grazers: () => Target[] = () => [],
  /** Where a tall screen, which cannot hold the whole tank, looks first. */
  look = 0
) {
  /** The front pane, and how far the lens stands from it to see the whole tank. */
  const pane = 2.5, front = distance - pane;
  const aspect = () => innerWidth / innerHeight;
  const height = () => Math.max(6.36, 12.78 / aspect());
  const centre = new Vector2(),
    goal = centre.clone(),
    screen = new Vector3();
  let zoom = 1,
    target = zoom;
  /** Seconds since a tall screen began to come closer (`enter`), while it does. */
  let entering: number | undefined;
  let seen: Animal | undefined;
  let tracking: Animal | undefined, subject: Plate | undefined, moving: Target | undefined;
  const maximum = () => height() / 0.365;
  /** How far the picture is raised, in heights of the screen: where it is going, and where it is. */
  let lift = 0, lifted: number | undefined;
  /** The same, in units on the pane when the whole tank is seen. */
  const raised = () => (lifted ?? 0) * height();
  const pilot = new Pilot(habitat);
  const orbit = new Turntable();
  const photo = photographer(population, habitat, () => reduced.matches);
  /** Depth of what the picture is of. The lens walks to it only while the owner zooms. */
  let depth = 0,
    span = height() / zoom;
  /** The point of the world held under the pointer or the fingers during a zoom, and where in the picture. */
  let stirring = 0;
  let hold: { at: Vector3; x: number; y: number } | undefined;
  const across = (x: number) => (x / innerWidth) * 2 - 1,
    upward = (y: number) => 1 - (y / innerHeight) * 2;
  /** The plane on which `span` is measured: the pane for the whole tank, the subject once close. */
  const plane = () => pane + (depth - pane) * closeness(span);
  /** The point at depth `z` under a point of the picture. */
  function under(x: number, y: number, z: number) {
    const ray = new Vector3(across(x), upward(y), 0.5).unproject(camera).sub(camera.position);
    return ray.multiplyScalar((z - camera.position.z) / ray.z).add(camera.position);
  }
  /** What the owner points at from the front: the animal there, else the stone behind it. */
  function aimed(x: number, y: number) {
    const animal = pick(x, y);
    return animal ? { place: animal.group.position, known: true } : photo.at(camera, across(x), upward(y));
  }
  function pivoting() {
    const near = closeness(span), z = depth * near;
    orbit.start(camera.position.z - z, centre.x, centre.y, z, zoom, plane() - z, front);
  }
  let bookmark: { animal?: Animal; plate?: Plate; moving?: Target } | undefined;
  const mode = () => (pilot.free ? 'free' : pilot.active ? 'pov' : orbit.active ? 'orbit' : 'front');
  const forward = new Vector3(),
    eye = new Vector3();
  /** What carries the lens inside the tank, along x, y and z. It takes the shoves a fish gets from its neighbours, and the edge off a wall. */
  const mount = [new Glide(), new Glide(), new Glide()];
  let mounted = false;
  const input = swimInput(canvas, pilot, (manual) => select(tracking, true, manual));
  function aboard() {
    photo.rest();
    hold = undefined;
    fingers.clear();
    start = undefined;
    mounted = false;
    camera.near = 0.014;
    camera.far = 19;
    post.subjectDistance.value = 2.8;
    post.occlusionReach.value = 0.042;
    select(tracking, true, pilot.manual);
  }
  function explore() {
    if (pilot.free) return;
    const origin = new Vector3(0, 0.17, 2.29);
    let yaw = Math.PI / 2,
      pitch = -0.104;
    if (pilot.active || orbit.active) {
      camera.getWorldDirection(forward);
      const box = new Box3(new Vector3(-5.8, -2.2, -2.29), new Vector3(5.8, 2.44, 2.29));
      const from = pilot.active ? camera.position : new Ray(camera.position, forward).intersectBox(box, new Vector3());
      if (from && from.y > habitat.bed(from.x, from.z) + 0.094 && habitat.gap(from.x, from.y, from.z, 0.09) > 0.084) {
        origin.copy(from);
        yaw = Math.atan2(-forward.z, forward.x);
        pitch = Math.asin(clamp(forward.y, -1, 1));
      }
    }
    input.clear();
    bookmark = { animal: tracking, plate: subject, moving };
    moving = undefined;
    tracking = undefined;
    subject = undefined;
    pilot.explore(origin, yaw, pitch);
    aboard();
  }
  function rotate() {
    surface();
    if (orbit.active) return;
    pivoting();
    if (tracking) orbit.focus(tracking.group.position, target);
    subject = undefined;
    canvas.style.cursor = 'grab';
    select(tracking);
  }
  function flatten() {
    if (!orbit.active) return;
    orbit.active = false;
    camera.position.set(0, 0, distance);
    camera.rotation.set(0, 0, 0);
    camera.near = distance - 5;
    camera.far = distance + 6;
    post.subjectDistance.value = distance;
    post.occlusionReach.value = 0.18 / distance;
    canvas.style.cursor = '';
    select(tracking);
  }
  function surface() {
    if (!pilot.active) return;
    input.clear();
    if (pilot.free && bookmark) {
      tracking = bookmark.animal?.group.visible ? bookmark.animal : undefined;
      moving = bookmark.moving && grazers().includes(bookmark.moving) ? bookmark.moving : undefined;
      subject = bookmark.moving && !moving ? undefined : bookmark.plate;
      bookmark = undefined;
    }
    pilot.board();
    camera.position.set(0, 0, distance);
    camera.rotation.set(0, 0, 0);
    camera.near = distance - 5;
    camera.far = distance + 6;
    post.subjectDistance.value = distance;
    post.occlusionReach.value = 0.18 / distance;
    select(tracking, false, false, subject);
  }
  function lookout() {
    // For a quick dive choose a trailing fish looking into the school.
    // A specimen explicitly selected by the owner always has priority.
    let score = -Infinity,
      observer: Animal | undefined;
    for (const a of population()) {
      if (!a.group.visible || !a.genome.plan.pisces) continue;
      const p = a.group.position;
      const facing = Math.cos(a.group.rotation.y);
      const value = p.z - 0.83 * facing * p.x + 0.68 * p.y - 0.29 * Math.abs(p.y - 0.71);
      if (value > score) {
        score = value;
        observer = a;
      }
    }
    return observer;
  }
  function dive(animal?: Animal) {
    if (pilot.active) {
      surface();
      return;
    }
    const fish = animal ?? (tracking?.genome.plan.pisces ? tracking : lookout());
    if (!fish || !fish.genome.plan.pisces || !fish.group.visible) return;
    if (fish !== tracking) follow(fish);
    pilot.board(fish);
    aboard();
  }
  function release() {
    if (!pilot.active || pilot.free) return;
    input.clear();
    if (pilot.manual) pilot.school();
    else pilot.take();
    select(tracking, true, pilot.manual);
  }
  function swimmingEye(dt: number) {
    pilot.watch(dt, population());
    const g = pilot.target?.group;
    const aspectRatio = aspect();
    const yaw = pilot.heading,
      pitch = pilot.inclination;
    const h = Math.cos(pitch);
    forward.set(h * Math.cos(yaw), Math.sin(pitch), -h * Math.sin(yaw));
    if (g) {
      const c = Math.cos(pilot.pitch);
      eye
        .set(c * Math.cos(pilot.yaw), Math.sin(pilot.pitch) + 0.054, -c * Math.sin(pilot.yaw))
        .multiplyScalar(g.scale.x * 0.31)
        .add(g.position);
    } else eye.copy(pilot.position);
    eye.x = clamp(eye.x, -5.94, 5.94);
    eye.z = clamp(eye.z, -2.44, 2.44);
    eye.y = clamp(eye.y, -2.45, 2.61);
    const pace = pilot.manual ? 40 : 18;
    mount.forEach((m, i) => {
      const goal = eye.getComponent(i);
      if (mounted) m.step(goal, dt, pace);
      else m.set(goal);
      eye.setComponent(i, m.value);
    });
    mounted = true;
    camera.position.copy(eye);
    camera.lookAt(eye.add(forward));
    const field = clamp(73 - 16 * (aspectRatio - 1), 54, 84);
    camera.fov = (2 * Math.atan(Math.tan((Math.PI * field) / 360) / pilot.lens) * 180) / Math.PI;
    camera.aspect = aspectRatio;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    post.trackedDepth.value = pilot.free ? 0 : 1.1;
    post.macro.value = 0;
    lensUniforms.blur.value = frameHeight() * 0.00125;
    post.maxRadius.value = Math.min(widest(16), frameHeight() * 0.015);
    zoom += (target - zoom) * (1 - Math.exp(-dt * 9));
  }
  let lastAspect = aspect(),
    lastHeight = height();
  function constrain(point: Vector2, mag: number) {
    const edge = (size: number, span: number) => size - span / (2 * mag);
    const dx = Math.max(0, edge(6.38, height() * aspect())),
      dy = edge(3.15, height()),
      low = raised() / mag;
    point.set(clamp(point.x, -dx, dx), clamp(point.y, Math.min(-low, -dy - Math.max(low, 0)), Math.max(-low, dy + Math.max(-low, 0))));
  }
  /**
   * A wide screen holds the whole tank, but the sheet leaves a window in it that begins and ends higher: the tank stands in the
   * window, not on the screen. Where the lamp fits over it, above the big buttons (`tabs` pixels), it is in the picture with the
   * tank. Where it does not, it is out of it: the edge of the window never cuts it in two.
   */
  function stand({ top, bottom }: { top: number; bottom: number }, tabs: number) {
    const unit = innerHeight / height(), middle = innerHeight / 2, floor = bottom - tabs;
    // The lamp hangs behind the pane, and is seen the smaller for it.
    const smaller = (z: number) => front / (distance - z), lamp = LAMP.top * smaller(LAMP.front);
    if (aspect() < 1 || top < 8) lift = 0;
    else if (floor - top > (lamp + FOOT) * unit + 24) lift = middle - ((lamp - FOOT) / 2) * unit - (top + floor) / 2;
    else {
      const out = (middle - top + 4) / smaller(LAMP.back) - LAMP.bottom * unit;
      lift = clamp(Math.max(middle - (top + bottom) / 2, out), 0, Math.max(0, middle - RIM * unit - top - 12));
    }
    lift /= innerHeight;
    lifted ??= lift;
  }
  function track(animal?: Animal) {
    surface();
    moving = undefined;
    if (tracking !== animal || subject) select(animal);
    hold = undefined;
    subject = undefined;
    tracking = animal;
  }
  function reset() {
    track();
    if (orbit.active) {
      const aim = orbit.centre;
      centre.set(aim.x, aim.y);
      depth = aim.z;
      zoom = Math.min(zoom, 4.1);
      constrain(centre, zoom);
    }
    flatten();
    target = 1;
    goal.set(0, 0);
  }
  function magnify(factor: number, x = innerWidth / 2, y = innerHeight / 2) {
    if (pilot.active) return pilot.magnify(factor);
    photo.compose(across(x), upward(y));
    if (orbit.active) return orbit.magnify(factor, x, y, !!tracking || !!moving);
    const next = clamp(target * factor, 1, maximum());
    if (next === 1) return reset();
    if (subject && !tracking && (x !== innerWidth / 2 || y !== innerHeight / 2)) track();
    // Hold what is under the pointer where it is, at its own depth.
    if (!tracking) hold = { at: under(x, y, aimed(x, y).place.z), x: across(x), y: upward(y) };
    target = next;
    stirring = 0.4;
  }
  function pick(x: number, y: number) {
    let best = Infinity,
      hit: Animal | undefined;
    for (const a of population()) {
      if (!a.group.visible) continue;
      const p = a.group.position;
      screen.copy(p).project(camera);
      if (screen.z > 1 || screen.z < -1) continue;
      const r = (a.group.scale.x * innerHeight) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(p));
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
  function grazerAt(x: number, y: number) {
    let score = Infinity,
      hit: Target | undefined;
    for (const o of grazers()) {
      screen.copy(o.position).project(camera);
      if (screen.z > 1 || screen.z < -1) continue;
      const r =
        (o.length * innerHeight) / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.distanceTo(o.position));
      const delta =
        Math.hypot((screen.x + 1) * innerWidth * 0.5 - x, (1 - screen.y) * innerHeight * 0.5 - y) / Math.max(11, 0.51 * r);
      if (delta <= 1 && delta < score) {
        score = delta;
        hit = o;
      }
    }
    return hit;
  }
  function inspect(o: Target) {
    track();
    if (!orbit.active) pivoting();
    const p = o.position;
    const tall = o.span * Math.max(1, (o.kind === 'shrimp' ? 1.432 : 1.16) / aspect());
    orbit.station(p.x, p.y, p.z, o.yaw, o.pitch, height() / tall);
    moving = o;
    subject = plates.find((p) => p.micro === o.kind);
    select(undefined, false, false, subject);
  }
  function follow(animal: Animal) {
    track(animal);
    const study=animal.specimen;
    const tall = study ? Math.max(1.02, (study.form.upper[6]-study.form.lower[6]+study.fins[2]+study.fins[4])*.00152,
      (study.id==='sword'?1.75:1.31)/aspect()) : night && typeof animal.kind==='string'
      ? Math.max(animal.kind==='cardinal'?1.26:1.06,1.69/aspect())
      : animal.genome.plan.pisces ? Math.max(.89,1.18/aspect()) : 1.54/Math.min(1,aspect());
    target = clamp(height() / (animal.group.scale.x * tall), 1.2, maximum());
    if (orbit.active) orbit.focus(animal.group.position, target);
  }
  function tap(x: number, y: number) {
    const animal = pick(x, y);
    if (animal && animal !== tracking) return follow(animal);
    const small = grazerAt(x, y);
    if (small && small !== moving) return inspect(small);
    if (tracking || moving) return reset();
    track();
    if (orbit.active) return magnify(1.8, x, y);
    const found = aimed(x, y), place = under(x, y, found.place.z);
    photo.aim(place, found.known);
    goal.set(place.x, place.y);
    depth = place.z;
    target = clamp(Math.max(height() / 2.4, zoom * 1.85), 1, maximum());
    constrain(goal, target);
  }
  const fingers = new Map<number, Vector2>();
  let start: Vector2 | undefined;
  let waking = false;
  let panning = false;
  /** Two fingers on the glass, and whether they have begun to part or close: until then they only carry the picture. */
  let spread = 0, parting = false;
  const pinch = () => {
    const [a, b] = fingers.values();
    return Math.max(1, a.distanceTo(b));
  };
  canvas.onpointerdown = (e) => {
    entering = undefined;
    panning = e.button !== 0 || e.shiftKey || e.altKey;
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, new Vector2(e.clientX, e.clientY));
    start = fingers.size === 1 && !panning ? new Vector2(e.clientX, e.clientY) : undefined;
    spread = 0;
    parting = false;
  };
  canvas.onpointermove = (e) => {
    const last = fingers.get(e.pointerId);
    const x = e.clientX,
      y = e.clientY;
    if (!last) {
      canvas.style.cursor = pick(x, y) || grazerAt(x, y) ? 'pointer' : orbit.active || zoom > 1.01 ? 'grab' : 'zoom-in';
      return;
    }
    if (fingers.size === 2) {
      const [a, b] = fingers.values(), distance = pinch();
      const dx = (x - last.x) / 2, dy = (y - last.y) / 2;
      last.set(x, y);
      const middle = [(a.x + b.x) / 2, (a.y + b.y) / 2] as const, factor = pinch() / distance;
      spread += Math.log(factor);
      parting ||= Math.abs(spread) > 0.08;
      if (pilot.active) return magnify(factor);
      // The whole tank fills the window, and there is nowhere to carry it: from here on it is seen from any side.
      if (!orbit.active && !tracking && target <= 1.01 && !parting && Math.hypot(dx, dy) > 0) rotate();
      if (orbit.active) {
        // An animal that is followed goes on being followed while the fingers only part or close.
        if ((tracking || moving) && !parting && Math.hypot(dx, dy) > 1.5) track();
        if (!tracking && !moving) orbit.pan(dx, dy);
        if (parting) magnify(factor, ...middle);
        return;
      }
      if (tracking && !parting && Math.hypot(dx, dy) > 1.5) track();
      if (tracking) return magnify(factor, ...middle);
      // What was under the fingers when they came down stays under them.
      if (!hold) hold = { at: under(middle[0] - dx, middle[1] - dy, aimed(middle[0] - dx, middle[1] - dy).place.z), x: 0, y: 0 };
      hold.x = across(middle[0]);
      hold.y = upward(middle[1]);
      photo.compose(hold.x, hold.y);
      if (!parting) return;
      target = clamp(target * factor, 1, maximum());
      stirring = 0.4;
    } else if (fingers.size === 1 && (!start || Math.hypot(x - start.x, y - start.y) > 5)) {
      if (start) {
        const deadZone = 5 / Math.hypot(x - start.x, y - start.y);
        last.set(start.x + (x - start.x) * deadZone, start.y + (y - start.y) * deadZone);
      }
      start = undefined;
      if (!orbit.active && !tracking && target <= 1.01 && !panning) rotate();
      if (orbit.active) {
        if (panning) {
          if (tracking || moving) track();
          orbit.pan(x - last.x, y - last.y);
        } else orbit.rotate(x - last.x, y - last.y);
        canvas.style.cursor = 'grabbing';
        last.set(x, y);
        return;
      }
      track();
      const scale = height() / target / innerHeight;
      goal.x -= (x - last.x) * scale;
      goal.y += (y - last.y) * scale;
      constrain(goal, target);
      photo.compose();
      last.set(x, y);
    }
  };
  canvas.onpointerup = (e) => {
    if (orbit.active) canvas.style.cursor = 'grab';
    fingers.delete(e.pointerId);
    if (start && !waking) tap(e.clientX, e.clientY);
    start = undefined;
    waking = false;
  };
  canvas.onpointercancel = (e) => {
    fingers.delete(e.pointerId);
    start = undefined;
    waking = false;
  };
  canvas.onlostpointercapture = canvas.onpointercancel;
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      entering = undefined;
      magnify(
        Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.012 : 0.0028), -0.52, 0.52)),
        e.clientX,
        e.clientY
      );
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
    /** Whether there is a fish to ride: not every tank has one. */
    rides: () => !!lookout(),
    rotate,
    explore,
    get mode() {
      return mode();
    },
    release,
    surface,
    pilot,
    navigate(dt: number) {
      if (!pilot.active) return;
      if (!pilot.free && !pilot.target?.group.visible) return reset();
      pilot.step(dt, population());
    },
    magnify,
    inspect,
    stand,
    /** A tall screen opens on the whole tank, small, as the loader drew it. Then it comes as near as its height allows. */
    enter() {
      if (aspect() >= 1 || !this.home) return;
      target = height() / 6.8;
      goal.set(look, 0);
      entering = 0;
    },
    /** The next tap only brings the controls back. A drag still moves the camera. */
    wake() {
      waking = true;
    },
    /** The whole tank from the front, with nothing selected. */
    get home() {
      return mode() === 'front' && !tracking && !moving && target <= 1.01;
    },
    get moving() {
      return moving;
    },
    examine(x: number, y: number, z: number, span: number, plate?: Plate) {
      track();
      if (plate?.angle) {
        if (!orbit.active) pivoting();
        orbit.station(x, y, z, ...plate.angle, height() / span);
        photo.aim(new Vector3(x, y, z));
        subject = plate;
        select(undefined, false, false, plate);
        return;
      }
      flatten();
      subject = plate;
      if (plate) select(undefined, false, false, plate);
      goal.set(x, y - raised() / clamp(height() / span, 1, maximum()));
      depth = z;
      photo.aim(new Vector3(x, y, z));
      target = clamp(height() / span, 1, maximum());
      constrain(goal, target);
    },
    get tracking() {
      return tracking;
    },
    get zoom() {
      return zoom;
    },
    /** Height of the picture at the subject, in units of 10 cm. */
    get span() {
      return orbit.active ? orbit.span : span;
    },
    /** Focal length and f-number, focus distance and the sharp zone round it. */
    get optics() {
      return photo.optics;
    },
    update(dt: number) {
      // The fish on screen may be taken out of the tank. Then the tank is what is left to see.
      if (tracking?.group.visible) seen = tracking;
      else if (tracking && seen === tracking) reset();
      if (pilot.active) return swimmingEye(dt);
      if (orbit.active) {
        // Once the animal fills the view, ease towards the feeding end.
        // A manual pan still releases the lock for inspecting the tail.
        const h = height();
        if (moving) {
          const ratio = orbit.magnification * moving.length / h;
          screen.copy(moving.position).lerp(moving.head, MathUtils.smoothstep(ratio, 1.02, moving.kind === 'shrimp' ? 2.4 : 1.59));
        }
        zoom = orbit.update(camera, dt, h, reduced.matches, moving ? screen : tracking?.group.position);
        photo.shoot({ camera, span: orbit.span, tracking, moving }, dt);
        return;
      }
      if (entering !== undefined && ((entering += dt) > 6 || Math.abs(zoom / target - 1) < 2e-3)) entering = undefined;
      const h = height(),
        // It sets off slowly: nobody has asked it to move.
        k = reduced.matches ? 1 : 1 - Math.exp(-dt * (entering === undefined ? 9 : 3.6 * Math.min(1, entering / 1.1)));
      if (lifted !== undefined) lifted += (lift - lifted) * k;
      if (lastAspect !== aspect()) {
        if (tracking) follow(tracking);
        else if (target > 1) target *= h / lastHeight;
        lastAspect = aspect();
        lastHeight = h;
      }
      target = clamp(target, 1, maximum());
      const was = zoom;
      zoom += (target - zoom) * k;
      span = h / zoom;
      // The lens walks towards its subject while the owner zooms, and stays put otherwise.
      const near = tracking?.group.position.z ?? (hold || !photo.place ? undefined : photo.place.z) ?? hold?.at.z ?? depth;
      const pace = tracking ? k : 1 - Math.exp(-6 * Math.abs(Math.log(zoom / was)) - (stirring > 0 ? 2.5 * dt : 0));
      stirring -= dt;
      depth += (near - depth) * pace;
      const flat = plane();
      const stand = clamp(flat + workingDistance(span, front), pane + 0.9, distance);
      const tall = span / (stand - flat);
      if (tracking) goal.set(tracking.group.position.x, tracking.group.position.y - raised() / zoom);
      if (hold && !tracking) {
        const reach = 0.5 * tall * (stand - hold.at.z);
        centre.set(hold.at.x - hold.x * reach * aspect(), hold.at.y - hold.y * reach);
        constrain(centre, zoom);
        goal.copy(centre);
        if (fingers.size < 2 && Math.abs(zoom / target - 1) < 1e-4) hold = undefined;
      } else {
        constrain(goal, target);
        centre.lerp(goal, tracking ? 1 - (1 - k) ** 2 : k);
        constrain(centre, zoom);
      }
      camera.position.set(centre.x, centre.y, stand);
      camera.near = Math.max(0.12, stand - 5);
      camera.far = stand + 6;
      camera.aspect = aspect();
      camera.fov = (2 * Math.atan(tall / 2) * 180) / Math.PI;
      camera.updateProjectionMatrix();
      post.subjectDistance.value = stand - flat;
      post.occlusionReach.value = 0.18 / (stand - flat);
      photo.shoot({ camera, span, tracking }, dt);
      camera.updateMatrixWorld();
    },
  };
}

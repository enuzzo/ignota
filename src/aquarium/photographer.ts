import { MathUtils, Vector2, Vector3, type PerspectiveCamera } from 'three/webgpu';
import { SENSOR_LONG, SENSOR_SHORT, lensUniforms } from '../render/lens';
import { frameHeight, post, widest } from '../render/pipeline';
import type { Target } from './grazers/walk';
import type { Animal } from './view';

const { abs, exp, log, max, min, sqrt, tan } = Math;
const { clamp, lerp } = MathUtils;
const ease = (a: number, b: number, x: number) => MathUtils.smoothstep(x, a, b);

/** A cardinal tetra of 3.6 cm is 0.36 units long, so one unit is 10 cm. */
const UNIT_MM = 100;
/** The tank, half its size. */
const TANK = new Vector3(6, 2.7, 2.5);
/** Room for the barrel of the lens in front of the pane. */
const CLEAR = 0.9;
/** Height of the frame that holds the whole tank. */
export const WHOLE = 6.36;
/** The lens that ends up against the glass (mm). */
const MACRO = 105;
/** The aperture ring. */
const WIDEST = 2.8, SMALLEST = 32;
/** Sharp: a point grows to a disc of this radius at most, in pixels of a frame 800 high. */
const SHARP = 1;

/** Magnification of a frame `span` units high on a 24 mm sensor. */
const magnification = (span: number) => SENSOR_SHORT / (span * UNIT_MM);
/** How far in the frame has come: 0 the whole tank, 1 part of it. */
export const closeness = (span: number) => ease(0, 1, log(WHOLE / span) / log(2.4));

/**
 * Where to stand for a frame `span` units high. The whole tank is seen from `home`; from there the
 * photographer walks up to the glass while the lens turns into a 105 mm macro. Standing at
 * f (1 + 1 / m) from the subject is the lens equation, not a taste.
 */
export function workingDistance(span: number, home: number): number {
  const far = (home * UNIT_MM) / (1 + 1 / magnification(WHOLE));
  const t = ease(0, 1, log(WHOLE / span) / log(WHOLE / 0.6));
  const focal = exp(lerp(log(far), log(MACRO), t));
  return min(home, (focal * (1 + 1 / magnification(min(span, WHOLE)))) / UNIT_MM);
}

/** The nearest one can stand to `p`, looking along `back` (from the subject to the lens), glass included. */
export function clearance(p: Vector3, back: Vector3): number {
  let way = Infinity;
  for (const k of ['x', 'y', 'z'] as const) if (abs(back[k]) > 1e-4) way = min(way, (TANK[k] - Math.sign(back[k]) * p[k]) / abs(back[k]));
  return max(0, way) + CLEAR;
}

/** What the lens is on: an animal, a small one that walks, or a place among plants and stone. */
type Subject = { animal: Animal } | { walker: Target } | { place: Vector3; known: boolean };

export interface Frame {
  camera: PerspectiveCamera;
  /** Height of the picture at the subject. */
  span: number;
  tracking?: Animal;
  moving?: Target;
}

export interface Optics {
  focal: number;
  stop: number;
  focus: number;
  near: number;
  far: number;
  /** What the lens is on, and where it stands in the picture (-1..1). */
  subject: 'animal' | 'walker' | 'place';
  x: number;
  y: number;
}

/**
 * Sets focus and aperture as a photographer does: decide what the picture is of, see how deep it
 * is, stop down enough to hold it, and open up when one subject deserves to stand alone. Focal
 * length, f-number and focus distance are real, and the blur is what they give.
 */
export function photographer(
  population: () => Animal[],
  solid: { bed(x: number, z: number): number; gap(x: number, y: number, z: number, r: number): number },
  still: () => boolean
) {
  /** Point of the picture that matters, -1..1, y up. */
  const point = new Vector2();
  /** Where in the picture the place in focus was found. */
  const mark = new Vector2();
  const optics: Optics = { focal: 50, stop: 11, focus: 15, near: 0, far: 100, subject: 'place', x: 0, y: 0 };
  let subject: Subject | undefined;
  /** Seconds left in which the owner is still composing. */
  let composing = 1, busy = 1;
  let shift = 0, drift = 0, last = 0;
  let middle = 0, spread = 1, met = false;
  let stop = log(11), turning = 0, mix = 0;
  const p = new Vector3(), axis = new Vector3(), ahead = new Vector3(), origin = new Vector3(), ray = new Vector3();

  const depthOf = (camera: PerspectiveCamera, q: Vector3) => -p.copy(q).applyMatrix4(camera.matrixWorldInverse).z;
  const present = (a: Animal) => a.group.visible && !(a as { absent?: boolean }).absent;

  /** The first solid thing along the line of sight. Leaves are not in the grid: the autofocus finds those. */
  function sight(camera: PerspectiveCamera, x = point.x, y = point.y): { place: Vector3; known: boolean } {
    origin.copy(camera.position);
    ray.set(x, y, 0.5).unproject(camera).sub(origin).normalize();
    let from = 0, to = Infinity;
    for (const k of ['x', 'y', 'z'] as const) {
      if (abs(ray[k]) < 1e-6) continue;
      const a = (-TANK[k] - origin[k]) / ray[k], b = (TANK[k] - origin[k]) / ray[k];
      from = max(from, min(a, b));
      to = min(to, max(a, b));
    }
    for (let t = from; t < to; ) {
      p.copy(origin).addScaledVector(ray, t);
      const free = min(solid.gap(p.x, p.y, p.z, 0.3), p.y - solid.bed(p.x, p.z) + 0.03);
      if (free < 0.07) return { place: p.clone(), known: true };
      t += max(0.05, free * 0.8);
    }
    return { place: new Vector3().copy(origin).addScaledVector(ray, to > from ? (from + to) / 2 : 15), known: false };
  }

  /** How much an animal is what the owner looks at: near the point that matters, and inside the frame. */
  function claim(camera: PerspectiveCamera, a: Animal, reach: number): number {
    p.copy(a.group.position).project(camera);
    if (abs(p.x) > 1.02 || abs(p.y) > 1.02 || abs(p.z) > 1) return 0;
    const dx = (p.x - point.x) * camera.aspect * 0.5, dy = (p.y - point.y) * 0.5;
    return exp(-(dx * dx + dy * dy) / (2 * reach * reach));
  }

  /**
   * What stands beside the point when the point itself is open water: a trunk next to it, a roof below it.
   * The first ring that meets stone may only brush it, so one more ring is read, and the nearest stone holds the eye.
   */
  function beside(camera: PerspectiveCamera, open: { place: Vector3; known: boolean }) {
    let best = open, depth = Infinity;
    for (let ring = 1, last = 6; ring <= last; ring++)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI, x = point.x + (0.3 * ring * Math.cos(a)) / max(1, camera.aspect), y = point.y + 0.3 * ring * Math.sin(a);
        if (abs(x) > 0.94 || abs(y) > 0.94) continue;
        const found = sight(camera, x, y);
        if (!found.known) continue;
        last = min(last, ring + 1);
        const d = depthOf(camera, found.place);
        if (d < depth) (best = found), (depth = d), mark.set(x, y);
      }
    return best;
  }

  /**
   * On an edge the line of sight only brushes the far crest: the grid knows stone to about a centimetre,
   * a fifth of a close picture. The eye rests a little way in, on what fills the frame.
   */
  function inward(camera: PerspectiveCamera, span: number, edge: { place: Vector3; known: boolean }) {
    const out = max(0.1, 0.26 / span), w = 1 / max(1, camera.aspect);
    for (const [dx, dy] of [[0, 1], [w, 0], [-w, 0], [0, -1]]) {
      if (sight(camera, point.x + dx * out, point.y + dy * out).known) continue;
      const x = point.x - dx * out * 1.5, y = point.y - dy * out * 1.5;
      if (abs(x) > 0.94 || abs(y) > 0.94) continue;
      const found = sight(camera, x, y);
      if (found.known && depthOf(camera, found.place) < depthOf(camera, edge.place)) return mark.set(x, y), found;
    }
    return edge;
  }

  function choose(camera: PerspectiveCamera, span: number): Subject {
    const place = sight(camera);
    mark.copy(point);
    // Stone under the point asks for a fish right there. Open water takes the nearest animal.
    let best = place.known ? 0.45 : composing > 0 ? 0.004 : 0, hit: Animal | undefined;
    for (const a of population()) {
      if (!present(a)) continue;
      const size = a.group.scale.x / span;
      const w = claim(camera, a, 0.13 + 0.3 * size) * (subject && 'animal' in subject && subject.animal === a ? 1.25 : 1);
      if (w > best) (best = w), (hit = a);
    }
    return hit ? { animal: hit } : place.known ? inward(camera, span, place) : beside(camera, place);
  }

  const same = (a?: Subject, b?: Subject) =>
    !!a && !!b && (('animal' in a && 'animal' in b && a.animal === b.animal) || ('walker' in a && 'walker' in b && a.walker === b.walker) || ('place' in a && 'place' in b));

  function lost(camera: PerspectiveCamera) {
    if (!subject) return true;
    if ('animal' in subject) return !present(subject.animal) || claim(camera, subject.animal, 9) === 0;
    if ('walker' in subject) return true;
    // Nothing there but water: whoever swims in becomes the subject.
    return !subject.known && population().some((a) => present(a) && claim(camera, a, 0.2) > 0.4);
  }

  return {
    optics,
    /** The owner is composing: `x`, `y` is where in the picture (-1..1), the middle if left out. */
    compose(x = 0, y = 0) {
      point.set(clamp(x, -1, 1), clamp(y, -1, 1));
      composing = 0.35;
    },
    /** A place chosen by name or by a tap. */
    aim(place: Vector3, known = true) {
      point.set(0, 0);
      mark.set(0, 0);
      subject = { place, known };
      composing = 0;
    },
    /** What lies under a point of the picture, in the world. */
    at(camera: PerspectiveCamera, x: number, y: number) {
      return sight(camera, x, y);
    },
    /** Where the subject stands. */
    get place(): Vector3 | undefined {
      return subject && ('animal' in subject ? subject.animal.group.position : 'walker' in subject ? subject.walker.position : subject.place);
    },
    /** The diver has optics of its own. */
    rest() {
      post.focusNear.value = 0;
      post.focusFar.value = 1e6;
      post.trackedMix.value = 1;
      post.stack.value = 0;
      subject = undefined;
      met = false;
    },
    shoot({ camera, span, tracking, moving }: Frame, dt: number) {
      const cut = still() || !met;
      const settle = (rate: number) => (cut ? 1 : 1 - exp(-dt * rate));
      camera.updateMatrixWorld();
      camera.getWorldDirection(axis);
      // Who. The choice holds until the owner composes again or the animal leaves the picture,
      // so a fish that crosses the frame never takes the focus with it.
      const before = subject;
      if (tracking) subject = { animal: tracking };
      else if (moving) subject = { walker: moving };
      else if (composing > 0 || lost(camera)) subject = choose(camera, span);
      composing -= dt;
      busy += ((composing > 0 ? 1 : 0) - busy) * settle(3);
      const chosen = subject!;

      // The depth of the subject, and how much of it lies nearer and farther than the focus.
      let focus: number, front: number, back: number, length: number;
      if ('place' in chosen) {
        focus = depthOf(camera, chosen.place);
        length = 0.55;
        front = back = (0.24 * span * span) / (span + 0.6);
      } else if ('walker' in chosen) {
        focus = depthOf(camera, chosen.walker.position);
        length = chosen.walker.length;
        front = back = 0.32 * length;
      } else {
        const { group, genome } = chosen.animal;
        const middleOf = depthOf(camera, group.position);
        length = group.scale.x;
        if (genome.plan.pisces) {
          // The near eye, or the flank once it swims away from the lens.
          const toward = -ahead.set(1, 0, 0).applyQuaternion(group.quaternion).dot(axis);
          focus = middleOf - length * (0.067 + 0.335 * max(0, toward));
          const half = 0.5 * length * abs(toward) + 0.06 * length;
          front = max(0.03 * length, focus - middleOf + half);
          back = middleOf + half - focus;
        } else {
          focus = middleOf - length * 0.035;
          front = back = 0.3 * length;
        }
        // Closer than the animal is long, only the eye and the flank beside it are held.
        const whole = ease(0.8, 1.45, span / length);
        front = lerp(min(front, 0.07 * length), front, whole);
        back = lerp(min(back, 0.1 * length), back, whole);
        // Then its neighbours, a body length or two away.
        const near = length * 1.7 * ease(1.7, 5, span / length);
        front = max(front, near);
        back = max(back, near);
      }

      // The company it keeps in this picture: middle and spread of their depths.
      let sum = 0, mean = 0, square = 0;
      for (const a of population()) {
        if (!present(a)) continue;
        const w = claim(camera, a, 0.34);
        if (w < 0.01) continue;
        const d = depthOf(camera, a.group.position);
        sum += w;
        mean += w * d;
        square += w * d * d;
      }
      // The subject itself always counts, so an empty picture has a middle too.
      sum += 0.6;
      mean = (mean + 0.6 * focus) / sum;
      square = (square + 0.6 * focus * focus) / sum;
      const slow = settle(1.3);
      middle += (mean - middle) * slow;
      spread += (sqrt(max(0, square - mean * mean)) - spread) * slow;
      const group = ease(4.5, 11, span / length) * ('place' in chosen ? 0.5 : 1);
      const held = 1.5 * spread + 0.5 * length;
      let a = lerp(focus - front, middle - held, group), b = lerp(focus + back, middle + held, group);
      focus = lerp(focus, middle, group);

      // And the tank round them, more of it the more the picture shows.
      const reach = abs(axis.x) * TANK.x + abs(axis.y) * TANK.y + abs(axis.z) * TANK.z;
      const heart = -p.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse).z;
      const context = ease(1.1, 5, span);
      const first = max(0.3, heart - reach), end = max(first + 0.1, heart + reach);
      a = lerp(a, min(a, first), context);
      b = lerp(b, max(b, end), context);
      a = max(a, focus * 0.2);
      // Shared as a hyperfocal distance shares it: between the ends, nearer to the front.
      focus = lerp(focus, (2 * a * b) / (a + b), ease(0.35, 1, context));

      // A new subject: the focus travels to it, then stays locked on it.
      if (!same(before, chosen)) {
        if (before) shift = last - focus;
        drift = 0;
        composing = min(composing, 0.35);
      } else if (before && 'place' in before && 'place' in chosen && before !== chosen) {
        // From a leaf to the stone behind it: the same travel, however short.
        shift += depthOf(camera, before.place) - depthOf(camera, chosen.place);
      }
      // A hand on the ring: it starts gently, and arrives without overshooting.
      if (cut) shift = drift = 0;
      else {
        const w = 5, v = drift + w * shift, fall = exp(-dt * w);
        drift = (drift - w * v * dt) * fall;
        shift = (shift + v * dt) * fall;
      }
      focus += shift;
      last = focus;

      // The lens.
      const sensor = camera.aspect >= 1 ? SENSOR_SHORT : SENSOR_LONG;
      const image = sensor / (2 * tan((camera.fov * Math.PI) / 360)), s = focus * UNIT_MM;
      const focal = (image * s) / (image + s);
      const pixels = frameHeight(), limit = (SHARP * pixels) / 800;
      /** Radius in pixels of a point at infinity, times the f-number. */
      const cone = ((focal * image) / s) * (pixels / (2 * sensor));
      // The whole tank is held with a stop to spare.
      const wanted = (cone * max((focus - a) / a, (b - focus) / b)) / limit * lerp(1, 2.2, ease(0.6, 1, context));
      const asked = log(clamp(wanted, WIDEST, SMALLEST));
      if (cut) (stop = asked), (turning = 0);
      else {
        // Quicker while the picture is being composed than when a fish merely turns in it.
        const w = lerp(2, 4.5, clamp(busy, 0, 1)), v = turning + w * (stop - asked), fall = exp(-dt * w);
        const off = stop - asked;
        turning = (turning - w * v * dt) * fall;
        stop = asked + (off + v * dt) * fall;
      }
      const n = exp(stop), blur = cone / n, q = limit / blur;
      lensUniforms.blur.value = blur;
      p.copy('animal' in chosen ? chosen.animal.group.position : 'walker' in chosen ? chosen.walker.position : chosen.place).project(camera);
      Object.assign(optics, { subject: 'animal' in chosen ? 'animal' : 'walker' in chosen ? 'walker' : 'place', x: p.x, y: p.y, focal, stop: n, focus, near: focus / (1 + q), far: q < 1 ? focus / (1 - q) : Infinity });

      // Leaves are found by the autofocus, told how far to look. Animals are followed exactly.
      const exact = !('place' in chosen) || context > 0.5;
      mix = clamp(mix + (cut ? 1 : dt * 3.2) * (exact ? 1 : -1), 0, 1);
      post.trackedDepth.value = focus;
      post.trackedMix.value = mix * mix * (3 - 2 * mix);
      const known = 'place' in chosen && chosen.known;
      post.focusNear.value = known ? focus - 0.9 : 0;
      post.focusFar.value = known ? focus + 0.45 : 1e6;
      post.focusPoint.value.set((mark.x + 1) / 2, (1 - mark.y) / 2);
      post.macro.value = clamp((WHOLE / span - 1) / 4, 0, 1);
      post.stack.value = 0;
      post.maxRadius.value = min(widest(38), pixels * 0.034);
      met = true;
    },
  };
}

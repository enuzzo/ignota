import { Color, Quaternion, Vector3 } from 'three/webgpu';
import { oklch } from '../../creature/palette';
import { cushions } from '../../render/terrain';
import type { Tuft } from '../carpet';
import { along } from '../shapes';
import { born, woven } from './born';
import { clamp01, ease, lerp, stone, stoneSkin, TAU, V, wob } from './props';
import type { Seed } from './seed';
import { UP, type Weave } from './weave';
import type { Slices } from '../../slices';

/**
 * A broken bough, for what lives on wood off the ground. It came down in a storm: one end went into the moss, the other
 * is torn and leans on whatever stood there, one stone or the stump of a tree. A log laid across two stones is a thing
 * somebody built.
 */
export interface Bough {
  /** A place on the bark at t along it and angle a round it: 0 the top, positive to the lens. `n` out of the wood, `d` along it. */
  at(t: number, a: number): { p: Vector3; n: Vector3; d: Vector3 };
  draw(w: Weave): Slices<void>;
  /** The moss of its own, to be asked once the floor is laid. */
  tufts(): Tuft[];
}

export interface BoughShape {
  /** Points of its middle line, by rising x. */
  line: Vector3[];
  radius: number;
  /** The end that is off the ground: 0 the first point, 1 the last. */
  up: 0 | 1;
  colour: Color;
  /** The stretch somebody lives on: moss keeps to its far side there, and nothing branches off towards the lens. */
  home: [number, number];
}

export function bough(s: Seed, o: BoughShape): Bough {
  const { line, radius, up } = o, salt = s.u('bough') * 9, high = (t: number) => (up ? t : 1 - t);
  let length = 0;
  for (let i = 0; i < 24; i++) length += along(line, i / 24, new Vector3()).distanceTo(along(line, (i + 1) / 24, new Vector3()));
  const lean = s.u('boughLean') * TAU, bark = o.colour, wood = oklch(0.5, 0.055, 65).lerp(bark, 0.3);

  // Side branches, snapped short; the last is a live end that got away with the leaves gone.
  const limbs = Array.from({ length: 4 }, (_, i) => {
    const h = [0.3, 0.46, 0.63, 0.74][i] + 0.05 * s.s('limb', i), t = up ? h : 1 - h, lived = t > o.home[0] && t < o.home[1];
    return { t, a: lived ? s.range('limbA', -2, -0.7, i) : s.range('limbA', -1.7, 0.9, i), r: radius * s.range('limbR', 0.22, 0.38, i), l: radius * (i === 3 ? s.range('limbL', 4, 6.5, i) : s.range('limbL', 1.3, 3, i)) };
  });

  const c0 = new Vector3(), c1 = new Vector3();
  const frame = (t: number) => {
    const d = along(line, Math.min(1, t + 0.012), new Vector3()).sub(along(line, Math.max(0, t - 0.012), c0)).normalize();
    const y = UP.clone().addScaledVector(d, -d.y).normalize();
    return { c: along(line, t, new Vector3()), d, y, z: new Vector3().crossVectors(d, y) };
  };
  /** Thinner to the torn end, swollen where a side branch leaves. */
  const girth = (t: number) => radius * (1.14 - 0.3 * high(t)) * (1 + 0.07 * Math.sin(t * 7 + salt)) * (1 + limbs.reduce((sum, l) => sum + 0.16 * Math.exp(-(((t - l.t) * length / (radius * 1.1)) ** 2)), 0));
  /** Old bark: long ridges that part and meet, dark between them. */
  const furrow = (a: number, t: number) => ease(0.4, 0.02, Math.abs(Math.sin(a * 4.5 + 1.7 * Math.sin(t * length * 2.3 + salt) + 1.1 * wob(Math.cos(a) * 2, t * length * 2.4 + Math.sin(a), salt))));
  const skin = (t: number, a: number) => girth(t) * (1 + 0.09 * wob(Math.cos(a) * 1.4 + 3, Math.sin(a) * 1.4 + t * length * 1.3, salt) + 0.045 * wob(Math.cos(a) * 4, Math.sin(a) * 4 + t * length * 5, salt + 4) - 0.1 * furrow(a, t));
  const at = (t: number, a: number) => {
    const f = frame(t), n = f.y.multiplyScalar(Math.cos(a)).addScaledVector(f.z, Math.sin(a));
    return { p: f.c.addScaledVector(n, skin(t, a)), n, d: f.d };
  };

  // It tore on a slant, with a long tongue on one side and splinters everywhere.
  const tear = (a: number) => (0.05 + radius * (1.5 * (0.5 + 0.5 * Math.cos(a - lean)) ** 1.7 + 0.42 * Math.abs(Math.sin(a * 3.5 + salt)) ** 0.6 + 0.3 * wob(Math.cos(a) * 5, Math.sin(a) * 5, salt + 7))) / length;
  const torn = (v: number, a: number) => (up ? 1 : -1) * -ease(0.82, 1, high(v)) * tear(a) + v;

  // What it leans on.
  const propT = up ? s.range('propT', 0.83, 0.88) : 1 - s.range('propT', 0.83, 0.88), rests = at(propT, Math.PI), under = rests.p.y + 0.02;
  const kind = under > 0.8 ? 'stump' : under > 0.16 ? s.pick('prop', ['stone', 'stone', 'stump'] as const) : null;
  const rock = { salt: s.u('propSalt') * 9, yaw: s.u('propYaw') * TAU, size: V(0, 0, 0), at: V(0, 0, 0) };
  if (kind === 'stone') {
    const tall = 0.78 * under + 0.09, wide = Math.max(tall, radius * 1.3) * s.range('propW', 1.25, 1.7) * lerp(1, 0.72, ease(0.3, 0.7, under));
    rock.size.set(wide, tall, wide * s.range('propD', 0.7, 0.95));
    // The wood lies on its shoulder, not on its crown: the height of the stone there says how deep it must sit.
    const from = V((up ? -1 : 1) * wide * s.range('propX', 0.15, 0.4), 0, rock.size.z * s.range('propZ', 0.1, 0.35)).applyQuaternion(new Quaternion().setFromAxisAngle(UP, -rock.yaw)), body = stoneSkin(rock.salt), q = V(0, 1, 0);
    for (let i = 0; i < 12; i++) { const k = body(q); q.set(from.x / rock.size.x / k, 0, from.z / rock.size.z / k); q.y = Math.sqrt(Math.max(0.05, 1 - q.x * q.x - q.z * q.z)); q.normalize(); }
    rock.at.set(rests.p.x, under - q.y * body(q) * rock.size.y, rests.p.z).sub(from.applyAxisAngle(UP, rock.yaw).setY(0));
  }
  const R = Math.max(radius * 1.5, 0.2) * s.range('stumpR', 0.95, 1.3), trunk = V(rests.p.x, 0, rests.p.z - 0.5 * R);
  const rim = (q: number) => under + 0.42 * Math.max(0, -Math.sin(q + 0.5 * s.s('stumpTurn'))) ** 2.2 * s.range('stumpBack', 0.6, 1.2) - 0.1 * Math.max(0, Math.sin(q)) + 0.05 * Math.abs(Math.sin(q * 5.5 + salt)) + 0.05 * wob(Math.cos(q) * 5, Math.sin(q) * 5, salt) - 0.05;
  // It leans from its foot, away from the load, and its roots run up it: a straight trunk is a post.
  const tilt = V((up ? 1 : -1) * s.range('stumpLean', 0.06, 0.24), 0, 0.12 * s.s('stumpLeanZ')), rootsUp = 0.1 + 0.16 * under;
  const stumpAt = (q: number, y: number, out: Vector3) => {
    const flare = 0.95 * Math.exp(-Math.max(0, y) / rootsUp) * (0.6 + 0.5 * Math.cos(q * 5 + 1.4 * Math.sin(q * 2 + salt))), k = R * (1 - 0.06 * y + flare + 0.05 * wob(Math.cos(q) * 3, Math.sin(q) * 3 + y * 4, salt) - 0.09 * ease(0.35, 0.02, Math.abs(Math.sin(q * 7 + 1.2 * Math.sin(y * 6 + salt)))));
    return out.set(trunk.x + tilt.x * (y - under) + Math.cos(q) * k, y, trunk.z + tilt.z * (y - under) + Math.sin(q) * k);
  };

  return {
    at,
    *draw(w) {
      const rough = () => w.set({ colour: bark, layer: 'bark', repeat: 0.5, grain: 1.2, gloss: 0.15, thick: 0.2, fuzz: 0.05, worn: 0, glow: 0, sway: 0, breath: 0, shy: 0, swell: 0, bone: -1 });
      const split = () => w.set({ colour: wood, layer: 'paper', repeat: 0.25, grain: 1, gloss: 0.12 });
      const grey = (ink: { colour: Color }, a: number, r: number) => { ink.colour.multiplyScalar(0.62 + 0.55 * Math.abs(Math.sin(a * 9 + 3 * wob(Math.cos(a) * 3, Math.sin(a) * 3 + r * 2, salt))) - 0.25 * ease(0.5, 0, r)).lerp(bark, 0.6 * ease(0.9, 1, r)); };
      rough();
      w.grid(48, 120, [TAU * radius, length], (u, v, out) => { const t = torn(v, u * TAU); out.copy(at(t, u * TAU).p); }, true, (ink, u, v) => {
        const a = u * TAU;
        ink.colour.multiplyScalar((1.12 + 0.3 * wob(Math.cos(a) * 3, Math.sin(a) * 3 + v * length * 6, salt)) * (1 - 0.6 * furrow(a, v)));
        // The bark has let go before the wood did.
        ink.colour.lerp(wood, 0.85 * ease(0.955, 0.985, high(v) + 0.012 * wob(a * 3, v * 40, salt)));
      });
      const body = woven(w);
      yield;
      split();
      w.grid(48, 9, [TAU * radius, radius], (u, q, out) => {
        const r = up ? 1 - q : q, a = u * TAU, t = torn(up ? 1 : 0, a), f = frame(t), k = skin(t, a) * r;
        out.copy(f.c).addScaledVector(f.y, Math.cos(a) * k).addScaledVector(f.z, Math.sin(a) * k);
        // Inwards it is hollow, with splinters standing in it.
        out.addScaledVector(f.d, (up ? 1 : -1) * radius * (1 - r) * r * 4 * (0.45 * Math.abs(Math.sin(a * 6.5 + r * 5)) - 0.3) - (up ? 1 : -1) * radius * 0.25 * (1 - r));
      }, true, (ink, u, q) => grey(ink, u * TAU, up ? 1 - q : q));
      for (const [i, l] of limbs.entries()) {
        rough();
        const f = at(l.t, l.a), way = f.n.clone().addScaledVector(f.d, (up ? 1 : -1) * 0.75).normalize(), droop = V(0.1 * s.s('limbX', i), i === 3 ? 0.25 : -0.05, 0.12 * s.s('limbZ', i)).multiplyScalar(l.l);
        w.set({ thick: l.r, repeat: 0.3 });
        const crook = V(s.s('limbU', i), 0.5 * s.s('limbV', i), s.s('limbW', i)).multiplyScalar(l.l * (i === 3 ? 0.17 : 0.05));
        w.tube([f.p.clone().addScaledVector(f.n, -l.r * 0.6), f.p.clone().addScaledVector(way, l.l * 0.3), f.p.clone().addScaledVector(way, l.l * 0.62).add(crook), f.p.clone().addScaledVector(way, l.l).add(droop).addScaledVector(crook, -0.6)], (t) => l.r * (i === 3 ? 1 - 0.72 * t : 1 - 0.3 * t) * (1 + 0.1 * Math.sin(t * l.l * 40 + i)) * Math.sqrt(clamp01((1.0002 - t) * (i === 3 ? 14 : 9))), {
          rows: i === 3 ? 26 : 16, radial: 12, lump: (u, t) => 0.12 * wob(u * 9, t * 6, i + salt) + 0.3 * ease(0.8, 1, t) * Math.sin(u * TAU * 3 + i), dye: (ink, _u, t) => { if (i < 3) ink.colour.lerp(wood, ease(0.86, 0.95, t)); },
        });
        born(w, body, { wide: 1.8, reach: l.r * 2.2, stain: 1 });
      }
      yield;
      if (kind === 'stone') {
        w.set({ colour: oklch(0.42, 0.015, s.range('propHue', 60, 250)), layer: 'stone', repeat: 0.34, grain: 0.95, gloss: 0.18, thick: 0.2, fuzz: 0 });
        stone(w, rock.at, rock.size, rock.salt, 34, rock.yaw);
      } else if (kind === 'stump') {
        rough(); w.set({ colour: bark.clone().multiplyScalar(0.8) });
        w.grid(48, 40, [TAU * R, under], (u, v, out) => { const q = -u * TAU; stumpAt(q, lerp(-0.12, rim(q), v ** 1.25), out); }, true, (ink, u, v) => { const q = -u * TAU; ink.colour.multiplyScalar((1.1 + 0.35 * wob(Math.cos(q) * 4, Math.sin(q) * 4 + v * 7, salt)) * (1 - 0.55 * ease(0.35, 0.02, Math.abs(Math.sin(q * 7 + 1.2 * Math.sin(v * under * 6 + salt)))))).lerp(wood, 0.8 * ease(0.93, 0.985, v)); });
        split();
        w.grid(48, 9, [TAU * R, R], (u, q, out) => { const a = -u * TAU, y = rim(a); stumpAt(a, y, out); out.x = lerp(out.x, trunk.x, q); out.z = lerp(out.z, trunk.z, q); out.y = lerp(y, under - 0.12, ease(0, 0.7, q)) + 0.07 * Math.abs(Math.sin(a * 6.5 + q * 5)) * q * (1 - q) * 4; }, true, (ink, u, q) => grey(ink, -u * TAU, 1 - q));
      }
      w.set({ fuzz: 0, worn: 0, layer: 'skin' });
    },
    tufts() {
      const out: Tuft[] = [], tall = cushions.height;
      const add = (p: Vector3, n: Vector3, full: number, id: number) => out.push({ at: p.addScaledVector(n, -0.006), up: n.clone().multiplyScalar(0.65).addScaledVector(UP, 0.35).normalize(), h: tall * lerp(0.8, 1.5, clamp01(full)) * s.range('mossH', 0.75, 1.25, id) });
      for (let i = 0; i < 620; i++) {
        const h = -0.02 + 0.94 * s.u('mossT', i), t = up ? h : 1 - h, low = ease(0.36, 0.12, h), a = lerp(1.2, 2.4, low) * s.s('mossA', i);
        const full = 0.85 * wob(t * length * 3, a * 1.8, salt + 1) + 0.4 - 0.4 * Math.abs(a) * (1 - low) + 0.7 * low;
        if (full < 0.12 || t <= 0 || t >= 1 || (t > o.home[0] && t < o.home[1] && a > -0.55 && low < 0.6)) continue;
        const f = at(t, a);
        if (f.p.y > -0.03) add(f.p, f.n, full, i);
      }
      if (kind === 'stone') {
        const body = stoneSkin(rock.salt), q = V(0, 0, 0);
        for (let i = 0; i < 260; i++) {
          const y = 0.15 + 0.85 * s.u('stoneY', i), a = s.u('stoneA', i) * TAU, k = Math.sqrt(1 - y * y), full = 0.8 * wob(Math.cos(a) * k * 4, Math.sin(a) * k * 4, salt + 2) + 0.5 * y + 0.05;
          q.set(Math.cos(a) * k, y, Math.sin(a) * k);
          if (full < 0.15) continue;
          const n = q.clone().divide(rock.size).applyAxisAngle(UP, rock.yaw).normalize();
          add(q.clone().multiplyScalar(body(q)).multiply(rock.size).applyAxisAngle(UP, rock.yaw).add(rock.at), n, full, i + 1000);
        }
      } else if (kind === 'stump') for (let i = 0; i < 280; i++) {
        // It climbs from the roots, thinner as it goes, and sits again on the broken top.
        const q = s.u('stumpA', i) * TAU, top = i % 4 === 0, y = top ? rim(q) : 0.75 * under * s.u('stumpY', i) ** 1.8, full = 0.8 * wob(Math.cos(q) * 3, Math.sin(q) * 3 + y * 5, salt + 2) + (top ? 0.35 : 0.55 - 0.7 * y / under);
        if (full < 0.12) continue;
        const p = stumpAt(q, y, c1).clone();
        add(p, V(Math.cos(q), top ? 1.5 : 0.35, Math.sin(q)).normalize(), full, i + 2000);
      }
      return out;
    },
  };
}

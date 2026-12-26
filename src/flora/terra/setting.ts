import { Color, type Vector3 } from 'three/webgpu';
import { oklch } from '../../creature/palette';
import { onCarpet, cushions, LAND_TURN } from '../../render/terrain';
import type { Tuft } from '../carpet';
import { groundAt, obstacles, treadOn } from './footing';
import { stands } from './lane';
import type { PlaceName } from './places';
import { blade, clamp01, ease, lerp, logSkin, stone, TAU, V, wob } from './props';
import type { Seed } from './seed';
import { UP, type Weave } from './weave';
import type { Slices } from '../../slices';

/**
 * The microhabitat round a land animal, or a plant that stands on the open floor, at its own scale: to a beetle a dead leaf is a floor, a
 * twig a log and a mushroom a tree. (The carpet alone, however fine, is a lawn seen from a
 * window: nothing on it says how small the animal is.)
 *
 * Set as a macro photographer sets a frame: the stage in the middle stays clear, with only what
 * can be walked over on it; one large thing behind it to one side, a smaller one farther off on
 * the other; a tall thin accent at the edge of the light; and something low and near the lens,
 * out of focus. Each place has its own things, each seed its own arrangement.
 *
 * What lies on the way is draped on the ground and taken into it (`treadOn`), so feet stand on
 * it; what stands is listed in `obstacles`. All draws are new names, starting with `e.`.
 */

export interface Way {
  points: Vector3[];
  wide: number;
  feel?: number;
  /**
   * A plant, and how high it stands. Nothing passes over its foot, so nothing lies on it either; and what
   * grows round it stays lower, fewer and duller than itself, or a small sundew would be lost among its neighbours.
   */
  rooted?: number;
}

const BROWNS = [[0.42, 0.07, 58], [0.5, 0.085, 62], [0.35, 0.06, 45], [0.58, 0.08, 75], [0.4, 0.09, 40]] as const;
const RUSTS = [[0.5, 0.105, 52], [0.64, 0.115, 76], [0.42, 0.09, 42], [0.36, 0.06, 45], [0.7, 0.1, 86], [0.55, 0.075, 65]] as const;
const tone = (k: readonly number[]) => oklch(k[0], k[1], k[2]);

/** Bark does not meet itself where a tube closes: the seam of a log lies underneath, not along the skyline. */
const SEAM = V(0, -1, 0);
/** How far a fallen branch winds to either side, of its length. */
const BEND = 0.035;

/** The tools of a scene: places by the frame, and the things that can be put there. */
class Kit {
  /** Radius the animal needs, and the way it goes. */
  readonly tufts: Tuft[] = [];
  /** The branch that carries them, by its number in the lane (lane.ts). */
  ridden = 0;
  /** 1 or -1: the side of the frame the large thing stands on. */
  readonly side: number;
  private toward: Vector3;
  private right: Vector3;
  constructor(readonly w: Weave, readonly s: Seed, readonly E: number, private way: Way | undefined, view: Vector3) {
    this.toward = V(view.x, 0, view.z).normalize();
    this.right = V(this.toward.z, 0, -this.toward.x);
    this.side = s.pick('e.side', [-1, 1]);
  }

  /** A place by the opening frame: `r` to the right and `d` away from the lens, in reaches of the animal. Weave space, on the ground. */
  spot(r: number, d: number): Vector3 {
    const x = (this.right.x * r - this.toward.x * d) * this.E, z = (this.right.z * r - this.toward.z * d) * this.E;
    const turn = cushions.turn;
    cushions.turn = LAND_TURN;
    const [a, b] = onCarpet(x, z);
    cushions.turn = turn;
    return V(a, groundAt(a, b), b);
  }

  /** Direction in the frame: 0 to the right, a quarter turn away from the lens. */
  heading(angle: number): Vector3 {
    const o = this.spot(0, 0), p = this.spot(Math.cos(angle), Math.sin(angle));
    return p.sub(o).setY(0).normalize();
  }

  /** True between the lens and the animal: what lies there stays low. */
  ahead(at: Vector3): boolean {
    const a = this.heading(0), b = this.heading(Math.PI / 2);
    return (at.x * b.x + at.z * b.z) / this.E < 0.1 && Math.abs(at.x * a.x + at.z * a.z) / this.E < 1.05;
  }

  /** How far a place is from where the animal passes: negative on its way. */
  clear(x: number, z: number): number {
    if (!this.way) return Math.hypot(x, z) - this.E;
    let d = Infinity;
    for (const p of this.way.points) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
    return d - this.way.wide;
  }

  get rooted(): boolean { return !!this.way?.rooted; }

  /** True where a thing that lies on the floor, `r` round `at`, would lie on the foot of a plant. */
  private taken(at: Vector3, r: number): boolean { return this.rooted && this.clear(at.x, at.z) < r; }

  /** The same for a long one through `at`. */
  private crosses(at: Vector3, dir: Vector3, L: number, r: number): boolean {
    if (!this.rooted) return false;
    for (let i = -10; i <= 10; i++) if (this.clear(at.x + dir.x * L * i / 20, at.z + dir.z * L * i / 20) < r) return true;
    return false;
  }

  /** How far beyond the way the feelers reach. */
  private get feel(): number { return Math.max(0, (this.way?.feel ?? 0) - (this.way?.wide ?? 0)); }

  /** Moves a standing thing of radius `r` straight out from the middle until it is off the way. */
  aside(at: Vector3, r: number): Vector3 {
    const l = Math.max(0.01, Math.hypot(at.x, at.z)), x = at.x / l, z = at.z / l;
    let out = l;
    while (this.clear(x * out, z * out) < r && out < 6) out += 0.03;
    return at.set(x * out, groundAt(x * out, z * out), z * out);
  }

  /**
   * The place nearest to `at` where a thing with a stem can stand: `r` clear of the way, and clear of
   * the feelers too, which have no ground to tell them that a stem is there. On even ground, not up a
   * branch. Without such a place near, it is only kept off the way.
   */
  stand(at: Vector3, r: number): Vector3 {
    this.aside(at, r);
    const feel = this.feel, p = V(0, 0, 0), best = at.clone();
    let near = Infinity;
    for (let i = 0; i < 420; i++) {
      const a = i * 2.39996, d = 0.075 * Math.sqrt(i) * this.E;
      if (d >= near) break;
      p.set(at.x + Math.cos(a) * d, 0, at.z + Math.sin(a) * d);
      if (this.clear(p.x, p.z) < r + feel) continue;
      p.y = groundAt(p.x, p.z);
      if (p.y > 0.15 || !this.level(p, 0.08, 0.09)) continue;
      near = d; best.copy(p);
    }
    return at.copy(best);
  }

  /** True where the ground is even enough, within `r`, for a flat thing to lie: not half over a stone or up a branch. */
  level(at: Vector3, r: number, most: number): boolean {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 18; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 1) / 18), y = groundAt(at.x + Math.cos(a) * d, at.z + Math.sin(a) * d); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return hi - lo < most;
  }

  /** What was woven since `from` is one thing that may have to make way for the lens (lane.ts). */
  stands(from: number, ...feet: Vector3[]): number { return stands(this.w, from, feet.flatMap((p) => [p.x, p.z])); }

  block(at: Vector3, r: number, top: number) { obstacles.push({ x: at.x, z: at.z, r, top }); }

  still(layer: Parameters<Weave['set']>[0]) {
    this.w.set({ glow: 0, fuzz: 0, worn: 0, swell: 0, sway: 0, breath: 0, shy: 0, pace: 1, phase: 0, bone: -1, along: 0, grain: 1, gloss: 0.3, repeat: 0.3, thick: 0.02, ...layer });
  }

  /**
   * A dead leaf, draped on what lies under it. `curl` lifts its margins (0 lies flat), `lace` is
   * how far the springtails have eaten it: from holes to nothing but the net of its veins.
   */
  leaf(at: Vector3, yaw: number, L: number, o: { colour: Color; shape?: 'beech' | 'oak' | 'birch'; curl?: number; bow?: number; lace?: number; wet?: number; salt: number; tread?: boolean; stand?: number }) {
    // On a branch it is only ever seen from its edge: a bright broken line along the bark.
    if (this.taken(at, L * 0.5) || at.y > 0.17 || !this.level(at, L * 0.52, (o.curl ?? 0.05) > 0.02 ? 0.085 : 0.12)) return;
    const { w } = this, from = w.index.length, first = w.count, k = o.salt, curl = o.curl ?? 0.05, bow = o.bow ?? 0.05, shape = o.shape ?? 'beech', veins = shape === 'oak' ? 7 : shape === 'birch' ? 8 : 12;
    const dir = V(Math.cos(yaw), 0, Math.sin(yaw)), across = V(-dir.z, 0, dir.x), broad = shape === 'oak' ? 0.27 : shape === 'birch' ? 0.36 : 0.3, stand = o.stand ?? 0;
    const half = (v: number) => {
      const body = Math.sin(Math.PI * clamp01(0.02 + 0.97 * v ** (shape === 'birch' ? 0.72 : 0.9))) ** 0.8;
      return L * broad * (body * (shape === 'oak' ? 0.72 + 0.3 * Math.cos(v * TAU * 4.5 + 2.6) : 1) * (1 + (shape === 'birch' ? 0.035 : 0.02) * Math.abs(((v * veins * 2) % 1) * 2 - 1)) + 0.003);
    };
    this.still({ colour: o.colour, layer: 'vein', repeat: L * 0.42, grain: 1.1, gloss: 0.18 + 0.5 * (o.wet ?? 0), thick: 0.004, worn: o.lace ?? 0, phase: k });
    // The veins run forward to the margin; the blade sinks between them, as it does when it dries.
    const vein = (u: number, v: number) => { const x = Math.abs(u); return { rib: Math.exp(-((x * 24) ** 2)), side: Math.exp(-((((((v - x * 0.2) * veins) % 1 + 1) % 1 - 0.5) * 7) ** 2)) }; };
    const C = 22, D = 44, W = C + 1, lift = new Float32Array(W * (D + 1));
    const shape0 = (a: number, v: number, out: Vector3) => {
      const u = a * 2 - 1, h = half(v), x = Math.abs(u), n = vein(u, v);
      const roll = curl * (0.65 + 0.5 * wob(v * 3 + k, u, k)) * L * x ** 2.2;
      const y = roll + bow * L * (2 * v - 1) ** 2 + 0.014 * L * (n.side - 0.5) * x * (1 - x ** 6) + 0.012 * L * n.rib + 0.05 * L * curl * wob(u * 4, v * 9, k);
      // A margin that curls up also draws in.
      const reach = u * h * (1 - 0.7 * clamp01(roll / Math.max(h, 0.01)));
      out.copy(at).addScaledVector(dir, (v - 0.5) * L * (1 - 0.35 * stand)).addScaledVector(across, reach);
      out.y = at.y + 0.008 + y + stand * L * v;
    };
    // A dry leaf is stiff. Where something under it holds it up, the blade rises round that place in
    // a gentle slope (two sweeps of a distance transform), never as a step.
    const p = V(0, 0, 0), dx = L * broad * 2 / C * 0.42, dz = L / D * 0.42, need = new Float32Array(lift.length), at0 = new Float32Array(lift.length * 3);
    for (let j = 0; j <= D; j++) for (let i = 0; i <= C; i++) {
      shape0(i / C, j / D, p);
      p.toArray(at0, (j * W + i) * 3);
      // Over the crown of a twig, not only over the places where the leaf has a vertex.
      const g = 0.014, under = Math.max(groundAt(p.x, p.z), groundAt(p.x + g, p.z), groundAt(p.x - g, p.z), groundAt(p.x, p.z + g), groundAt(p.x, p.z - g));
      need[j * W + i] = lift[j * W + i] = under + 0.009 - p.y;
    }
    for (let j = 0; j <= D; j++) for (let i = 0; i <= C; i++) { const q = j * W + i; if (i) lift[q] = Math.max(lift[q], lift[q - 1] - dx); if (j) lift[q] = Math.max(lift[q], lift[q - W] - dz); }
    for (let j = D; j >= 0; j--) for (let i = C; i >= 0; i--) { const q = j * W + i; if (i < C) lift[q] = Math.max(lift[q], lift[q + 1] - dx); if (j < D) lift[q] = Math.max(lift[q], lift[q + W] - dz); }
    for (let turn = 0; turn < 3; turn++) for (let j = 1; j < D; j++) for (let i = 1; i < C; i++) { const q = j * W + i; lift[q] = Math.max(need[q], (lift[q - 1] + lift[q + 1] + lift[q - W] + lift[q + W]) / 4); }
    w.grid(C, D, [L * broad * 2, L], (a, v, out) => {
      const q = Math.round(v * D) * W + Math.round(a * C);
      out.fromArray(at0, q * 3).y += Math.max(0, lift[q]);
    }, false, (ink, a, v) => {
      const u = a * 2 - 1, x = Math.abs(u), n = vein(u, v), mould = ease(0.25, 0.6, wob(u * 5 + k, v * 9, k + 3));
      ink.colour.multiplyScalar(1 + 0.45 * Math.max(n.rib, n.side * 0.45) - 0.22 * ease(0.75, 1, x) - 0.4 * mould * (1 - n.rib));
      ink.thick = lerp(0.004, 0.02, n.rib);
    });
    const tail = at.clone().addScaledVector(dir, -0.49 * L * (1 - 0.35 * stand)), tip = tail.clone().addScaledVector(dir, -L * 0.2).addScaledVector(across, L * 0.05 * Math.sin(k));
    tail.y = Math.max(groundAt(tail.x, tail.z) + 0.007, at.y + 0.008 + bow * L); tip.y = groundAt(tip.x, tip.z) + 0.012;
    this.still({ colour: o.colour.clone().multiplyScalar(0.7), layer: 'bark', repeat: 0.1, thick: 0.02 });
    w.tube([tail, tail.clone().lerp(tip, 0.5), tip], (t) => L * 0.009 * (1 + 0.8 * t * t), { rows: 8, radial: 6 });
    this.stands(first, at);
    if (o.tread !== false) treadOn(w, from);
  }

  /** A twig resting on the ground's high points: knots, buds, a broken end, now and then a fork. */
  twig(at: Vector3, yaw: number, L: number, r: number, colour: Color, salt: number, tread = true) {
    const { w } = this, from = w.index.length, dir = V(Math.cos(yaw), 0, Math.sin(yaw)), side = V(-dir.z, 0, dir.x);
    if (this.crosses(at, dir, L * 1.1, r + L * 0.05)) return;
    const line = (t: number, out: Vector3) => out.copy(at).addScaledVector(dir, (t - 0.5) * L).addScaledVector(side, L * 0.05 * wob(t * 3 + salt, salt, 2));
    const p = V(0, 0, 0), q = V(0, 0, 0);
    // A stick is stiff: it lies on the two highest places under it.
    let a = -9, b = -9;
    for (let i = 0; i <= 12; i++) { const y = groundAt(line(i / 12, p).x, p.z); if (i <= 6) a = Math.max(a, y); if (i >= 6) b = Math.max(b, y); }
    if (Math.max(a, b) > 0.14) return;
    const spine = Array.from({ length: 7 }, (_, i) => { line(i / 6, q); return V(q.x, lerp(a, b, i / 6) + r * 0.55, q.z); });
    this.still({ colour, layer: 'bark', repeat: 0.16, grain: 1.1, gloss: 0.2, thick: 0.05 });
    const rows = Math.max(18, Math.round(L * 44));
    const knots = Math.round(L * 6);
    w.tube(spine, (t) => r * (1.1 - 0.45 * t) * (1 + 0.35 * Math.exp(-((((t * knots) % 1) - 0.5) ** 2) * 70)), { rows, radial: r > 0.03 ? 14 : 9, up: UP, lump: (u, t) => 0.12 * wob(u * 7, t * L * 26, salt), dye: (ink, u, t) => { ink.colour.multiplyScalar(1 + 0.35 * wob(u * 6, t * 30, salt + 1)); } });
    for (const [end, r0, way] of [[spine[0], r * 1.08, -1], [spine[6], r * 0.62, 1]] as const) { this.still({ colour: colour.clone().multiplyScalar(1.5), layer: 'paper', repeat: 0.05, thick: 0.05 }); w.ball(end, r0, { detail: 5, axis: dir.clone().multiplyScalar(way), long: 0.35 }); }
    if (Math.sin(salt * 5) > -0.2) {
      const f = spine[3], tip = f.clone().addScaledVector(dir, L * 0.3).addScaledVector(side, L * 0.17 * Math.sign(Math.sin(salt * 9)));
      tip.y = Math.max(groundAt(tip.x, tip.z) + r * 0.3, f.y);
      const mid = f.clone().lerp(tip, 0.5); mid.y = Math.max(mid.y, groundAt(mid.x, mid.z) + r * 0.3) + r * 0.4;
      this.still({ colour, layer: 'bark', repeat: 0.16, grain: 1.1, gloss: 0.2, thick: 0.05 });
      w.tube([f, mid, tip], (t) => r * lerp(0.62, 0.25, t), { rows: 16, radial: 8 });
    }
    if (tread) treadOn(w, from);
  }

  /** A stone sunk by a third, lichened or wet. */
  rock(at: Vector3, size: number, colour: Color, salt: number, o: { flat?: number; wet?: number; long?: number; tread?: boolean; sink?: number } = {}) {
    // No stone stays on the flank of another, or on a branch.
    if (at.y > 0.12 || this.taken(at, size * (o.long ?? 1.2))) return;
    const flat = o.flat ?? 0.6, long = o.long ?? 1.2, from = this.w.index.length, first = this.w.count;
    this.still({ colour, layer: 'stone', repeat: 0.28, grain: 0.95, gloss: 0.25 + 0.5 * (o.wet ?? 0), thick: 0.2 });
    const y = at.y + size * flat * (0.5 - (o.sink ?? 0.3));
    stone(this.w, V(at.x, y, at.z), V(size * long, size * flat, size), salt, size > 0.25 ? 30 : size > 0.1 ? 17 : 10, salt * 1.9);
    this.stands(first, at);
    treadOn(this.w, from);
    if (o.tread === false) this.block(at, size * long * 1.02, y + size * flat);
  }

  /** A fallen branch, its bark, what grows on it: `moss` 0 to 1, `birch` for pale bark with dark pores. */
  branch(at: Vector3, yaw: number, L: number, r: number, o: { colour: Color; moss?: number; birch?: boolean; shelf?: Color; salt: number; rise?: number }) {
    const { w, s } = this, from = w.index.length, first = w.count, k = o.salt, dir = V(Math.cos(yaw), 0, Math.sin(yaw)), side = V(-dir.z, 0, dir.x);
    const spine = Array.from({ length: 6 }, (_, i) => { const t = i / 5 - 0.5, p = at.clone().addScaledVector(dir, t * L).addScaledVector(side, L * BEND * Math.sin(i * 1.9 + k)); p.y = at.y + r * 0.66 + (o.rise ?? 0) * t * L; return p; });
    this.still({ colour: o.colour, layer: o.birch ? 'paper' : 'bark', repeat: o.birch ? 0.5 : 0.62, grain: o.birch ? 0.8 : 1.35, gloss: 0.18, thick: 0.2 });
    // Old bark: long ridges that part and meet, with dark furrows between them.
    const furrow = (u: number, t: number) => ease(0.42, 0.02, Math.abs(Math.sin(u * TAU * 5.5 + 1.7 * Math.sin(t * L * 2.3 + k) + 1.1 * wob(u * 5, t * L * 2.4, k)))) + 0.5 * ease(0.2, 0, Math.abs(Math.sin(t * L * 5 + 2.4 * wob(u * 9, t * L, k + 3))));
    const skin = logSkin(r, k), torn = (t: number) => { const e = Math.min(t, 1 - t) * L; return Math.sqrt(clamp01(e / (r * 0.3) + 0.0004)); };
    w.tube(spine, (t) => r * (1.06 - 0.2 * t) * torn(t), {
      rows: 110, radial: 46, up: SEAM, lump: (u, t) => o.birch ? 0.03 * wob(u * 5, t * 12, k) : skin(u, t) / r - 1 + 0.07 * wob(u * TAU * 3, t * L * 5, k + 4) - 0.15 * furrow(u, t),
      dye: (ink, u, t) => {
        if (o.birch) {
          // Pores: short dark dashes round the stem; and black scars where the bark split.
          const row = Math.floor(t * L * 16), f = (t * L * 16) % 1, dash = Math.sin(row * 12.9 + Math.floor(u * 9 + row * 0.37) * 78.2) > 0.35 ? 1 : 0;
          ink.colour.multiplyScalar(1 - 0.72 * dash * ease(0.32, 0.12, Math.abs(f - 0.5)) * ease(0.5, 0.36, Math.abs(((u * 9 + row * 0.37) % 1) - 0.5))).multiplyScalar(1 - 0.8 * ease(0.42, 0.62, wob(u * 5, t * L * 3, k + 7)));
        } else ink.colour.multiplyScalar((1.15 + 0.4 * wob(u * 9, t * L * 8, k)) * (1 - 0.62 * clamp01(furrow(u, t))));
      },
    });
    // A broken stub, and the heartwood where it tore.
    for (let i = 0; i < 2; i++) {
      const t = 0.28 + 0.4 * s.u('e.stub', i + k), p = spine[Math.floor(t * 5)].clone(), a = lerp(-0.2, 1.1, s.u('e.stubA', i + k)), d = V(0, 0, 0), l = r * lerp(1.5, 2.3, s.u('e.stubL', i + k));
      // It leans over the way of the animal? Then to the other side; or it stands up.
      const free = [1, -1, 0.5, -0.5, 0].some((turn) => {
        const b = (i ? -1 : 1) * a * turn;
        d.copy(UP).multiplyScalar(Math.cos(b)).addScaledVector(side, Math.sin(b)).addScaledVector(dir, 0.5).normalize();
        return [0.4, 0.7, 1].every((v) => this.clear(p.x + d.x * l * v, p.z + d.z * l * v) > r * 0.45);
      });
      if (!free) continue;
      const tip = p.clone().addScaledVector(d, l), t0 = Math.floor(t * 5) / 5;
      // The bark of the trunk runs up into the stub: the foot lies on the trunk's own skin and turns away from it.
      const lean = Math.atan2(d.dot(side), d.y), x = dir.clone().addScaledVector(d, -dir.dot(d)).normalize(), z = V(0, 0, 0).crossVectors(x, d), on = V(0, 0, 0), bend = V(0, 0, 0);
      const skinAt = (out: Vector3, far: number, q: number) => {
        const g = clamp01(t0 + (far * Math.cos(q)) / L), j = Math.min(4, Math.floor(g * 5)), b = lean + (far * Math.sin(q)) / r;
        return out.copy(spine[j]).lerp(spine[j + 1], g * 5 - j).addScaledVector(UP, Math.cos(b) * r * (1.05 - 0.2 * g)).addScaledVector(side, Math.sin(b) * r * (1.05 - 0.2 * g));
      };
      w.grid(20, 22, [TAU * r * 0.4, l], (u, v, out) => {
        const q = u * TAU, h = lerp(1.5 * r, l, clamp01((v - 0.5) * 2)), thin = r * (0.34 - 0.12 * h / l) * (1 + 0.13 * wob(u * 8, v * 6, i + k));
        out.copy(p).addScaledVector(d, h).addScaledVector(x, Math.cos(q) * thin).addScaledVector(z, Math.sin(q) * thin);
        if (v >= 0.5) return;
        const f = v * 2;
        skinAt(on, r * 0.95, q); skinAt(bend, r * 0.4, q);
        out.multiplyScalar(f * f).addScaledVector(bend, 2 * f * (1 - f)).addScaledVector(on, (1 - f) * (1 - f)).addScaledVector(d, -0.06 * r * (1 - f) ** 4);
      }, true, (ink, u, v) => { if (o.birch) ink.colour.multiplyScalar(1 - 0.7 * ease(0.05, 0.2, v) * ease(0.42, 0.26, v) * (0.75 + 0.25 * wob(u * 7, v * 9, k))); });
      this.still({ colour: oklch(0.6, 0.06, 65), layer: 'paper', repeat: 0.12, thick: 0.05 });
      w.ball(tip, r * 0.23, { detail: 7, axis: d, long: 0.4 });
      this.still({ colour: o.colour, layer: o.birch ? 'paper' : 'bark', repeat: 0.5, grain: 1.2, gloss: 0.18, thick: 0.2 });
    }
    // Small shelves in rows along the flank that faces the light.
    if (o.shelf) for (let i = 0; i < 9; i++) {
      const t = 0.22 + 0.56 * s.u('e.shelfT', i + k), a = (i % 2 ? 1 : -1) * lerp(0.7, 1.35, s.u('e.shelfA', i + k)), z = r * lerp(0.3, 0.72, s.u('e.shelfR', i + k)), c = V(0, 0, 0);
      const j = Math.min(4, Math.floor(t * 5)); c.copy(spine[j]).lerp(spine[j + 1], t * 5 - j);
      const out = UP.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); c.addScaledVector(out, r * 0.8);
      if (this.clear(c.x, c.z) < z * 1.15) continue;
      const flat = V(out.x, 0, out.z).normalize(), along = V(-flat.z, 0, flat.x);
      this.still({ colour: o.shelf, layer: 'velvet', repeat: z, grain: 0.6, gloss: 0.2, fuzz: 0.1, thick: 0.014 });
      // Out to the margin over the top, and back under it: a bracket has a body.
      w.grid(22, 16, [z * 2.6, z * 2], (u, v, p) => { const b = (u - 0.5) * Math.PI * 1.02, top = v < 0.6, f = top ? v / 0.6 : 1 - (v - 0.6) / 0.4, e = z * f * (1 + 0.07 * Math.sin(b * 7 + i)); p.copy(c).addScaledVector(along, Math.sin(b) * e).addScaledVector(flat, Math.cos(b) * e).addScaledVector(UP, z * (top ? 0.2 * (1 - f * f) - 0.06 * f + 0.02 * Math.sin(b * 9) * f : -0.06 - 0.3 * (1 - f) ** 0.8)); }, false,
        (ink, _u, v) => { if (v < 0.6) ink.colour.multiplyScalar(0.62 + 0.25 * Math.sin(v * 25) + 0.5 * ease(0.45, 0.6, v)); });
    }
    // Moss along the top, in cushions: the carpet's own shoots, rooted in the bark.
    const n = Math.round(460 * (o.moss ?? 0) * Math.min(1.4, L * r * 1.4));
    for (let i = 0; i < n; i++) {
      const t = s.u('e.mossT', i + k * 5000), a = 1.25 * s.s('e.mossA', i + k * 5000), full = 0.8 * wob(t * L * 3.2, a * 2.2, k + 1) + 0.62 - 0.4 * Math.abs(a);
      if (full < 0.12) continue;
      const j = Math.min(4, Math.floor(t * 5)), c = spine[j].clone().lerp(spine[j + 1], t * 5 - j), out = UP.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      this.tufts.push({ at: c.addScaledVector(out, r * (1.06 - 0.2 * t) * 0.95), up: out.clone().multiplyScalar(0.7).add(UP.clone().multiplyScalar(0.3)).normalize(), h: cushions.height * lerp(1, 2, clamp01(full)) * lerp(0.75, 1.25, s.u('e.mossH', i + k * 5000)) });
    }
    treadOn(w, from);
    this.ridden = this.stands(first, ...Array.from({ length: 21 }, (_, i) => { const t = i / 20, j = Math.min(4, Math.floor(t * 5)); return spine[j].clone().lerp(spine[j + 1], t * 5 - j); }));
    for (let i = 0; i <= 12; i++) { const t = i / 12, j = Math.min(4, Math.floor(t * 5)), c = spine[j].clone().lerp(spine[j + 1], t * 5 - j); this.block(c, r * 1.1, c.y + r); }
  }

  /** A plate of bark, dished as it dried, its papery underside towards the ground. */
  bark(at: Vector3, yaw: number, L: number, wide: number, colour: Color, salt: number, tread = true) {
    const { w } = this, from = w.index.length, first = w.count, dir = V(Math.cos(yaw), 0, Math.sin(yaw)), side = V(-dir.z, 0, dir.x);
    if (this.taken(at, L * 0.5) || !this.level(at, L * 0.5, 0.13)) return;
    this.still({ colour, layer: 'bark', repeat: 0.5, grain: 1.3, gloss: 0.15, thick: 0.1 });
    w.grid(40, 46, [wide * 4, L], (u, v, out) => {
      // Round the plate: the bark's face, then back under it.
      const over = u < 0.5, x = over ? u * 4 - 1 : 3 - u * 4, end = Math.sqrt(clamp01(Math.sin(Math.PI * clamp01(v)) * 6)) * (1 - 0.13 * Math.abs(wob(x * 3, v < 0.5 ? 0 : 5, salt))), h = wide * end * (1 + 0.16 * wob(v * 6, 0, salt) + 0.05 * wob(v * 27, x, salt));
      out.copy(at).addScaledVector(dir, (v - 0.5) * L * (1 + 0.05 * wob(x * 6, v > 0.5 ? 3 : 0, salt))).addScaledVector(side, x * h);
      const arch = wide * 0.24 * (1 - x * x), ridge = 0.075 * wide * Math.abs(Math.sin(x * 9 + 1.5 * Math.sin(v * 7 + salt))) + 0.03 * wide * wob(x * 14, v * 22, salt);
      out.y = Math.max(groundAt(out.x, out.z) + (over ? 0.012 : 0.002), at.y + arch + (over ? 0.05 * wide + ridge : 0) * (1 - x ** 8) * Math.min(1, end * 1.5));
    }, true, (ink, u, v) => { if (u > 0.5) ink.colour.multiplyScalar(1.25); else ink.colour.multiplyScalar(1 + 0.45 * wob(u * 30, v * 16, salt)); });
    this.stands(first, ...[-0.4, 0, 0.4].map((t) => at.clone().addScaledVector(dir, t * L)));
    if (tread) treadOn(w, from); else this.block(at, wide, at.y + wide * 0.35);
  }

  /** A small bonnet mushroom: a hair of a stem, a striped bell the light comes through. */
  bonnet(at: Vector3, h: number, r: number, lean: Vector3, colour: Color, salt: number, glow = 0) {
    const { w } = this, first = w.count, top = at.clone().addScaledVector(UP, h).addScaledVector(lean, h), mid = at.clone().addScaledVector(UP, h * 0.55).addScaledVector(lean, h * 0.22);
    const axis = UP.clone().addScaledVector(lean, 0.8).normalize(), pale = colour.clone().lerp(new Color(1, 1, 1), 0.35);
    this.still({ colour: pale, layer: 'wax', repeat: 0.1, grain: 0.3, gloss: 0.55, thick: 0.006, sway: 0.012 * h, phase: salt });
    w.tube([at.clone().addScaledVector(UP, -0.02), mid, top], (t) => r * ((0.13 - 0.045 * t) * (1 + 0.5 * ease(0.08, 0, t)) + 0.1 * ease(0.94, 1.02, t)), { rows: 22, radial: 9, dye: (ink, _u, t) => { ink.sway = 0.012 * h * t * t; ink.colour.lerp(colour, 0.7 * (1 - t)); } });
    const bell = lerp(0.62, 1.15, (Math.sin(salt * 3.1) + 1) / 2);
    this.still({ colour, layer: 'wax', repeat: r * 1.4, grain: 0.25, gloss: 0.5, thick: 0.005, glow, sway: 0.012 * h, phase: salt });
    // From the crown over the margin and up inside, where the gills are.
    w.turn(top, axis, [[0.001, r * bell * 0.78], [r * 0.34, r * bell * 0.74], [r * 0.66, r * bell * 0.46], [r * 0.9, r * bell * 0.08], [r, -r * bell * 0.24], [r * 0.95, -r * bell * 0.22], [r * 0.72, r * bell * 0.12], [r * 0.4, r * bell * 0.42], [r * 0.1, r * bell * 0.5]], {
      rows: 26, radial: 60, lump: (u, v) => v < 0.55 ? 0.022 * Math.sin(u * TAU * 20) * ease(0.12, 0.4, v) : 0.06 * Math.sin(u * TAU * 20) * ease(0.6, 0.75, v),
      dye: (ink, u, v) => { ink.colour.multiplyScalar(v < 0.55 ? lerp(0.62, 1.15, ease(0, 0.42, v)) * (1 + 0.24 * Math.sin(u * TAU * 20) * ease(0.1, 0.35, v)) : 0.95).lerp(pale, v > 0.5 ? 0.5 : 0.35 * ease(0.38, 0.5, v)); ink.thick = v < 0.2 ? 0.012 : 0.004; if (glow) ink.glow = glow * (v < 0.55 ? lerp(0.35, 1, ease(0.1, 0.5, v)) : 1.5); },
    });
    this.stands(first, at, top);
    this.block(at, Math.max(0.03, r * 0.2), top.y + r);
  }

  /** Bonnets from one place, of every age. */
  troop(at: Vector3, n: number, h: number, colour: Color, salt: number, glow = 0) {
    const tall = this.way?.rooted;
    if (tall) {
      h = Math.min(h, 0.34 * tall); n = Math.min(n, 3);
      // Where the bonnets are the lamps of the place, theirs is the light one would look at first.
      colour = colour.clone().multiplyScalar(glow ? 0.34 : 0.72); glow *= 0.12;
    }
    // On top of a branch only small ones stand, or the frame would cut their caps off.
    if (at.y > 0.15) h *= 0.62;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + salt, d = 0.035 + 0.075 * Math.sqrt(i) * (h / 0.5), p = V(at.x + Math.cos(a) * d, 0, at.z + Math.sin(a) * d), age = lerp(0.45, 1, this.s.u('e.age', i + Math.round(salt * 10)));
      p.y = groundAt(p.x, p.z);
      // Not on a cut stub or on the steep flank of a stone.
      if (Math.abs(p.y - at.y) > 0.09 || this.clear(p.x, p.z) < h * 0.2) continue;
      this.bonnet(p, h * age, h * lerp(0.15, 0.24, this.s.u('e.cap', i + Math.round(salt * 10))) * (0.6 + 0.4 * age), V(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16), colour, i + salt, glow);
    }
  }

  /** Blades of grass from one tuft, arching over. */
  grass(at: Vector3, n: number, h: number, colour: Color, tip: Color, salt: number, spread = 0.35) {
    if (this.way?.rooted) h = Math.min(h, 0.6 * this.way.rooted);
    for (let i = 0; i < n; i++) {
      const k = i + Math.round(salt * 100), a = this.s.u('e.grassA', k) * TAU, l = h * lerp(0.55, 1.1, this.s.u('e.grassL', k)), b = this.s.u('e.grassB', k) * TAU, d = V(Math.cos(a), 0, Math.sin(a)), p = at.clone().add(V(Math.cos(b), 0, Math.sin(b)).multiplyScalar(h * 0.3 * Math.sqrt(this.s.u('e.grassR', k)))), out = l * spread * lerp(0.5, 1.6, this.s.u('e.grassO', k));
      p.y = groundAt(p.x, p.z) - 0.01;
      // A blade that would hang into the reach of the feelers arches the other way; or is not there.
      const hangs = () => [0.55, 1.25].some((v) => this.clear(p.x + d.x * out * v, p.z + d.z * out * v) < Math.min(this.feel, this.clear(at.x, at.z)));
      if (hangs()) { d.negate(); if (hangs()) continue; }
      const first = this.w.count;
      this.still({ colour, layer: 'vein', repeat: 0.2, grain: 0.7, gloss: 0.5, thick: 0.006, sway: 0.03 * l, phase: k, fuzz: 0.15 });
      blade(this.w, [p, p.clone().addScaledVector(d, out * 0.18).addScaledVector(UP, l * 0.45), p.clone().addScaledVector(d, out * 0.55).addScaledVector(UP, l * 0.8), p.clone().addScaledVector(d, out * 1.25).addScaledVector(UP, l * 0.86)], d.clone().multiplyScalar(-1).add(UP), (t) => l * 0.019 * (0.45 + 0.55 * ease(0, 0.25, t)) * (1 - t ** 2.4) + 0.0008, {
        columns: 4, rows: 22, cup: () => 0.45, dye: (ink, _u, t) => { ink.colour.multiplyScalar(lerp(0.55, 1.05, t)).lerp(tip, ease(0.72, 1, t)); ink.sway = 0.03 * l * t * t; } });
      this.stands(first, p, p.clone().addScaledVector(d, out * 0.55), p.clone().addScaledVector(d, out * 1.25));
    }
    this.block(at, h * 0.3, at.y + h);
  }

  /** Pine needles, in pairs, fallen anyhow. */
  needles(n: number, colour: Color, L: number, share = 1) {
    for (let i = 0; i < n; i++) {
      const a = this.s.u('e.pineA', i) * TAU, r = this.E * 2.1 * Math.sqrt(this.s.u('e.pineR', i)) * share, yaw = this.s.u('e.pineY', i) * TAU, l = L * lerp(0.7, 1.15, this.s.u('e.pineL', i)), p = V(Math.cos(a) * r, 0, Math.sin(a) * r);
      this.still({ colour: colour.clone().multiplyScalar(lerp(0.6, 1.25, this.s.u('e.pineC', i))), layer: 'wax', grain: 0.2, gloss: 0.45, thick: 0.01 });
      for (const e of [-0.07, 0.09]) {
        const d = V(Math.cos(yaw + e), 0, Math.sin(yaw + e)), pts = [0, 0.33, 0.66, 1].map((t) => { const q = p.clone().addScaledVector(d, l * t).addScaledVector(V(-d.z, 0, d.x), l * e * t * t); q.y = groundAt(q.x, q.z) + 0.012; return q; });
        const y = Math.max(pts[1].y, pts[2].y); pts[1].y = pts[2].y = y;
        this.w.tube(pts, (t) => 0.0062 * (1.02 - 0.75 * t ** 5), { rows: 10, radial: 5 });
      }
    }
  }

  /** Winged birch seeds and the scales of its catkins, light enough to lie on anything. */
  birchSeed(n: number) {
    for (let i = 0; i < n; i++) {
      const a = this.s.u('e.seedA', i) * TAU, r = this.E * 1.6 * Math.sqrt(this.s.u('e.seedR', i)), yaw = this.s.u('e.seedY', i) * TAU, z = lerp(0.03, 0.045, this.s.u('e.seedZ', i)), p = V(Math.cos(a) * r, 0, Math.sin(a) * r), d = V(Math.cos(yaw), 0, Math.sin(yaw)), c = V(-d.z, 0, d.x), scale = i % 3 === 0;
      if (groundAt(p.x, p.z) > 0.17 || !this.level(p, z, 0.03)) continue;
      this.still({ colour: scale ? oklch(0.5, 0.08, 58) : oklch(0.74, 0.07, 72), layer: 'paper', repeat: 0.05, grain: 0.5, gloss: 0.35, thick: scale ? 0.012 : 0.002 });
      this.w.grid(14, 4, [z * 3, z], (u, v, out) => {
        const b = u * TAU, e = z * v * (scale ? 0.55 + 0.5 * Math.max(0, Math.cos(b * 1.5)) ** 3 : 0.5 + 0.55 * Math.abs(Math.cos(b)));
        out.copy(p).addScaledVector(c, Math.cos(b) * e).addScaledVector(d, Math.sin(b) * e); out.y = groundAt(out.x, out.z) + 0.01 + 0.2 * z * v * v;
      }, true, (ink, _u, v) => { if (!scale) ink.colour.multiplyScalar(lerp(0.42, 1.15, ease(0.25, 0.45, v))); });
    }
  }

  /** A film of water in the lowest place near `at`: the ground itself draws its shore. */
  pool(at: Vector3, r: number, deep: number, bed: Color) {
    // No plant of these stands in water.
    if (this.rooted) { r = Math.min(r, 0.5); this.aside(at, r * 1.1); }
    let low = at.clone();
    for (let i = 0; i < 40; i++) { const a = i * 2.4, d = r * 0.6 * Math.sqrt(i / 40), x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = groundAt(x, z); if (y < low.y) low = V(x, y, z); }
    const level = low.y + deep;
    this.still({ colour: bed, layer: 'stone', repeat: 0.22, grain: 1.3, gloss: 1, thick: 0.2, glow: 12 });
    // Its edge is held by its own skin: it rounds over and goes under the floor, nowhere a cut disc.
    this.w.grid(72, 18, [r * 6, r], (u, v, out) => {
      const a = u * TAU, d = r * v * (0.78 + 0.22 * wob(Math.cos(a) * 2.2, Math.sin(a) * 2.2, at.x * 3 + at.z));
      out.set(low.x + Math.cos(a) * d, 0, low.z + Math.sin(a) * d); out.y = level - 0.07 * ease(0.8, 1, v) ** 1.6;
    }, true, (ink, _u, v, at) => { ink.colour.multiplyScalar(lerp(1, 0.5, ease(0, 0.03, level - groundAt(at.x, at.z))) * lerp(0.7, 1, v)); });
    return level;
  }

  /** A mat of tiny rosettes grown into a dome, starred with flowers: a cushion plant. */
  dome(at: Vector3, R: number, colour: Color, flower: Color, salt: number) {
    const { w, s } = this, high = R * 0.5, from = w.index.length, first = w.count, lump = (x: number, z: number) => 1 + 0.12 * wob(x * 5 / R, z * 5 / R, salt);
    const skin = (x: number, z: number) => { const d = Math.hypot(x, z) / R; return high * Math.sqrt(Math.max(0, 1 - d * d)) * lump(x, z); };
    this.still({ colour: colour.clone().multiplyScalar(0.28), layer: 'velvet', repeat: 0.2, thick: 0.2, gloss: 0.1 });
    w.grid(36, 14, [R * 6, R], (u, v, out) => { const a = u * TAU, x = Math.cos(a) * R * v, z = Math.sin(a) * R * v; out.set(at.x + x, at.y - 0.02 + skin(x, z), at.z + z); }, true);
    treadOn(w, from);
    const n = V(0, 0, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0), c = V(0, 0, 0), d = V(0, 0, 0), sd = V(0, 0, 0);
    const N = 560;
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996, e = Math.sqrt((i + 0.5) / N) * 0.98, x = Math.cos(a) * R * e, z = Math.sin(a) * R * e, bloom = s.u('e.bloom', i) < 0.12, z0 = R * (bloom ? 0.062 : 0.05) * lerp(0.8, 1.2, s.u('e.rosR', i));
      n.set(skin(x - 0.02, z) - skin(x + 0.02, z), 0.04, skin(x, z - 0.02) - skin(x, z + 0.02)).normalize();
      t1.set(1, 0, 0).addScaledVector(n, -n.x).normalize(); t2.crossVectors(n, t1);
      c.set(at.x + x, at.y - 0.02 + skin(x, z), at.z + z);
      const per = bloom ? 5 : 7;
      this.still({ colour: bloom ? flower : colour.clone().multiplyScalar(lerp(0.75, 1.25, s.u('e.rosC', i))), layer: 'wax', grain: 0.2, gloss: 0.35, thick: bloom ? 0.004 : 0.012 });
      if (bloom) c.addScaledVector(n, z0 * 0.7);
      for (let j = 0; j < per; j++) {
        const b = j / per * TAU + i, up = bloom ? 0.12 : 0.55;
        d.copy(t1).multiplyScalar(Math.cos(b)).addScaledVector(t2, Math.sin(b)).multiplyScalar(1 - 0.35 * up).addScaledVector(n, up).normalize(); sd.crossVectors(d, n).normalize();
        w.grid(2, 3, [z0, z0], (u, v, out) => { const wd = (u * 2 - 1) * z0 * (bloom ? 0.36 : 0.24) * Math.sin(Math.PI * clamp01(0.12 + 0.84 * v ** (bloom ? 1.6 : 0.8))); out.copy(c).addScaledVector(d, z0 * v).addScaledVector(sd, wd).addScaledVector(n, z0 * (0.18 * v * v + 0.1 * Math.abs(u * 2 - 1))); }, false,
          (ink, _u, v) => { ink.colour.multiplyScalar(bloom ? lerp(0.75, 1.08, v) : lerp(0.45, 1.15, v)); });
      }
      if (bloom) { this.still({ colour: oklch(0.82, 0.15, 95), layer: 'wax', grain: 0, gloss: 0.3, thick: 0.01 }); w.ball(c.addScaledVector(n, z0 * 0.1), z0 * 0.17, { detail: 3 }); }
    }
    this.stands(first, at);
    this.block(at, R, at.y + high);
  }

  /**
   * Dried mud: the cells between shrinking cracks, each a plate that dished as it dried. The plates
   * lie on the crust, and are walked on.
   */
  *mud(at: Vector3, across: number, size: number, colour: Color, salt: number, curl: number): Slices<void> {
    const { w, s } = this, n = Math.ceil(across / size), seeds: [number, number][] = [], from = w.index.length;
    const cell = (i: number, j: number) => { const k = (i + 20) * 47 + j + 20 + Math.round(salt * 100); return [(i + 0.5 * (j & 1) + 0.62 * s.s('e.mudX', k)) * size, (j * 0.87 + 0.58 * s.s('e.mudZ', k)) * size] as [number, number]; };
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const c = cell(i, j); if (Math.hypot(c[0], c[1]) < across * (0.75 + 0.25 * Math.sin(Math.atan2(c[1], c[0]) * 3 + salt))) seeds.push(c); }
    for (const [q, [cx, cz]] of seeds.entries()) {
      if (w.due()) yield;
      const near: [number, number, number][] = [];
      for (let j = -n - 1; j <= n + 1; j++) for (let i = -n - 1; i <= n + 1; i++) { const [x, z] = cell(i, j), d = Math.hypot(x - cx, z - cz); if (d > 1e-4 && d < size * 2.6) near.push([(x - cx) / d, (z - cz) / d, d / 2]); }
      // Every row of a plate asks the same angles.
      const rim = new Map<number, number>();
      const crack = (a: number) => { const c = Math.cos(a), e = Math.sin(a); let soft = 0; for (const [x, z, d] of near) { const k = c * x + e * z; if (k > 0.05) soft += (k / d) ** 22; } return Math.min(size, soft ** (-1 / 22)) * 0.955 * (1 + 0.02 * wob(a * 6, q, salt)); };
      const edge = (a: number) => { let r = rim.get(a); if (r === undefined) rim.set(a, r = crack(a)); return r; };
      const lift = curl * lerp(0.4, 1.3, s.u('e.mudUp', q)), px = at.x + cx, pz = at.z + cz, thick = size * 0.075, tilt = 0.06 * s.s('e.mudT', q), base = groundAt(px, pz);
      this.still({ colour: colour.clone().multiplyScalar(lerp(0.88, 1.12, s.u('e.mudC', q))), layer: 'stone', repeat: 0.35, grain: 0.7, gloss: 0.12, thick: 0.1 });
      w.grid(40, 11, [size * 3, size * 0.7], (u, v, out) => {
        const a = u * TAU, r = edge(a), top = v < 0.72, f = top ? v / 0.72 : 1 - (v - 0.72) * 0.9, e = f * r;
        out.set(px + Math.cos(a) * e, 0, pz + Math.sin(a) * e);
        const dish = lift * size * f ** 3.2 + tilt * e * Math.cos(a) + 0.004 * wob(e * 26, a * 3, q);
        out.y = Math.max(groundAt(out.x, out.z) - 0.004, base + dish + (top ? thick * (1 - 0.35 * f ** 14) : thick * (0.65 - (v - 0.72) / 0.28 * 0.75)));
      }, true, (ink, _u, v) => { ink.colour.multiplyScalar(v > 0.72 ? 0.62 : lerp(0.94, 1.1, v)); });
    }
    treadOn(w, from);
  }

  /** A root that dives in and out of the soil. */
  root(at: Vector3, yaw: number, L: number, r: number, colour: Color, salt: number) {
    const { w } = this, from = w.index.length, dir = V(Math.cos(yaw), 0, Math.sin(yaw)), side = V(-dir.z, 0, dir.x);
    // It winds: moved aside, whole, until it leaves the foot of a plant alone.
    for (let i = 0; i < 40 && this.crosses(at, dir, L, L * 0.09 + r); i++) at = at.clone().addScaledVector(side, (at.x * side.x + at.z * side.z < 0 ? -1 : 1) * 0.05);
    this.still({ colour, layer: 'bark', repeat: 0.2, grain: 1, gloss: 0.3, thick: 0.05 });
    w.tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11, p = at.clone().addScaledVector(dir, (t - 0.5) * L).addScaledVector(side, L * 0.09 * wob(t * 5, salt, salt)); p.y = groundAt(p.x, p.z) + r * (0.1 + 0.55 * Math.sin(t * 9 + salt)); return p; }), (t) => r * (1.05 - 0.75 * t), { rows: 70, radial: 10, up: UP, lump: (u, t) => 0.12 * wob(u * 6, t * 40, salt) });
    treadOn(w, from);
  }
}

/** Leaves on the stage, flat enough to walk over, and curled ones round it. */
function* fallen(k: Kit, n: number, colours: readonly (readonly number[])[], shapes: readonly ('beech' | 'oak' | 'birch')[], o: { wet?: number; lace?: number; size?: number; flat?: number } = {}): Slices<void> {
  const { s } = k;
  for (let i = 0; i < n; i++) {
    if (k.w.due()) yield;
    const a = i * 2.39996 + s.u('e.leafA') * TAU, on = i < (o.flat ?? 2), d = on ? lerp(0.25, 0.75, s.u('e.leafD', i)) : lerp(1.05, 2.3, s.u('e.leafD', i)), at = k.spot(Math.cos(a) * d, Math.sin(a) * d * (on ? 0.8 : 1));
    const L = lerp(0.5, 1.05, s.u('e.leafL', i)) * (o.size ?? 1) * (on ? 0.85 : 1);
    if (!on) k.aside(at, L * 0.45);
    const low = k.ahead(at), eaten = s.u('e.leafE', i) < (o.lace ?? 0.3);
    k.leaf(at, s.u('e.leafY', i) * TAU, L, { colour: tone(colours[Math.floor(s.u('e.leafC', i) * colours.length)]), shape: s.pick('e.leafS', shapes, i), salt: s.u('e.leafK', i) * 20, wet: o.wet, curl: on ? 0.012 : low ? 0.03 : s.range('e.curl', 0.03, 0.17, i), bow: on ? 0.008 : low ? 0.015 : s.range('e.bow', 0.01, 0.12, i), lace: eaten ? (on ? 0.5 : s.pick('e.lace', [0.5, 1.5, 1.8], i)) : 0 });
  }
}
/** Stones round the stage, and pebbles small enough to step on upon it. */
function* stones(k: Kit, n: number, colours: readonly (readonly number[])[], o: { wet?: number; big?: number; flat?: number } = {}): Slices<void> {
  const { s } = k;
  for (let i = 0; i < n; i++) {
    if (k.w.due()) yield;
    const a = i * 2.39996 + s.u('e.rockA') * TAU, on = i % 3 === 0, z = on ? s.range('e.rockZ', 0.025, 0.055, i) : s.range('e.rockZ', 0.07, o.big ?? 0.22, i), d = on ? lerp(0.15, 1, s.u('e.rockD', i)) : lerp(1.1, 2.4, s.u('e.rockD', i));
    const at = k.spot(Math.cos(a) * d, Math.sin(a) * d);
    if (!on) k.aside(at, z * 1.3);
    k.rock(at, z, tone(colours[Math.floor(s.u('e.rockC', i) * colours.length)]), s.u('e.rockK', i) * 30, { wet: o.wet, flat: (o.flat ?? 0.6) * s.range('e.rockF', 0.8, 1.2, i), tread: on });
  }
}

const GREY = [[0.5, 0.012, 250], [0.56, 0.025, 75], [0.4, 0.015, 220], [0.62, 0.012, 90]] as const;

/** The large thing behind the stage: a branch across the frame, higher on its own side. */
function* fallenBranch(k: Kit, r: number, o: Omit<Parameters<Kit['branch']>[4], 'salt' | 'rise'>, d = 1.7): Slices<void> {
  // Behind a plant, which does not move away from it, it lies farther off and softer.
  if (k.rooted) d += 0.55;
  const { s, side } = k, yaw = k.heading(side * s.range('e.logY', 0.1, 0.42)), L = s.range('e.logL', 3.4, 4.6), x = side * s.range('e.logX', 0.15, 0.6);
  // The whole of it stands back from the way, not only its middle.
  let at = k.spot(x, d);
  const salt = 1 + s.u('e.logK') * 9;
  for (let i = 1; i < 90; i++) {
    let room = Infinity;
    for (let t = 0; t <= 1; t += 0.05) { const j = Math.min(4, Math.floor(t * 5)), f = t * 5 - j, b = L * BEND * lerp(Math.sin(j * 1.9 + salt), Math.sin((j + 1) * 1.9 + salt), f); room = Math.min(room, k.clear(at.x + yaw.x * (t - 0.5) * L - yaw.z * b, at.z + yaw.z * (t - 0.5) * L + yaw.x * b)); }
    if (room > r * 1.25) break;
    at = k.spot(x, d + i * 0.05);
  }
  k.branch(at, Math.atan2(yaw.z, yaw.x), L, r, { ...o, salt });
  if (k.w.due()) yield;
}

const SCENES: Record<PlaceName, (k: Kit) => Slices<void>> = {
  // Under an old beech: a mossed branch, leaves gone to lace, bonnets against the light.
  *overcast(k) {
    const { s, side } = k;
    yield* fallenBranch(k, s.range('e.logR', 0.2, 0.32), { colour: oklch(0.36, 0.035, 60), moss: 0.9, shelf: s.chance('e.shelf', 0.6) ? oklch(0.66, 0.06, 70) : undefined });
    for (let i = 0; i < 4; i++) k.twig(k.spot(s.s('e.twX', i) * 1.5, s.s('e.twZ', i) * 1.2), s.u('e.twY', i) * TAU, s.range('e.twL', 0.5, 1.3, i), s.range('e.twR', 0.01, 0.022, i), oklch(0.34, 0.035, 55), i * 3.3 + side);
    yield* fallen(k, 9, BROWNS, ['beech', 'beech', 'oak'], { lace: 0.45 });
    k.troop(k.stand(k.spot(-side * 1.05, 0.95), 0.2), s.int('e.troop', 2, 5), s.range('e.troopH', 0.32, 0.55), s.pick('e.troopC', [oklch(0.72, 0.09, 65), oklch(0.7, 0.05, 40), oklch(0.8, 0.05, 90)]), 1.7);
    k.grass(k.stand(k.spot(side * 1.1, -2.2), 0.15), 9, 0.7, oklch(0.5, 0.11, 128), oklch(0.7, 0.1, 110), 4.1);
    k.leaf(k.spot(-side * 0.95, -2.3), s.u('e.nearY') * TAU, 1.1, { colour: tone(s.pick('e.nearC', BROWNS)), shape: 'oak', curl: 0.12, bow: 0.08, salt: 5.5, tread: false });
    yield* stones(k, 7, GREY);
  },
  // A gap in the pines at evening: needles on the moss, bark plates, a cone's worth of light.
  *glade(k) {
    const { s, side } = k;
    k.needles(90, oklch(0.46, 0.1, 52), 0.55);
    const plate = k.aside(k.spot(side * 0.75, 1.35), 0.45), lie = k.heading(s.range('e.barkY', -0.4, 0.4));
    k.bark(plate, Math.atan2(lie.z, lie.x), s.range('e.barkL', 1.1, 1.5), 0.3, oklch(0.4, 0.07, 42), 3.3, false);
    k.bark(k.spot(-side * 1.5, 0.5), s.u('e.barkZ') * TAU, 0.55, 0.14, oklch(0.42, 0.075, 40), 7.1);
    yield* fallenBranch(k, s.range('e.logR', 0.14, 0.2), { colour: oklch(0.38, 0.05, 45), moss: 0.35 }, 2.5);
    for (let i = 0; i < 3; i++) k.twig(k.spot(s.s('e.twX', i) * 1.3, s.s('e.twZ', i) * 1.1), s.u('e.twY', i) * TAU, s.range('e.twL', 0.5, 1.1, i), s.range('e.twR', 0.01, 0.02, i), oklch(0.36, 0.05, 48), i * 2.9);
    k.troop(k.stand(k.spot(-side * 0.95, 1.15), 0.2), s.int('e.troop', 1, 3), s.range('e.troopH', 0.35, 0.6), s.pick('e.troopC', [oklch(0.66, 0.15, 50), oklch(0.78, 0.11, 80)]), 2.6);
    k.grass(k.stand(k.spot(-side * 1.1, -2.2), 0.15), 9, 0.75, oklch(0.52, 0.11, 118), oklch(0.72, 0.12, 95), 6.6, 0.5);
    k.bark(k.spot(side * 1, -2.35), 0.4 * side, 0.9, 0.2, oklch(0.42, 0.075, 40), 9.1, false);
    yield* fallen(k, 4, BROWNS, ['beech', 'oak'], { flat: 1 });
  },
  // Birches in autumn fog: the white branch, a floor of large leaves, seeds everywhere.
  *birch(k) {
    const { s, side } = k;
    yield* fallenBranch(k, s.range('e.logR', 0.16, 0.24), { colour: oklch(0.82, 0.018, 75), birch: true, shelf: s.chance('e.shelf', 0.5) ? oklch(0.6, 0.06, 60) : undefined });
    for (let i = 0; i < 4; i++) k.twig(k.spot(s.s('e.twX', i) * 1.4, s.s('e.twZ', i) * 1.2), s.u('e.twY', i) * TAU, s.range('e.twL', 0.6, 1.3, i), s.range('e.twR', 0.009, 0.017, i), oklch(0.27, 0.035, 35), i * 3.1);
    yield* fallen(k, 22, RUSTS, ['birch', 'birch', 'beech'], { lace: 0.28, size: 0.9, flat: 5, wet: 0.3 });
    k.leaf(k.spot(side * 1, -2.3), s.u('e.nearY') * TAU, 1.05, { colour: tone(s.pick('e.nearC', RUSTS)), shape: 'birch', curl: 0.14, bow: 0.1, salt: 5.5, tread: false });
    k.leaf(k.spot(-side * 0.8, -2.6), s.u('e.nearZ') * TAU, 0.9, { colour: tone(s.pick('e.nearD', RUSTS)), shape: 'beech', curl: 0.1, bow: 0.1, salt: 8.5, tread: false });
    k.birchSeed(90);
    if (s.chance('e.troopIs', 0.7)) k.troop(k.stand(k.spot(-side * 1.05, 1.05), 0.2), s.int('e.troop', 2, 4), s.range('e.troopH', 0.3, 0.5), oklch(0.62, 0.12, 48), 3.2);
  },
  // A meadow before the sun is on it: grass bent with dew, last year's straw, clover height.
  *dawn(k) {
    const { s, side } = k, green = oklch(0.5, 0.1, 132), straw = oklch(0.72, 0.08, 85);
    k.grass(k.stand(k.spot(side * 0.85, 1.45), 0.4), 20, 1.25, green, straw, 1.1, 0.5);
    k.grass(k.stand(k.spot(-side * 1.2, 2), 0.45), 20, 1.5, green, straw, 2.2, 0.35);
    k.grass(k.stand(k.spot(side * 1.7, 0.5), 0.25), 12, 0.8, green, straw, 3.3, 0.6);
    k.grass(k.stand(k.spot(-side * 1.45, -2.1), 0.15), 12, 0.7, green, straw, 4.4, 0.7);
    k.grass(k.stand(k.spot(side * 1.25, -1.8), 0.15), 7, 0.55, green, straw, 7.7, 0.7);
    k.grass(k.stand(k.spot(side * 0.1, 3.2), 0.15), 26, 1.7, green, straw, 9.1, 0.3);
    for (let i = 0; i < 7; i++) k.twig(k.spot(s.s('e.twX', i) * 1.4, s.s('e.twZ', i) * 1.2), s.u('e.twY', i) * TAU, s.range('e.twL', 0.7, 1.5, i), s.range('e.twR', 0.008, 0.013, i), straw, i * 0.63 + 3.9);
    yield* fallen(k, 4, BROWNS, ['beech', 'birch'], { wet: 0.6, flat: 1, lace: 0.5 });
    k.troop(k.stand(k.spot(-side * 0.95, 0.9), 0.2), s.int('e.troop', 1, 3), s.range('e.troopH', 0.4, 0.7), oklch(0.8, 0.06, 70), 2.1);
    yield* stones(k, 5, GREY, { big: 0.14 });
  },
  // Rainforest floor: black wood, roots, standing water, everything shining.
  *rain(k) {
    const { s, side } = k;
    yield* fallenBranch(k, s.range('e.logR', 0.19, 0.27), { colour: oklch(0.36, 0.035, 62), moss: 1, shelf: s.chance('e.shelf', 0.7) ? s.pick('e.shelfC', [oklch(0.72, 0.13, 65), oklch(0.68, 0.05, 80), oklch(0.6, 0.12, 40)]) : undefined }, 1.8);
    k.root(k.spot(-side * 0.3, 1.2), s.u('e.rootY') * 0.8 + 0.2, 3.4, 0.045, oklch(0.3, 0.04, 45), 2.2);
    k.root(k.spot(side * 0.5, -1.3), s.u('e.rootZ') * 0.8 + 2.4, 3, 0.03, oklch(0.32, 0.045, 48), 5.2);
    yield* fallen(k, 8, [[0.34, 0.06, 55], [0.42, 0.08, 60], [0.45, 0.1, 118], [0.28, 0.05, 40]], ['beech', 'beech', 'oak'], { wet: 1, lace: 0.5, size: 1.1 });
    k.pool(k.aside(k.spot(-side * 1.25, -0.55), 0.35), 0.62, 0.03, oklch(0.3, 0.04, 80));
    k.leaf(k.spot(side * 0.95, -2.3), s.u('e.nearY') * TAU, 1.3, { colour: oklch(0.42, 0.09, 122), shape: 'beech', curl: 0.1, bow: 0.12, wet: 1, salt: 5.5, tread: false });
    k.troop(k.stand(k.spot(-side * 1, 1), 0.2), s.int('e.troop', 3, 6), s.range('e.troopH', 0.35, 0.6), s.pick('e.troopC', [oklch(0.78, 0.06, 95), oklch(0.7, 0.13, 45), oklch(0.72, 0.06, 230)]), 1.3);
    yield* stones(k, 7, [[0.36, 0.015, 200], [0.42, 0.02, 90]], { wet: 0.9 });
  },
  // The mouth of a cave: water-worn stones, a film of water, threads of root come through the roof.
  *cave(k) {
    const { s, side } = k, amber = [[0.46, 0.05, 62], [0.55, 0.055, 72], [0.34, 0.02, 230], [0.6, 0.03, 80]] as const;
    k.rock(k.aside(k.spot(side * 0.75, 1.75), 0.75), s.range('e.bigR', 0.5, 0.7), tone(amber[0]), 3.1, { flat: 0.62, wet: 0.5, tread: false });
    k.rock(k.aside(k.spot(-side * 1.35, 2.1), 0.5), s.range('e.bigS', 0.3, 0.45), tone(amber[2]), 8.3, { flat: 0.8, wet: 0.6, tread: false });
    k.pool(k.aside(k.spot(-side * 0.9, -0.95), 0.4), 0.95, 0.02, oklch(0.4, 0.045, 65));
    k.rock(k.spot(side * 1.05, -2.3), 0.3, tone(amber[1]), 11.3, { flat: 0.55, wet: 0.8, tread: false });
    yield* stones(k, 26, amber, { wet: 0.75, big: 0.24, flat: 0.5 });
    k.root(k.spot(side * 0.2, 1.1), s.u('e.rootY') * 0.9, 3.6, 0.026, oklch(0.42, 0.06, 50), 1.2);
    k.root(k.spot(-side * 0.4, 0.6), s.u('e.rootZ') * 0.9 + 1.2, 2.6, 0.017, oklch(0.46, 0.06, 55), 4.4);
    k.troop(k.stand(k.spot(-side * 0.95, 1.1), 0.2), s.int('e.troop', 2, 4), s.range('e.troopH', 0.25, 0.45), oklch(0.86, 0.02, 90), 2.9);
    yield* fallen(k, 3, [[0.3, 0.04, 50], [0.36, 0.05, 55]], ['oak', 'beech'], { wet: 0.9, lace: 0.8, flat: 1 });
  },
  // Scree above the trees: a cushion plant in flower, frost-split stones with lichen on them.
  *alp(k) {
    const { s, side } = k, rock = [[0.6, 0.008, 250], [0.68, 0.014, 85], [0.46, 0.012, 255], [0.54, 0.03, 60]] as const, bloom = s.pick('e.bloomC', [oklch(0.7, 0.16, 352), oklch(0.94, 0.02, 95), oklch(0.58, 0.16, 285), oklch(0.75, 0.12, 330)]);
    const R = s.range('e.domeR', 0.42, 0.58);
    k.dome(k.aside(k.spot(side * 0.7, 1.4), R * 1.05), R, oklch(0.5, 0.1, 128), bloom, 2.2);
    if (k.w.due()) yield;
    if (s.chance('e.dome2', 0.6)) k.dome(k.aside(k.spot(-side * 1.35, 0.7), 0.3), 0.26, oklch(0.52, 0.09, 122), bloom, 6.1);
    if (k.w.due()) yield;
    k.rock(k.aside(k.spot(-side * 0.9, 2.1), 0.7), s.range('e.bigR', 0.42, 0.62), tone(rock[0]), 5.7, { flat: 0.75, tread: false });
    k.rock(k.aside(k.spot(side * 1.05, -2.3), 0.3), 0.32, tone(rock[2]), 9.9, { flat: 0.6, tread: false });
    yield* stones(k, 24, rock, { big: 0.26, flat: 0.5 });
    k.grass(k.stand(k.spot(-side * 1.15, 1.15), 0.2), 9, 0.5, oklch(0.55, 0.08, 118), oklch(0.75, 0.08, 85), 3.4, 0.4);
    for (let i = 0; i < 2; i++) k.twig(k.spot(s.s('e.twX', i) * 1.2, s.s('e.twZ', i)), s.u('e.twY', i) * TAU, s.range('e.twL', 0.4, 0.8, i), 0.012, oklch(0.55, 0.02, 80), i * 3.7);
  },
  // A dry pan at the end of the day: mud that cracked and curled, wind-cut stones, dead grass.
  *desert(k) {
    const { s, side } = k, sand = oklch(0.68, 0.065, 58), rock = [[0.5, 0.06, 45], [0.62, 0.045, 65], [0.36, 0.02, 40], [0.7, 0.04, 75]] as const;
    yield* k.mud(k.aside(k.spot(side * 0.55, 1.55), 0.75), 1.05, s.range('e.mudS', 0.26, 0.36), sand, 1 + s.u('e.mudK') * 9, 0.15);
    yield* k.mud(k.spot(-side * 0.45, -0.3), 0.55, s.range('e.mudS2', 0.2, 0.28), sand, 12 + s.u('e.mudK') * 9, 0.05);
    k.rock(k.aside(k.spot(-side * 1.05, 1.7), 0.55), s.range('e.bigR', 0.34, 0.5), tone(rock[0]), 4.4, { flat: 0.72, tread: false });
    k.rock(k.aside(k.spot(-side * 1.05, -2.3), 0.25), 0.3, tone(rock[1]), 7.4, { flat: 0.55, tread: false });
    yield* stones(k, 14, rock, { big: 0.17 });
    k.grass(k.stand(k.spot(side * 1.2, 0.85), 0.2), 15, 0.75, oklch(0.62, 0.075, 75), oklch(0.76, 0.07, 82), 5.4, 0.55);
    for (let i = 0; i < 3; i++) k.twig(k.spot(s.s('e.twX', i) * 1.2, s.s('e.twZ', i)), s.u('e.twY', i) * TAU, s.range('e.twL', 0.6, 1.2, i), s.range('e.twR', 0.01, 0.02, i), oklch(0.6, 0.03, 70), i * 4.1 + 1);
  },
  // Night in the wood: the bonnets have their own light, and the branch only an edge.
  *night(k) {
    const { s, side } = k, glow = s.pick('e.glowC', [oklch(0.82, 0.12, 165), oklch(0.78, 0.11, 200), oklch(0.85, 0.13, 135)]);
    yield* fallenBranch(k, s.range('e.logR', 0.2, 0.3), { colour: oklch(0.4, 0.03, 80), moss: 0.9 });
    k.troop(k.stand(k.spot(side * 0.9, 1.15), 0.25), s.int('e.troop', 4, 7), s.range('e.troopH', 0.4, 0.7), glow, 1.9, 0.34);
    k.troop(k.stand(k.spot(-side * 1.35, 1.6), 0.2), 3, 0.35, glow, 5.3, 0.3);
    k.troop(k.stand(k.spot(-side * 1.05, -2.1), 0.15), 3, 0.42, glow, 8.3, 0.3);
    for (let i = 0; i < 3; i++) k.twig(k.spot(s.s('e.twX', i) * 1.4, s.s('e.twZ', i) * 1.1), s.u('e.twY', i) * TAU, s.range('e.twL', 0.5, 1.2, i), s.range('e.twR', 0.01, 0.02, i), oklch(0.34, 0.03, 60), i * 3.3);
    yield* fallen(k, 7, [[0.36, 0.05, 60], [0.42, 0.06, 75]], ['beech', 'oak'], { wet: 0.5, lace: 0.5 });
    k.grass(k.stand(k.spot(side * 1.15, -2.1), 0.15), 9, 0.65, oklch(0.42, 0.08, 150), oklch(0.6, 0.07, 140), 4.8);
    yield* stones(k, 6, GREY);
  },
};

/** What a plant keeps free: its foot, with the leaves that lie round it, and the air its lower half takes up. `least` is what it has already laid there itself. */
export function plot(outline: Vector3[], least: number): Way {
  let wide = least, feel = 0, tall = 0;
  for (const p of outline) {
    const d = Math.hypot(p.x, p.z);
    if (p.y < 0.16) wide = Math.max(wide, d);
    if (p.y < 0.6) feel = Math.max(feel, d);
    tall = Math.max(tall, p.y);
  }
  return { points: [V(0, 0, 0)], wide, feel, rooted: Math.max(0.3, tall) };
}

/** Weaves the place round the animal, or a plant. Returns the moss that grows on its fallen branch, and which thing that is. */
export function* furnish(w: Weave, s: Seed, place: PlaceName, outline: Vector3[], way: Way | undefined, view: Vector3, meal = false): Slices<{ tufts: Tuft[]; ridden: number }> {
  let E = 0.5;
  for (const p of outline) E = Math.max(E, Math.hypot(p.x, p.z));
  // What is tall is seen from farther off: its place is as wide as its frame.
  E = Math.max(E, 0.42 * (way?.rooted ?? 0));
  const k = new Kit(w, s, E, way, view);
  w.framed = false;
  if (meal) for (let i = 0; i < 2; i++) {
    const L = s.range('e.mealL', 0.4, 0.62, i), at = k.aside(k.spot(k.side * (i ? -1.05 : 0.9), i ? 0.35 : -0.75), L * 0.4);
    k.leaf(at, s.u('e.mealY', i) * TAU, L, { colour: oklch(0.5, 0.1, 118), shape: 'beech', curl: 0.09, bow: 0.05, lace: 0.55, salt: 31 + i * 7 });
  }
  yield* SCENES[place](k);
  return { tufts: k.tufts, ridden: k.ridden };
}

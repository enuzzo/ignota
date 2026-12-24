import { night, colonyLight } from './nocturne';
import { type Vector3, DoubleSide, Group, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, mix, positionGeometry, sin as wave, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { Fresh } from '../catalog';
import type { Tier } from '../../render/pacer';
import type { N } from '../../tsl';
import { current, vibration } from '../current';
import { sea } from '../light';
import { planting, withinPanes } from './planting';
import { creepingMat } from './runner';
import { Surface, Relief, PI, abs, cos, sin, step, noise, hill, min } from './field';
import { channel } from './ground';
import type { Bed } from './stone';
import { daylight } from './daylight';

type Habit = 'mini' | 'vivipara';
function carpet(name: Habit, records: number[], shadow = false) {
  const tall = name === 'vivipara';
  const form = (near: boolean) => {
    const strip = new Surface();
    strip.grid(near ? 2 : 1, tall ? (near ? 19 : 9) : near ? 6 : 2, (s, t) => {
      const width = (1 - t ** (tall ? 5 : 2)) ** 0.66;
      const flange=night ? (tall ? 1.48-.78*cos(5*PI*t) : .74+1.32*t) : 1;
      const edge = (s * 2 - 1) * width * flange;
      strip.position.push(edge, t, edge * edge * 0.165);
    });
    return strip.geometry(false);
  };
  const full = form(true),
    distant = form(false);
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const p: N = positionGeometry,
    root: N = attribute('root', 'vec4');
  const g: N = attribute('gesture', 'vec4'),
    green: N = attribute('green', 'vec4');
  const h = p.y,
    end = h.mul(h);
  const side = p.x.mul(g.z);
  const radial = night ? end.mul(g.w).add(wave(h.mul(6.1).add(green.z)).mul(root.w).mul(end).mul(tall?.12:.18)) : end.mul(g.w);
  const lean = root.w
    .mul(tall ? 0.103 : 0.158)
    .mul(end)
    .mul(
      wave(root.x.mul(4.61).add(root.z.mul(2.29)))
        .mul(0.59)
        .add(0.56)
    );
  const dx = g.x.mul(radial).add(g.y.mul(side)).add(lean);
  const dz = g.y.mul(radial).sub(g.x.mul(side));
  const dy = root.w.mul(h).add(p.z.mul(g.z)).sub(end.mul(green.w));
  const flow = current(root.xyz.add(vec3(dx, dy.max(0.125), dz)), tall);
  const ripple = vibration(flow, green.z, h, tall ? 2.141 : 3.35, tall ? 3.81 : 1.49);
  const wake = flow.xz.mul(tall ? 0.876 : 0.575).add(g.yx.mul(ripple).mul(tall ? 0.267 : 0.143));
  const bend = wake.mul(end).mul(root.w);
  // A lateral excursion spends length and lowers the tip.
  const sink = bend.dot(bend).mul(0.58).div(root.w.max(0.047));
  const torsion = side
    .mul(ripple)
    .mul(tall ? 2.71 : 1.3)
    .mul(h);
  mat.positionNode = withinPanes(root.xyz.add(vec3(dx.add(bend.x), dy.sub(sink).add(torsion), dz.add(bend.y))));
  const stem = tall ? vec3(0.008, 0.055, 0.016) : vec3(0.005, 0.044, 0.002);
  const tip = tall ? vec3(0.178, 0.374, 0.076) : vec3(0.219, 0.575, 0.039);
  const fade = smoothstep(0.06, 1, h);
  const hue = mix(stem, tip, fade.mul(0.76).add(green.y.mul(0.28)));
  const variation = vec3(green.y.mul(0.92).add(0.41), green.y.mul(0.83).add(0.62), green.y.mul(-0.33).add(1.36));
  const ridge = float(1).sub(smoothstep(0.02, 0.12, p.x.abs()));
  const glow = p.x.mul(0.24).add(ridge.mul(0.19)).add(0.98).mul(green.z.mul(0.076).add(0.7));
  const access = green.x.mul(h.pow(1.51).mul(0.86).add(0.14));
  const colour = daylight(hue.mul(variation).mul(glow), access, float(0.66).add(g.y.mul(0.18)), 0.52);
  mat.colorNode = tall
    ? colour.add(
        sea
          .mul(shadow ? vec3(0.012, 0.015, 0.013) : vec3(0.28, 0.361, 0.32))
          .mul(h.pow(3.6))
          .mul(green.y.add(0.47))
      )
    : colour;
  if (night) {
    const tips = smoothstep(tall ? 0.81 : 0.64, 1, h).mul(smoothstep(0.54, 0.99, g.y));
    mat.colorNode = colour.add(colonyLight(tips.mul(tall ? 0.54 : 1.15)));
  }
  return planting(name, records, mat, distant, full, ['root', 'gesture', 'green'], tall ? 1.23 : 0.39);
}

/**
 * A lawn grows in cushions: every runner makes a tuft, the oldest stand in its middle, and between
 * two tufts it is dark. How far a place is from the edge of its cushion, where the middle lies, and
 * the cushion's own number from 0 to 1.
 */
const CUSHION = 0.4;
function cushion(x: number, z: number) {
  const i = Math.floor(x / CUSHION),
    j = Math.floor(z / CUSHION);
  let first = 9,
    second = 9,
    cx = x,
    cz = z,
    own = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const key = a * 137 + b;
      const px = (a + 0.12 + 0.76 * unitAt(4021, key, 0)) * CUSHION,
        pz = (b + 0.12 + 0.76 * unitAt(4021, key, 1)) * CUSHION;
      const d = Math.hypot(x - px, z - pz) / (0.8 + 0.4 * unitAt(4021, key, 2));
      if (d < first) {
        second = first;
        first = d;
        cx = px;
        cz = pz;
        own = unitAt(4021, key, 3);
      } else if (d < second) second = d;
    }
  const edge = step(0, 0.17, second - first),
    away = Math.hypot(x - cx, z - cz) || 1;
  return { dome: edge * (1 - 0.35 * min(1, first / CUSHION)), out: min(1, away / (0.5 * CUSHION)), ux: (x - cx) / away, uz: (z - cz) / away, own };
}

/** Where a tank wants its lawn: shares from 0 to 1 over the floor, and a height. */
export interface Lawn {
  grass?: Bed;
  /** Share of that lawn that is creeping round leaves. */
  coin?: Bed;
  /** Length of the short grass, everywhere or place by place. */
  length?: number | Bed;
  /** Mass of the tall rear grass, about 0 to 1, in the rear half. */
  tall?: Bed;
}
export function meadow(layout: Fresh, bed: Bed, relief: Relief, own?: Lawn) {
  const grass: number[] = [],
    high: number[] = [],
    leaves: number[] = [];
  const group = new Group(), short = own?.length ?? 1, long = typeof short === 'number' ? () => short : short;
  for (let i = 0; i < 23500; i++) {
    const r = (slot: number) => unitAt(1266, i, slot);
    const x = 11.965 * (r(0) - 0.5),
      z = 4.947 * (r(1) - 0.5);
    const y = bed(x, z);
    if (relief.top(x, z) > y + 0.055) continue;
    const bank = own ? own.grass?.(x, z) ?? 0 : layout !== 'ryuboku' ? 1 : step(-0.07, 0.28, channel(x, z));
    if (r(2) > bank) continue;
    const tuft = cushion(x, z);
    const sky = relief.access(x, y + 0.116, z) * (0.5 + 0.58 * tuft.dome);
    const patch = noise(x * 1.21, z * 1.6);
    const tufts = noise(3.58 * x, 3.07 * z);
    const length =
      (0.16 + 0.075 * patch + 0.057 * tufts + r(6) * 0.122) *
      (0.54 + 0.56 * step(2.5, 1.79, z)) *
      (own ? long(x, z) : layout === 'sanzon' ? 1.32 + 0.49 * patch : 1) *
      (0.6 + 0.62 * tuft.dome);
    const colour = 0.3 + patch * 0.27 + tufts * 0.12 + 0.24 * tuft.own + 0.16 * tuft.dome + 0.3 * (r(9) - 0.5);
    const coin = own ? r(8) < (own.coin?.(x, z) ?? 0) : layout === 'ryuboku' || (layout === 'iwagumi' && 0.77 * patch + 0.52 * tufts + 0.22 * r(8) > 0.382);
    if (coin) {
      const a = 2 * PI * r(12);
      const H = length * (0.299 + 0.26 * r(21)) + 0.01;
      const span = 0.044 + 0.046 * r(31);
      leaves.push(
        x,
        y - 0.014,
        z,
        H,
        cos(a),
        sin(a),
        span,
        0.032 + 0.067 * r(32),
        sky,
        colour + 0.15 * r(33),
        2 * PI * r(35),
        0.39 * (r(36) - 0.51)
      );
      continue;
    }
    for (let j = 0; j < 7; j++) {
      // Blades open away from the middle of their cushion.
      const a = 2.4 * j + r(4) * PI * 2 + r(10 + j) * 0.75,
        c = cos(a) + 1.5 * tuft.out * tuft.ux,
        d = sin(a) + 1.5 * tuft.out * tuft.uz,
        l = Math.hypot(c, d) || 1,
        u = c / l,
        v = d / l;
      const t = r(20 + j),
        rb = r(30 + j);
      const h = length * (0.48 + 0.65 * t);
      const lx = x + 0.016 * u,
        lz = z + 0.016 * v;
      if (lz > 2.473 || abs(lx) > 5.96) continue;
      const lean = h * (0.13 + 0.5 * rb + 0.3 * tuft.out);
      grass.push(lx, y - 0.026, lz, h, u, v, 0.004 + 0.003 * r(60 + j), lean, sky, colour + 0.12 * t, rb * 6.28, lean * 0.31);
    }
  }
  for (let i = 0; i < 3400; i++) {
    const r = (slot: number) => unitAt(1590, i, slot);
    const x = (r(0) - 0.5) * 11.8,
      z = -2.44 + 1.6 * r(1);
    const depth = step(-0.86, -2.21, z),
      y = bed(x, z);
    const left = hill(x, z, -4.1, -1.97, 2.64, 2.17);
    const right = hill(x, z, 4.89, -1.88, 1.65, 2.04);
    const mass = own ? own.tall?.(x, z) ?? 0 :
      layout === 'sanzon'
        ? 0.59 * hill(x, z, 2.3, -1.93, 2.68, 1.49)
        : layout === 'iwagumi'
          ? left + 0.48 * right
          : 0.86 * left + 0.477 * right;
    if (mass < 0.05 || r(3) > 0.16 + 0.59 * mass || relief.top(x, z) > y + 0.16) continue;
    const h = (0.22 + mass * 2.22) * (0.51 + 0.49 * depth) * (0.59 + 0.53 * r(4)) + 0.23 * noise(x * 2, z * 2);
    for (let j = 0; j < 4; j++) {
      const a = r(6 + j) * 2 * PI;
      const len = min(2.69 - y, h * (0.68 + 0.44 * r(10 + j)));
      high.push(
        x,
        y - 0.034,
        z,
        len,
        cos(a),
        sin(a),
        0.005 + 0.006 * r(15 + j),
        len * (0.07 + 0.195 * r(20 + j)),
        0.44 + 0.83 * r(31),
        0.29 + 0.55 * r(34 + j),
        r(40 + j) * 6.28,
        len * r(51 + j) * 0.11
      );
    }
  }
  const layers = [carpet('mini', grass), creepingMat(leaves), carpet('vivipara', high, layout === 'sanzon')];
  for (const l of layers) if (l.mesh.count) group.add(l.mesh, l.lens);
  return {
    group,
    quality(tier: Tier) {
      for (const l of layers) l.density(tier);
    },
    focus(zoom: number, tier: Tier, eye?: Vector3) {
      for (const l of layers) l.focus(zoom, tier, eye);
    },
  };
}

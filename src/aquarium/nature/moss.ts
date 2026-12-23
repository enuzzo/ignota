import { night, colonyLight } from './nocturne';
import { DoubleSide, type Object3D, MeshBasicNodeMaterial, Vector3, type BufferGeometry } from 'three/webgpu';
import { attribute, mix, positionGeometry, sin as wave, smoothstep, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { sproutMotion } from '../current';
import { Surface, type Relief, PI, cos, noise, sin, step } from './field';
import { daylight, grain } from './daylight';
import { pearls } from './pearls';
import { planting } from './planting';

// A creeping shoot carries two staggered files of lanceolate leaves.
// Retain the blade direction and its attachment in both mesh densities.
function javaMoss(macro: boolean) {
  const shoot = new Surface();
  const bend = (t: number) => 0.043 * sin(t * 4.62) - 0.031 * t;
  shoot.grid(1, macro ? 9 : 3, (s, t) => {
    shoot.position.push(bend(t) + (2 * s - 1) * (0.014 - 0.009 * t), t, 0.053 * t);
    shoot.traits.push(s * 2 - 1, t, 0, 1);
  });
  for (let i = 0; i < 15; i++) {
    const h = 0.071 + i * 0.062,
      dir = i % 2 ? 1 : -1;
    const span = (0.162 - 0.108 * h) * (0.86 + 0.39 * unitAt(634, i));
    const thrust = (0.133 - 0.056 * h) * (0.74 + 0.57 * unitAt(326, i)) + 0.014;
    const tip = unitAt(1884, i) - 0.5;
    const advance = (s: number, t: number) => {
      const width = (0.037 - 0.014 * h) * (0.16 + 0.93 * sin(PI * t ** 0.736)) * (1 - 0.89 * t ** 4);
      const u = s * 2 - 1;
      const side = u * width * (night ? .65+1.39*t : 1);
      const p = h + t * thrust * (night ? 1.76-.83*t : 1) - side * dir * 0.49;
      const x = bend(h) + dir * span * t * (1.4 - 0.4 * t) + side;
      const z = 0.053 * h + 0.063 * t * tip + 0.033 * t * t + 0.016 * sin(t * PI) - 0.017 * u * u * sin(PI * t);
      shoot.position.push(x, p, night ? z+.11*dir*t*t : z);
      shoot.traits.push(u, t, 1, tip + 0.55);
    };
    if (macro) shoot.grid(2, 4, advance);
    else {
      const start = shoot.count;
      advance(0.5, 0);
      advance(0, 0.51);
      advance(1, 0.83);
      shoot.faces.push(start, start + 1, start + 2);
    }
  }
  return shoot.geometry(false);
}

/** How much grows where: shares of the usual cover, the highest point it reaches and the farthest back. */
export interface Growth { liverwort?: number; moss?: number; top?: number; back?: number; length?: number; /** Shoots to a tuft, 1 for a film: cushions want 3 or 4. */ thick?: number }
export function bryophytes(rock: BufferGeometry, relief: Relief, wood?: BufferGeometry, own?: Growth) {
  const thalli = new Surface(),
    distant = new Surface();
  // Flattened, translucent ribbons. The last pair forks separately on
  // either arm. The broad tip has two very shallow lobes and a notch.
  const ends: Vector3[] = [];
  function fork(x: number, y: number, z: number, angle: number, level: number, side: number) {
    const blade = level === 0 ? 0.354 : (level === 1 ? 0.331 : 0.333) * (0.96 + 0.12 * cos(angle * 7.51 + side * 2.9));
    const width = level === 0 ? 0.052 : level === 1 ? 0.044 : 0.035;
    const dx = sin(angle),
      dy = cos(angle);
    const depth = level * 0.049 * side + 0.044 * sin(5.7 * angle);
    const start = thalli.count;
    const strip = (g: Surface, s: number, t: number) => {
      const u = s * 2 - 1;
      const tip = level === 2 ? step(0.68, 1, t) : 0;
      const end = t * blade - (0.017 * step(0.47, 1, Math.abs(u)) + 0.021 * step(0.64, 0.09, Math.abs(u))) * tip;
      const curl = -side * 0.03 * sin(t * PI) * (1 + 0.18 * cos(angle * 4));
      const spread = u * width * (0.796 + 0.212 * sin(t * PI) + 0.103 * t) + curl;
      const cup = 0.017 * (u * u - 0.78) * sin(t * PI) + u * t * 0.022 * side;
      g.position.push(x + dx * end + dy * spread, y + dy * end - dx * spread, z + cup + depth * t * t);
      g.traits.push(u, t, level, side);
    };
    thalli.grid(4, level === 2 ? 5 : 3, (s, t) => strip(thalli, s, t));
    distant.grid(1, 2, (s, t) => strip(distant, s, t));
    if (level === 2) {
      ends.push(new Vector3().fromArray(thalli.position, (start + 5 * 5 + 1) * 3));
      return;
    }
    for (const dir of [-1, 1])
      fork(
        x + dx * blade * 0.91,
        y + dy * blade * 0.91,
        z + depth,
        angle * (level ? 0.716 : 0.47) + dir * (0.533 + 0.143 * cos(angle * 7.4)) + side * 0.056,
        level + 1,
        dir
      );
  }
  fork(0, 0, 0, 0, 0, 1);
  const bubbles: number[] = [];

  function growth(geo: BufferGeometry, moss: boolean) {
    const records: number[] = [];
    const vertex = geo.attributes.position,
      normal = geo.attributes.normal;
    const spot = new Vector3(),
      axis = new Vector3(),
      local = new Vector3();
    for (let i = 0; i < vertex.count; i++) {
      const r = (k: number) => unitAt(moss ? 12065 : 51222, i, k);
      spot.fromBufferAttribute(vertex, i);
      const { x, y, z } = spot;
      if (z < (own?.back ?? -1.15) || (moss ? y > (own?.top ?? 1.67) : y > (own?.top ?? -0.45)) || y < -2.33) continue;
      axis.fromBufferAttribute(normal, i);
      if (axis.z < -0.18 || axis.y < -0.36) continue;
      const field =
        noise(x * 1.53 + 13, y * 2.56 - z * 0.91) + 0.41 * noise(x * 3.524, y * 5.706 + z) + 0.17 * noise(x * 11.4, y * 9.4);
      const patch = step(moss ? 0.117 : 0.32, moss ? 0.73 : 0.98, field + axis.y * 0.281);
      if (patch < 0.07 || r(38) > (moss ? 0.47 * (own?.moss ?? 1) : 0.084 * (own?.liverwort ?? 1)) * patch) continue;
      const length = (own?.length ?? 1) * (moss ? 0.201 : 0.147) * (0.36 + 0.68 * patch) * (0.56 + 0.68 * r(4));
      const dye = 0.36 + 0.661 * r(6);
      const tufts = moss ? own?.thick ?? 1 : 1;
      for (let j = 0; j < 4 * tufts; j++) {
        // Shoots past the first four stand round them, along the bark: a cushion, not a star.
        const far = j < 4 ? 0 : 0.085 * Math.sqrt(unitAt(2207, i, j)), about = 2 * PI * unitAt(2208, i, j);
        const a = 2 * PI * r(j + 8);
        const height = length * (0.59 + 0.54 * r(16 + j));
        local.copy(axis).multiplyScalar(moss ? 0.71 : 0.54);
        local.y += 0.262 + (moss ? 0.15 : 0.33) + 0.13 * r(j + 26);
        local.x += 0.97 * cos(a) + 0.18;
        local.z += 0.76 * sin(a);
        local.normalize().multiplyScalar(height);
        const inset = Math.min(0.016, height * 0.193);
        const slide = far * cos(about) * (1 - Math.abs(axis.x)), rise = far * sin(about) * (1 - Math.abs(axis.y));
        const ax = x - axis.x * inset + slide,
          ay = y - axis.y * inset + rise,
          az = z - axis.z * inset;
        records.push(ax, ay, az, height, local.x, local.y, local.z, a, dye, patch, r(j + 41), r(j + 52));
        if (!moss && r(60 + j) < 0.24 * patch) {
          const tip = ends[Math.floor(r(65 + j) * ends.length)];
          const spread = tip.x * height * (0.73 + 0.51 * r(41 + j));
          const lean = tip.y * tip.y * height;
          const tx = ax + local.x * tip.y - sin(a) * spread;
          const ty = ay + local.y * tip.y + (r(41 + j) - 0.5) * spread - 0.21 * r(j + 52) * lean;
          const tz = az + local.z * tip.y + sin(a + 1.57) * spread + tip.z * lean;
          if (ty > y - 0.02 && Math.abs(tz) < 2.46 && Math.abs(tx) < 5.91) {
            const radius = 0.0032 + 0.0069 * r(70 + j) ** 1.81;
            const open = relief.top(tx, tz) < ty - 0.013 && relief.top(tx + 0.1, tz - 0.07) < ty + 0.13;
            bubbles.push(
              tx,
              ty,
              tz,
              radius,
              27 + r(75 + j) * 62,
              r(80 + j),
              2.14 + 2.16 * r(85 + j),
              0,
              a,
              lean,
              Number(open && r(90 + j) < 0.56),
              r(95 + j) * PI * 2
            );
          }
        }
      }
    }
    const geometry = moss ? javaMoss(false) : distant.geometry(false);
    const p: N = positionGeometry;
    const base: N = attribute('rhizoid', 'vec4'),
      tip: N = attribute('sprout', 'vec4'),
      tone: N = attribute('age', 'vec4');
    const height = p.y;
    const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
    const spread = vec3(moss ? wave(tip.w) : wave(tip.w).negate(), tone.z.sub(0.5), wave(tip.w.add(1.57)));
    const lean = height.mul(height).mul(base.w);
    const reach = moss ? p.x : p.x.mul(tone.z.mul(0.51).add(0.73));
    const rest = base.xyz
      .add(tip.xyz.mul(height))
      .add(spread.mul(base.w).mul(reach))
      .add(vec3(0, tone.w.mul(moss ? -0.61 : -0.21), p.z).mul(lean));
    mat.positionNode = rest.add(sproutMotion(rest, lean, tip.w, moss));
    const green = moss ? vec3(0.086, 0.241, 0.022) : vec3(0.263, 0.46, 0.036);
    const tissue = mix(vec3(0.009, 0.052, 0.007), green, height.pow(1.4)).mul(tone.x.mul(0.86).add(0.37));
    const age = tone.y.mul(0.44).add(0.56).mul(height.mul(0.78).add(0.37));
    if (moss) {
      const blade: N = attribute('traits', 'vec4');
      const rib = smoothstep(0.027, 0.165, blade.x.abs()).oneMinus();
      const gleam = rib.mul(0.097).add(blade.x.mul(0.18)).add(blade.y.mul(0.37)).add(0.78);
      const dye = mix(vec3(0.028, 0.052, 0.008), tissue.mul(gleam), blade.z);
      const lift = blade.w.mul(0.369).add(tone.w.mul(0.373)).add(0.37);
      mat.colorNode = daylight(dye, age, lift, 0.59);
    } else {
      const cut: N = attribute('traits', 'vec4');
      const cells = grain(vec2(cut.x.mul(0.076).add(base.x), height.mul(0.538).sub(base.z)));
      const lip = smoothstep(0.66, 0.992, cut.x.abs());
      const light = wave(tip.w.add(cut.w.mul(cut.y)).add(height.mul(1.24)))
        .mul(0.244)
        .add(0.72);
      const green = tissue
        .mul(vec3(0.91, 0.981, 1.03))
        .mul(cells.r.mul(0.66).add(0.738))
        .mul(cut.x.mul(0.14).add(1))
        .add(vec3(0.102, 0.136, 0.032).mul(lip).mul(height));
      mat.colorNode = daylight(green, age, light, 0.62);
    }
    if (night) {
      const spark = smoothstep(0.81, 1, height).mul(smoothstep(0.67, 0.98, wave(tone.y.mul(51))));
      mat.colorNode = (mat.colorNode as N).add(colonyLight(spark.mul(1.45)));
    }
    return planting(
      moss ? 'Taxiphyllum barbieri' : 'Riccia fluitans',
      records,
      mat,
      geometry,
      moss ? javaMoss(true) : thalli.geometry(false),
      ['rhizoid', 'sprout', 'age'],
      moss ? 0.39 : 0.25,
      true
    );
  }
  const layers = [growth(rock, false)];
  if (wood) layers.push(growth(wood, true));
  const meshes = layers.flatMap((l) => [l.mesh, l.lens] as Object3D[]);
  if (bubbles.length) meshes.push(pearls(bubbles));
  return { meshes, layers };
}

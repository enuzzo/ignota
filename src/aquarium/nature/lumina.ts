import { AdditiveBlending, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicNodeMaterial, PlaneGeometry, InstancedBufferAttribute } from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, cos as cosine, cross, mix, normalWorld, normalize, positionGeometry, positionWorld, sin as wave, smoothstep, varying, vec2, vec3, vec4, cameraProjectionMatrix } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import type { Fresh } from '../catalog';
import { current, vibration } from '../current';
import { lamp, seconds } from '../light';
import { cos, max, min, PI, sin, Surface } from './field';
import { dusk } from '../scapes/pulse';
import { beacon } from './beacon';
import { evening } from './nightfall';
import { hues, neon, type Hue } from './neon';
import { withinPanes } from './planting';

// Small lights of the three planted Ignota tanks: a few that grow on the ground, a few that
// swim. Their colours are the ones the rest of the tank does not have.

type Cluster = [x: number, z: number, count: number, spread: number, size: number];
type Swimmer = [x: number, y: number, z: number, length: number];
interface Garden { cup: Hue; rim: Hue; body: Hue; beads: Hue; form: 'goblet' | 'club' | 'wheel'; clusters: Cluster[]; swimmers: Swimmer[] }

const gardens: Record<Fresh, Garden> = {
  iwagumi: {
    cup: hues.violet, rim: hues.magenta, body: hues.magenta, beads: hues.cyan, form: 'goblet',
    clusters: [[-1.75, 1.42, 7, 0.36, 0.46], [-3.55, 1.5, 5, 0.3, 0.3], [0.62, 0.62, 5, 0.3, 0.3], [3.1, 1.42, 6, 0.32, 0.38], [4.55, 1.0, 4, 0.24, 0.26]],
    swimmers: [[-0.35, 0.35, 1.5, 0.34], [0.9, 1.35, 0.9, 0.25], [2.7, 0.1, 1.7, 0.3], [-4.4, 0.55, 1.4, 0.22], [4.5, 1.2, 0.8, 0.24]],
  },
  ryuboku: {
    cup: hues.coral, rim: hues.amber, body: hues.cyan, beads: hues.amber, form: 'club',
    clusters: [[-0.35, 1.35, 7, 0.36, 0.5], [1.5, 0.35, 6, 0.32, 0.44], [-2.7, 1.7, 5, 0.28, 0.36], [3.0, 1.55, 6, 0.32, 0.42], [0.75, 1.9, 4, 0.2, 0.26]],
    swimmers: [[0.7, -0.1, 1.4, 0.34], [1.9, 1.0, 1.1, 0.26], [-0.6, 1.5, 1.5, 0.22], [4.2, 0.9, 1.3, 0.28], [-4.5, 0.2, 1.8, 0.24]],
  },
  sanzon: {
    cup: hues.coral, rim: hues.amber, body: hues.violet, beads: hues.amber, form: 'wheel',
    clusters: [[-2.9, 1.3, 6, 0.46, 0.62], [-4.4, 0.8, 5, 0.36, 0.5], [-0.9, 1.6, 5, 0.34, 0.46], [0.55, 1.2, 5, 0.32, 0.56], [4.3, 1.45, 5, 0.34, 0.52]],
    swimmers: [[-2.2, 0.3, 1.5, 0.34], [-3.9, 1.1, 1.1, 0.26], [1.75, -0.35, 1.2, 0.3], [4.6, 0.3, 1.5, 0.25], [-0.6, 1.5, 0.9, 0.22]],
  },
};

const floor0 = Math.floor;
/** One soft bump at `c`, `w` wide. */
const bell = (x: N, c: number, w: number): N => x.sub(c).div(w).pow2().negate().exp();
const tint = (h: Hue): N => vec3(h[0], h[1], h[2]);

/** What grows: goblets, clubs or wheels in tight clusters. Each bows a little to the lens, so its crown shows its inside. */
function polyps({ cup, rim, form, clusters }: Garden, terrain: (x: number, z: number) => number) {
  const body = new Surface(), roots: number[] = [], halo: number[] = [];
  const club = form === 'club', lobes = form === 'wheel' ? 19 : 7;
  clusters.forEach(([cx, cz, count, spread, size], k) => {
    let crown = -9, floor = 0;
    for (let i = 0; i < count; i++) {
      const r = (j: number) => unitAt(6133 + k, 16 * i + j), turn = 2.4 * i + r(0), away = spread * Math.sqrt(i / count);
      const x = cx + cos(turn) * away, z = min(2.15, cz + sin(turn) * away * 0.8), y = terrain(x, z) - 0.04;
      const tall = size * (i ? 0.4 + 0.5 * r(1) : 1), wide = tall * (club ? 0.13 : form === 'wheel' ? 0.3 : 0.28) * (0.85 + 0.3 * r(2));
      const phase = 6.283 * r(3), deep = wide * (club ? 3.1 : form === 'wheel' ? 1.15 : 1.35), stem = tall - deep * 0.7;
      // It bows towards `to`, more and more on the way up.
      const to = (r(5) - 0.5) * 1.7, most = (club ? 0.25 : 0.85) * (0.7 + 0.5 * r(6)), dx = sin(to), dz = cos(to);
      const line = Array.from({ length: 13 }, () => [0, 0, 0]);
      for (let n = 1; n < 13; n++) {
        const bow = most * (n / 12) ** 2.2, wave = 0.09 * sin(n * 0.6 + phase);
        line[n] = [line[n - 1][0] + ((dx * sin(bow) + dz * wave) * stem) / 12, line[n - 1][1] + (cos(bow) * stem) / 12, line[n - 1][2] + ((dz * sin(bow) - dx * wave) * stem) / 12];
      }
      crown = max(crown, y + tall);
      floor += y / count;
      const slim = (club ? 0.042 : 0.055) * tall * (0.8 + 0.5 * r(7));
      // Along t: up the stalk, up the outside of the crown, over the lip and down to its heart.
      body.grid(club ? 14 : 44, 34, (s, t) => {
        const a = 2 * PI * s, stalk = min(1, t / 0.36), top = max(0, (t - 0.36) / 0.64);
        const at = min(11.999, stalk * 12), n = floor0(at), g = at - n, bow = most * stalk ** 2.2;
        let radius = slim * (1.5 - 0.7 * stalk), rise = 0;
        if (top && club) {
          radius = slim * 0.8 + (wide - slim * 0.8) * sin(PI * min(1, top * 1.02)) ** 0.75;
          if (top > 0.5) radius = wide * Math.sqrt(max(0, 1 - ((top - 0.5) / 0.5) ** 2.4));
          rise = deep * top;
        } else if (top) {
          const out = min(1, top / 0.58), back = max(0, (top - 0.58) / 0.42), lip = Math.exp(-(((top - 0.58) / 0.2) ** 2)), petal = cos(lobes * a + phase);
          radius = back ? wide * (1 - back ** 1.5) : slim * 0.8 + (wide - slim * 0.8) * sin((PI / 2) * out) ** (form === 'wheel' ? 0.8 : 0.62);
          rise = deep * (back ? 1 - (form === 'wheel' ? 0.8 : 0.72) * sin((PI / 2) * back) : out ** 1.5);
          radius *= form === 'wheel' ? 1 - 0.34 * lip * (0.5 - 0.5 * petal) ** 1.6 : 1 + 0.17 * lip * petal;
          rise += lip * (form === 'wheel' ? 0.42 * wide * (0.5 + 0.5 * petal) : 0.2 * wide * petal);
        }
        const c = radius * cos(a), f = radius * sin(a), fx = dx * cos(bow), fz = dz * cos(bow), up = cos(bow) * rise - sin(bow) * f, on = sin(bow) * rise;
        const [px, py, pz] = [0, 1, 2].map((q) => line[n][q] + (line[n + 1][q] - line[n][q]) * g);
        body.position.push(x + px + dz * c + fx * f + dx * on, y + py + up, z + pz - dx * c + fz * f + dz * on);
        body.traits.push(lobes * a + phase, t, phase, a);
        roots.push(x, y + tall * 0.7, z, stalk * stalk * tall);
      });
    }
    halo.push(cx, (floor + crown) / 2 + 0.03, cz, (crown - floor) * 0.8 + spread * 0.7, 6.283 * unitAt(6133 + k, 900), 0);
  });
  const geometry = body.geometry();
  geometry.setAttribute('axis', new Float32BufferAttribute(roots, 4));
  const p: N = positionGeometry, a: N = attribute('traits', 'vec4'), axis: N = attribute('axis', 'vec4');
  const flow = current(axis.xyz), tremor = vibration(flow, a.z, a.y, 1.2, 2.2);
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.positionNode = withinPanes(p.add(flow.mul(1.3).add(vec3(tremor.mul(0.24), 0, tremor.mul(0.18))).mul(axis.w) as N));
  const top = a.y.sub(0.36).div(0.64).max(0) as N, face = normalWorld as N, view = normalize((cameraPosition as N).sub(positionWorld)) as N;
  const edge = face.dot(view).abs().oneMinus() as N, sky = face.y.mul(0.5).add(0.5) as N;
  const inside = smoothstep(0.54, 0.64, top) as N, petal = wave(a.x.add(PI / 2)).mul(0.5).add(0.5) as N;
  // Thin flesh: lit from above, bright where it is seen along its skin.
  const flesh = tint(cup).mul(0.09).add(vec3(0.05, 0.07, 0.11)).mul(sky.mul(1.3).add(0.15)).add(tint(rim).mul(edge.pow(3)).mul(0.16)).mul((lamp as N).mul(1.2).add(0.05));
  // Light climbs the stalk in slow beads.
  const bead = wave(a.y.mul(70).sub((seconds as N).mul(1.1)).add(a.z)).mul(0.5).add(0.5).pow(10).mul(smoothstep(0.04, 0.2, a.y)).mul(smoothstep(0.32, 0.38, a.y).oneMinus()) as N;
  // A club carries its light in pores, a crown in one bead on each lobe, a vein down to it, and its heart.
  const row = top.mul(11) as N, cell = vec2(row.fract().sub(0.5), a.w.mul(9 / (2 * PI)).add(row.floor().mul(0.5)).fract().sub(0.5)) as N;
  const pores = smoothstep(0.42, 0.12, cell.length()).mul(smoothstep(0.1, 0.35, top)) as N;
  const lip = (club ? pores : bell(top, 0.58, 0.07).mul(petal.pow(5)).add(petal.pow(22).mul(bell(top, 0.62, 0.24)).mul(0.55))) as N;
  const heart = (club ? smoothstep(0.75, 0.0, top).mul(smoothstep(0, 0.05, top)).mul(0.16).add(edge.pow(2).mul(0.16)) : smoothstep(0.76, 1, top).pow(2).mul(0.85).add(petal.pow(6).mul(inside).mul(0.3)).add(inside.mul(0.05))) as N;
  material.colorNode = flesh
    .add(neon(lip.mul(club ? 1.45 : 1.15), tint(rim), a.z))
    .add(neon(heart.add(bead.mul(0.55)).add(edge.pow(4).mul(top.min(1)).mul(0.3)), tint(cup), a.z.add(0.9)));
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Lumina';
  return { mesh, halo };
}

/** The water round a cluster holds a little of its light. One soft disc each, turned to the lens. */
function haze(halo: number[], colour: Hue) {
  const geometry = new PlaneGeometry(2, 2), n = halo.length / 6, site = new Float32Array(n * 4), beat = new Float32Array(n);
  for (let i = 0; i < n; i++) site.set(halo.slice(i * 6, i * 6 + 4), i * 4), (beat[i] = halo[i * 6 + 4]);
  geometry.setAttribute('site', new InstancedBufferAttribute(site, 4));
  geometry.setAttribute('beat', new InstancedBufferAttribute(beat, 1));
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const at = attribute('site', 'vec4') as N, corner = (positionGeometry as N).xy;
  const view = (cameraViewMatrix as N).mul(vec4(at.xyz, 1)) as N;
  material.vertexNode = (cameraProjectionMatrix as N).mul(vec4(view.xy.add(corner.mul(at.w)), view.z.add(0.12), 1));
  const q = varying(corner) as N, fall = q.dot(q).oneMinus().max(0).pow(2.4) as N;
  material.colorNode = neon(fall.mul(dusk(0.25).mul(0.042)), tint(colour), varying(attribute('beat', 'float') as N) as N);
  const mesh = new Mesh(geometry, material);
  mesh.count = n;
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.name = 'Lumina haze';
  return mesh;
}

/** What swims: clear eggs with eight rows of running light and two trailing lines of beads. */
function lanterns({ body: hue, beads, swimmers }: Garden) {
  const s = new Surface(), sites: number[] = [];
  swimmers.forEach(([x, y, z, length], k) => {
    const phase = 6.283 * unitAt(6211, k);
    const site = () => sites.push(x, y, z, length);
    s.grid(40, 20, (u, t) => {
      const a = 2 * PI * u, r = 0.36 * sin(PI * t) ** 0.62 * (1 + 0.05 * cos(8 * a));
      s.position.push(r * cos(a), 0.5 - t, r * sin(a) * 0.86);
      s.traits.push(a, t, phase, 0);
      site();
    });
    for (const side of [-1, 1]) s.grid(4, 44, (u, t) => {
      const a = 2 * PI * u, r = 0.012 * (1 - 0.6 * t) * (1 + 0.9 * max(0, cos(t * 60)) ** 4);
      s.position.push(side * (0.16 + 0.1 * t) + r * cos(a), -0.25 - 1.5 * t, r * sin(a));
      s.traits.push(side, t, phase, 1);
      site();
    });
  });
  const geometry = s.geometry();
  geometry.setAttribute('site', new Float32BufferAttribute(sites, 4));
  const p = positionGeometry as N, a = attribute('traits', 'vec4') as N, at = attribute('site', 'vec4') as N, now = seconds as N;
  const drift = (t: N): N => vec3(wave(t.mul(0.061).add(a.z)).mul(0.85), wave(t.mul(0.083).add(a.z.mul(1.7))).mul(0.42), wave(t.mul(0.047).add(a.z.mul(2.3))).mul(0.28));
  // It writes its depth, or the lens would blur it with the water behind.
  const mat = new MeshBasicNodeMaterial({ transparent: true });
  mat.positionNode = (() => {
    // The lines hang where the body was a moment ago.
    const late = a.w.mul(a.y).mul(5) as N, lean = wave(now.mul(0.11).add(a.z)).mul(0.5) as N;
    const swing = vec3(wave(now.mul(0.7).sub(a.y.mul(4)).add(a.x)).mul(a.y).mul(a.w).mul(0.1) as N, 0, cosine(now.mul(0.55).sub(a.y.mul(5))).mul(a.y).mul(a.w).mul(0.12) as N) as N;
    const q = p.add(swing).toVar() as N;
    const turned = vec3(q.x.mul(cosine(lean)).sub(q.y.mul(wave(lean))), q.x.mul(wave(lean)).add(q.y.mul(cosine(lean))), q.z);
    return withinPanes(at.xyz.add(turned.mul(at.w)).add(drift(now.sub(late))));
  })();
  const world = positionWorld as N, face = normalize(cross(world.dFdx(), world.dFdy())) as N, view = normalize((cameraPosition as N).sub(world)) as N;
  const edge = face.dot(view).abs().oneMinus() as N, egg = a.w.oneMinus() as N;
  // Eight combs, each a dotted line that runs from the mouth to the crown.
  const comb = smoothstep(0.9, 0.985, cosine(a.x.mul(8))).mul(smoothstep(0.08, 0.2, a.y)).mul(smoothstep(0.8, 0.94, a.y).oneMinus()) as N;
  const run = wave(a.y.mul(23).add(now.mul(1.7)).add(a.z)).mul(0.5).add(0.5) as N;
  const heart = smoothstep(0.55, 0.75, a.y).mul(smoothstep(0.75, 0.95, a.y).oneMinus()).mul(0.12) as N;
  const drop = cosine(a.y.mul(60)).max(0).pow(4).mul(a.w) as N;
  mat.colorNode = vec3(0.09, 0.16, 0.24).mul(lamp).mul(edge.mul(0.9).add(0.2))
    .add(neon(comb.mul(run.mul(0.9).add(0.2)).add(heart).add(edge.pow(3).mul(0.25)).mul(egg), tint(hue), a.z))
    .add(neon(drop.mul(0.9).add(a.w.mul(0.08)), tint(beads), a.z.add(a.y.mul(3))));
  mat.opacityNode = mix(edge.pow(2).mul(0.5).add(0.1).add(comb.mul(0.85)), a.y.mul(-0.4).add(0.85), a.w).clamp(0, 1);
  const mesh = new Mesh(geometry, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = 'Lumina natans';
  return mesh;
}

export function lumina(layout: Fresh, terrain: (x: number, z: number) => number) {
  const garden = gardens[layout], group = new Group(), { mesh, halo } = polyps(garden, terrain);
  group.add(mesh, haze(halo, garden.rim), lanterns(garden));
  const hearth = evening()?.hearth;
  if (hearth) group.add(beacon(layout, terrain), haze([...hearth.at, 1.25, 0, 0], hues.coral));
  return group;
}

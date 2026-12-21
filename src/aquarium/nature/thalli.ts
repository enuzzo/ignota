import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, mix, normalView, positionGeometry, sin as wave, smoothstep, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import type { Fresh } from '../catalog';
import { current, vibration } from '../current';
import { seconds } from '../light';
import { Surface, sin, cos, PI } from './field';
import { withinPanes } from './planting';

// x, z, spread, mature height, density, pigment, fraction of dominant blades.
type Patch = [number, number, number, number, number, number, number];
const beds: Record<Fresh, Patch[]> = {
  ryuboku: [
    [-3.81, .65, .64, 1.48, 11, 0, .32], [-2.33, .99, .59, .77, 13, 1, .11],
    [-1.62, -.54, .39, .79, 8, 0, .51], [-4.65, -.92, .62, 1.08, 12, 1, .06],
    [3.62, .31, .71, .92, 13, 0, .38], [4.22, -.83, .62, 1.17, 9, 1, .13],
    [2.89, 1.1, .42, .49, 9, 1, .12], [-4.79, 1.75, .73, .42, 16, 0, .22],
  ],
  iwagumi: [
    [-2.58, .84, .79, .63, 17, 0, .34], [-4.16, -.36, .75, 1.31, 14, 0, .09],
    [-1.02, .18, .47, .54, 11, 1, .27], [2.68, .73, .51, .63, 14, 0, .26],
    [4.46, -.91, .59, 1.17, 18, 1, .15], [1.57, -.97, .66, .82, 12, 0, .12],
  ],
  sanzon: [
    [1.54, .69, .62, 1.06, 14, 0, .31], [3.24, .84, .49, .77, 9, 1, .23],
    [.08, .02, .81, .66, 13, 1, .17], [3.89, -.48, .83, 1.61, 14, 0, .21],
    [-3.28, -.52, .93, .71, 17, 0, .07], [-1.48, .47, .69, .39, 9, 1, .12],
  ],
};

export function thalli(layout: Fresh, terrain: (x: number, z: number) => number) {
  const tissue = new Surface(), roots: number[] = [];
  const shelf = layout === 'iwagumi', fork = layout === 'sanzon';
  beds[layout].forEach(([cx, cz, spread, height, count, dye, ratio], patch) => {
    for (let i = 0; i < count; i++) {
      const rand = (j: number) => unitAt(9971 + patch, 24 * i + j);
      const direction = 2.4 * i + rand(1) * .53;
      const distance = spread * Math.sqrt(i / count);
      const x = cx + cos(direction) * distance, z = cz + sin(direction) * distance * .63;
      const y = terrain(x, z) - .041;
      const dominant = (i === 0 && ratio > .12) || rand(2) < ratio;
      const size = Math.min(2.13 - y, height * (i === 0 ? 1 : .31 + rand(3) * .67));
      if (size < .14) continue;
      const phase = rand(5) * PI * 2;
      const width = Math.sqrt(size) * (.74 + .52 * rand(4)) * (dominant ? 1 : .61);
      const heading = (cx > 0 ? PI : 0) + (rand(6) - .5) * 1.93;
      const dx = cos(heading), dz = sin(heading);
      const lean = .21 + .36 * rand(7);
      // All parts of a plant sample the same current. Deflection is
      // continuous across forks, including when a wake passes the tips.
      function point(l: number, up: number, w: number, q: number, t: number) {
        tissue.position.push(x + dx * l - dz * w, y + up, z + dz * l + dx * w);
        tissue.traits.push(q, t, phase, dye);
        roots.push(x, y + size * (shelf ? .43 : .82), z, t * t * size * (shelf ? .38 : fork ? .75 : 1.14));
      }
      if (shelf) {
        // A low, oblique sheet with growth ridges and an undulating lip.
        // Neighbouring sheets overlap like scales on the rock.
        tissue.grid(28, 20, (s, t) => {
          const q = 2 * s - 1;
          const edge = sin(q * 14 + phase + t * 2.3);
          const reach = t * size * (.81 - .27 * q * q + .043 * edge * t);
          const span = width * .38 * q * sin(2.57 * t) ** .73;
          const fold = .038 * edge * t + .12 * q * q * t + .028 * sin(13 * t + phase) * t;
          point(reach, size * (.21 * sin(2.84 * t) + .27 * t + fold), span, q, t);
        });
      } else if (fork) {
        // Flattened, asymmetrically divided thallus. Side branches start
        // on the midrib at exact grid rows and taper to trailing points.
        const sweep = (t: number) => size * (lean * t * t + .083 * sin(5.8 * t) * t);
        const branch = (node: number, side: number, reach: number) => {
          tissue.grid(6, side ? 12 : 24, (s, u) => {
            const t = node + reach * u, q = 2 * s - 1;
            const rib = width * (side ? .042 : .062) * (1 - u ** 3) * (.94 + .17 * sin(13 * t + phase));
            const span = rib * q;
            const branchX = side * reach * size * (.6 * u + .17 * sin(PI * u));
            point(sweep(t) + branchX + span, size * t,
              size * (.112 * t * sin(4.3 * t + phase) + side * .084 * u * u) + span * (.49 * q + sin(6 * t)), q, t);
          });
        };
        branch(0, 0, 1);
        const n = dominant ? 5 : 3;
        for (let b = 0; b < n; b++) {
          const node = (5 + 3 * b) / 24;
          branch(node, (i + b) % 2 ? -1 : 1, (.44 + rand(9 + b) * .49) * (.93 - node));
        }
      } else {
        // Narrow tapes turn edge-on as they rise through the wood.
        // The margins travel farther than the midrib, forming a ruffle.
        const twist = (i % 2 ? -1 : 1) * (3.1 + 2.6 * rand(8));
        tissue.grid(10, 36, (s, t) => {
          const q = 2 * s - 1, a = phase + twist * t;
          const ripple = sin(t * 23 + phase + q * 1.7);
          const span = width * .086 * q * (.18 + .82 * sin(PI * t) ** .68) * (1 + .15 * ripple) * (1 - t ** 10);
          const fold = span * (.46 * q + .28 * ripple);
          const sweep = size * (lean * t * t + .115 * sin(7 * t + phase) * t);
          point(sweep + span * cos(a) - fold * sin(a), size * t + span * .31 * ripple,
            .11 * size * t * sin(a) + span * sin(a) + fold * cos(a), q, t);
        });
      }
    }
  });

  const geometry = tissue.geometry();
  geometry.setAttribute('axis', new Float32BufferAttribute(roots, 4));
  const p: N = positionGeometry, a: N = attribute('traits', 'vec4'), axis: N = attribute('axis', 'vec4');
  const flow = current(axis.xyz);
  const tremor = vibration(flow, a.z, a.y, shelf ? 1.15 : fork ? 1.82 : 1.43, shelf ? 2.1 : 4.7);
  const movement = flow.add(vec3(tremor.mul(.29), tremor.mul(.12), tremor.mul(.18))).mul(axis.w);
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
  mat.forceSinglePass = true;
  mat.positionNode = withinPanes(p.add(movement));
  const pigment = shelf ? vec3(.06, 1.38, .87) : fork ? vec3(.63, .32, 1.68) : vec3(.047, 1.18, 1.62);
  const ink: N = mix(pigment, vec3(.12, .48, 1.51), a.w.mul(.83));
  const flank = a.x.abs(), facing = (normalView as N).z.abs();
  const ribs = wave((shelf ? a.y : flank).mul(shelf ? 32 : 21).sub((shelf ? flank : a.y).mul(5))).mul(.5).add(.5).pow(6);
  const midrib = smoothstep(.02, .17, flank).oneMinus();
  const margin = smoothstep(.76, .99, flank);
  const pulse = wave(a.z.add(a.y.mul(6)).sub((seconds as N).mul(.87))).mul(.29).add(.71);
  const pores = wave(a.y.mul(86).add(a.z)).mul(.5).add(.5).pow(8).mul(midrib);
  const light = ribs.mul(.14).add(midrib.mul(.51)).add(margin.mul(.78)).add(fork ? .18 : .085)
    .add(pores.mul(shelf ? .23 : 1.28)).mul(smoothstep(0, .84, a.y)).mul(pulse)
    .mul(wave(a.z.mul(3)).mul(.34).add(.86));
  mat.colorNode = ink.mul(light).add(vec3(.009, .063, .068).mul(facing.mul(.87).add(.26)).mul(ribs.mul(.46).add(.76)));
  mat.opacityNode = margin.mul(.19).add(midrib.mul(.18)).add(facing.mul(.17)).add(.51);
  const mesh = new Mesh(geometry, mat);
  mesh.name = shelf ? 'Strata' : fork ? 'Furca' : 'Taenia';
  mesh.renderOrder = 1;
  return mesh;
}

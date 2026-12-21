import { AdditiveBlending, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, cameraWorldMatrix, mix, normalView, positionGeometry, sin as wave, smoothstep, vec3, vec4 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import type { Fresh } from '../catalog';
import { current, vibration } from '../current';
import { seconds } from '../light';
import { Surface, sin, cos, PI } from './field';
import { withinPanes } from './planting';

// x, z, spread, mature height, number of stems, pigment, fraction in flower.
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

export function calyces(layout: Fresh, terrain: (x: number, z: number) => number) {
  const tissue = new Surface(), aura = new Surface();
  const roots: number[] = [], buds: number[] = [];
  const tau = PI * 2;
  beds[layout].forEach(([cx, cz, spread, height, count, dye, ratio], patch) => {
    for (let i = 0; i < count; i++) {
      const rand = (j: number) => unitAt(9971 + patch, 24 * i + j);
      const direction = 2.4 * i + rand(1) * .53;
      const distance = spread * Math.sqrt(i / count);
      const x = cx + cos(direction) * distance, z = cz + sin(direction) * distance * .63;
      const y = terrain(x, z) - .041;
      const open = (i === 0 && ratio > .12) || rand(2) < ratio;
      const size = Math.min(2.13 - y, height * (i === 0 ? 1 : .31 + rand(3) * .67));
      if (size < .14) continue;
      const radius = (open ? .167 : .024) * Math.sqrt(size) * (.75 + .63 * rand(4));
      const phase = rand(5) * tau;
      const lean = size * (.16 + rand(6) * .24);
      const flex = (t: number) => lean * t * t + sin(PI * t) * size * .093;
      const dx = cos(direction), dz = sin(direction);
      const tipX = x + dx * lean, tipY = y + size, tipZ = z + dz * lean;
      const point = (a: number, b: number, c: number, t: number, u: number, v: number) => {
        tissue.position.push(a, b, c);
        tissue.traits.push(u, v, phase, dye);
        roots.push(tipX, tipY, tipZ, t * t * size);
      };
      // A single bending axis drives the petiole, bell, stamens and light.
      tissue.grid(5, 12, (s, t) => {
        const r = (.014 - .008 * t) * Math.sqrt(size);
        point(x + dx * flex(t) + r * cos(s * tau), y + size * t, z + dz * flex(t) + r * sin(s * tau), t, 0, t - 2);
      });
      const slender = layout === 'sanzon', flat = layout === 'iwagumi';
      // Each whorl fans out of one node. The tip samples a longer
      // cantilever than its base, without separating from the stalk.
      if (size>.32 && (open || i%3===0)) {
        const blades=slender?6:flat?4:9;
        for(let j=0;j<blades;j++) {
          const node=.32+.53*j/blades;
          const angle=phase+j*2.4;
          const length=Math.sqrt(size)*(.22+.19*rand(10+j))*(1-.41*node);
          const rootX=x+dx*flex(node), rootZ=z+dz*flex(node);
          tissue.grid(6,16,(s,t)=>{
            const q=s*2-1;
            const turn=angle+t*(slender?2.64:flat?.82:1.38);
            const blade=sin(t*PI)**.62;
            const folds=flat?1+.33*cos(t*PI*6):1;
            const width=length*(slender?.118:flat?.31:.19)*q*blade*folds;
            const reach=length*(slender?.71:1)*t*(1-.33*t);
            const lift=length*(slender?t*1.12:flat?.27*t+.24*sin(t*PI):.8*sin(2.69*t));
            const px=rootX+reach*cos(turn)-width*sin(turn);
            const pz=rootZ+reach*sin(turn)+width*cos(turn);
            const py=y+node*size+lift+width*(.36*q+.39*sin(turn));
            point(px,py,pz,node+.36*t,.5+q*1.56,-4-t);
          });
        }
      }
      const lobes = (slender ? 5 : flat ? 11 : 7) + Math.floor(rand(7) * 4);
      tissue.grid(open ? lobes * 6 : 10, open ? 12 : 7, (s, t) => {
        const theta = tau * s + phase + t * .36;
        const flute = cos(tau * lobes * s);
        const bell = slender ? .054 + .5 * sin(2.54 * t) : flat ? .042 + sin(1.66 * t) : .034 + t ** 1.56;
        const r = radius * (open ? bell * (1 + .103 * flute * t) : sin(PI * t) ** .63);
        const lip = slender ? 1.85 * t + .22 * flute * t ** 3 : flat ? .61 * t + .11 * flute * t ** 2
          : 1.04 * sin(t * 1.94) + (.16 * flute - .34) * t ** 4;
        const high = open ? lip : t * 2.56;
        const tilt = r * (.41 * sin(theta + phase) + .23 * cos(theta));
        point(tipX + r * cos(theta), tipY + radius * high + tilt, tipZ + r * sin(theta), 1, s * lobes, open ? t : 2 + t);
      });
      if (open && !slender) for (let j = 0; j < 5; j++) {
        const angle = tau * j / 5 + phase;
        tissue.grid(4, 8, (s, t) => {
          const r = radius * (.018 + .047 * t ** 12);
          const spread = radius * (.071 + .33 * t * t);
          point(tipX + spread * cos(angle) + r * cos(s * tau), tipY + radius * t * ((flat ? .59 : 1.18) + .36 * rand(9 + j)),
            tipZ + spread * sin(angle) + r * sin(s * tau), 1, 0, 4 + t);
        });
      }
      aura.grid(1, 1, (s, t) => {
        aura.position.push(tipX, tipY, tipZ);
        buds.push(phase, size, radius, 0);
        aura.traits.push(2 * s - 1, 2 * t - 1, radius * (open ? 3.82 : 7.12), dye);
      });
    }
  });
  const group = new Group();
  group.name = 'Calyx lucens';
  const geometry = tissue.geometry();
  geometry.setAttribute('axis', new Float32BufferAttribute(roots, 4));
  const p: N = positionGeometry, a: N = attribute('traits', 'vec4'), axis: N = attribute('axis', 'vec4');
  const offset = (tip: N, phase: N, amount: N) => {
    const flow = current(tip);
    const tremor = vibration(flow, phase, amount, 1.51, 1.29);
    return flow.add(vec3(tremor.mul(.28), 0, tremor.mul(.17))).mul(amount);
  };
  const primary = layout === 'ryuboku' ? vec3(.038, 1.56, 1.91)
    : layout === 'iwagumi' ? vec3(.13, 1.78, .91) : vec3(1.26, .17, 2.35);
  const accent = layout === 'ryuboku' ? vec3(1.61, .094, .53)
    : layout === 'iwagumi' ? vec3(.37, .58, 2.32) : vec3(2.19, .76, .18);
  const ink: N = mix(primary, accent, a.w);
  const pulseAt = (phase: N) => wave((seconds as N).mul(1.19).add(phase)).mul(.17).add(.72)
    .mul(wave(phase.mul(3)).mul(.34).add(.76));
  const pulse = pulseAt(a.z);
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
  mat.positionNode = withinPanes(p.add(offset(axis.xyz, a.z, axis.w)));
  const t = a.y.clamp(0, 1);
  const ribs = wave(a.x.mul(6.283).add(1.571)).mul(.5).add(.5).pow(9);
  const rim = smoothstep(.88, 1, t);
  const facing = (normalView as N).z.abs();
  const bell = ribs.mul(.56).add(rim.mul(.89)).add(facing.oneMinus().mul(.25)).add(.13);
  const lamp = mix(bell, a.y.sub(2).mul(PI).sin().max(0).mul(1.52).add(.68), smoothstep(1, 2, a.y));
  const glow = mix(a.y.add(2).pow2().mul(.092), lamp, smoothstep(-1, 0, a.y));
  const leaf=smoothstep(3,4,a.y.negate());
  const blade=a.y.negate().sub(4).clamp(0,1);
  const flank=a.x.sub(.5).abs().div(1.56);
  const vein=wave(flank.mul(17).sub(blade.mul(9))).mul(.5).add(.5).pow(7);
  const margin=smoothstep(.79,1,flank).mul(blade);
  const film=ink.mul(vein.mul(.092).add(margin.mul(.28)).add(.044)).mul(pulse)
    .add(vec3(.014,.079,.085).mul(facing.mul(.72).add(.21)));
  const calyx = ink.mul(pulse).mul(glow).add(vec3(.62,.88,1).mul(glow.pow2()).mul(.33)).add(vec3(.013,.044,.061));
  mat.colorNode = mix(calyx,film,leaf);
  mat.opacityNode = mix(rim.mul(.36).add(ribs.mul(.25)).add(.38), 1, smoothstep(.51, .98, a.y.sub(.5).abs())).sub(leaf.mul(.24));
  const mesh = new Mesh(geometry, mat);
  mesh.renderOrder = 1;
  group.add(mesh);

  const haze = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  const corner = a.xy.mul(a.z);
  const screen = (cameraWorldMatrix as N).mul(vec4(corner, 0, 0)).xyz;
  haze.positionNode = withinPanes(p.add(offset(p, axis.x, axis.y))).add(vec3(0, axis.z.mul(.83), 0)).add(screen);
  // Preserve blue scatter in the thin outer halo as the film toe lifts.
  // The pigments themselves stay more saturated than their scattered light.
  const scatter: N = mix(ink, vec3(.31, .56, 2.47), layout === 'iwagumi' ? .09 : .38);
  const veil = vec3(scatter.r.min(scatter.g.mul(1.12)), scatter.g, scatter.b);
  haze.colorNode = veil.mul(pulseAt(axis.x));
  haze.opacityNode = a.xy.dot(a.xy).mul(-5.7).exp().mul(.096);
  const sprites = aura.geometry(false);
  sprites.setAttribute('axis', new Float32BufferAttribute(buds, 4));
  const haloes = new Mesh(sprites, haze);
  haloes.renderOrder = 2;
  group.add(haloes);
  return group;
}

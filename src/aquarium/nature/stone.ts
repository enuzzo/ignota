import { relic } from './relic';
import { night, colonyLight } from './nocturne';
import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, mix, normalWorld, normalize, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { unitAt } from '../../genome/hash';
import type { N } from '../../tsl';
import { periphyton } from './periphyton';
import { crag } from './crag';
import { scallop } from './scallop';
import { lamp } from '../light';
import type { Fresh } from '../catalog';
import { daylight, grain } from './daylight';
import { Relief, Surface, PI, abs, cos, max, min, noise, sin, sqrt } from './field';

// Foot XZ, exposed height, half breadth, half depth, lean, strike, roll.
// Adjacent fragments share the bedding direction and reach into the slope.
export type Stone = [number, number, number, number, number, number, number, number];
const iwagumi: Stone[] = [
  [-3.07, -.36, 2.66, .878, .912, 1.39, .32, -.37],
  [-2.47, -.58, 1.65, .57, .69, 1.06, .38, -.26],
  [-3.99, -.32, 1.01, .71, .66, .82, -.13, -.16],
  [-3.63, .43, .95, .56, .57, .63, .3, -.18],
  [-1.46, .58, .78, .48, .44, -.28, .14, .31],
  [-.86, .64, .49, .45, .31, .25, -.08, -.14],
  [-4.76, -.5, .72, .51, .39, .29, .13, -.18],
  [-4.08, .47, .48, .42, .28, .15, .21, -.32],
  [3.46, -.51, 1.29, .72, .72, -.97, -.56, .26],
  [4.14, -.39, .76, .55, .39, -.44, -.13, .37],
  [3.83, .41, .71, .5, .47, -.35, .31, .23],
  [2.78, .02, .64, .33, .36, -.52, -.58, .22],
  [1.79, .61, .5, .46, .3, -.21, -.43, .26],
  [1.31, .71, .28, .25, .21, -.08, -.25, .17],
  [4.94, -.3, .48, .46, .3, -.22, .16, .13],
];
const roots: Stone[] = [
  [-3.97, .23, .79,.71,.58,.35,.36,-.24], [-2.66,.37,.67,.68,.54,.25,.23,-.21],
  [-1.79,.13,.53,.53,.38,.25,.31,-.21], [-4.59,.51,.51,.69,.35,.09,.14,-.13],
  [-.87,-.62,.57,.63,.43,.08,.21,-.23], [-.14,-.97,.38,.43,.24,.04,-.2,.33],
  [4.39,-.29,.83,.76,.55,-.32,.16,.22], [3.5,-.77,.71,.67,.4,-.23,.48,.22],
  [4.83,.33,.56,.43,.35,-.2,-.51,.32], [2.75,-1.31,.48,.59,.41,-.14,-.4,.19],
];

export type Bed = (x: number, z: number) => number;

/** One broken stone. `floor` lifts its foot off the bed, for ledges and arches. */
export function shard(surface: Surface, place: number[], bed: Bed, stone: Stone, k: number, floor?: number, fine = 1) {
  const [x, z, height, w, d, lean, strike, roll] = stone;
  const foot = floor ?? bed(x,z) - height * .28;
  const h = height * 1.24;
  const phase = 273 * unitAt(629, k);
  const tilt = -.22 + .59 * unitAt(642, k);
  const face = cos(strike), side = sin(strike);
  const count = Math.round(min(95, 5 + sqrt(w * height) * 57) * fine);
  // Radial intersection with a convex shard, fractured at successively
  // smaller scales. Long planes follow the bedding, short ones cross it.
  const facets = Array.from({length: 17}, (_, i) => {
    const a = (i % 8) * PI / 4 + unitAt(k + 50, i) * .42;
    const b = (i < 8 ? .36 : -.11) + unitAt(530 + k,i) * .59;
    return new Vector3(cos(a), b, sin(a)).multiplyScalar(.76 + .38 * unitAt(1302 + k,i));
  });
  surface.grid(count * 2, count, (s,t) => {
    const theta = 2 * PI * s, phi = (t - .5) * PI;
    const ux = cos(theta) * cos(phi), uy = sin(phi), uz = sin(theta) * cos(phi);
    let inv = max(.81, uy + tilt * ux - .13 * uz, -uy * .96 - .3 * uz, .82 * uy + .45 * uz - .4 * ux);
    for (const n of facets) inv = max(inv, ux * n.x + uy * n.y + uz * n.z);
    const a = w * ux / inv, b = h * uy / (2 * inv), c = d * uz / inv;
    const u = a + roll * b + .34 * c + phase;
    const v = b - roll * a + .17 * c;
    const long = noise(3.6 * u, 1.87 * v);
    const short = noise(8.78 * v, 5.84 * u);
    const fracture = abs(noise(9.27 * u + .32 * long, v * 3.45)) ** .55;
    const chip = abs(noise(18.2 * u, 10.1 * v)) ** .5;
    const ledge = noise(1.8 * u, 1.9 * v + .21 * long);
    const ridges = .129 * ledge + .049 * long + .026 * short + .041 * (fracture - .6) + .019 * (chip - .6)
      + .011 * noise(41.2*u, 28*v) + .006 * noise(93*u,87*v);
    const scale = 1 + ridges * min(1.55, .91 / sqrt(w));
    const axial = (uy * scale / inv + 1) * .5;
    const across = a * scale * (1.061 - .18 * axial) + .039 * w * long;
    const out = c * scale * (1.09 - .28 * axial);
    const px = x + across*face - out*side + lean * axial;
    const pz = z + across*side + out*face - axial * .081;
    // Cut at the bottom pane, or it would show in front of the cabinet.
    const y = max(-2.69, foot + h * axial);
    surface.position.push(px,y,pz);
    surface.traits.push(px + roll * y - lean * axial + pz * .39 + phase, y - roll * px - pz * .24, .52 + .57 * fracture + .18 * chip, 1);
    place.push(phase * .137, y - bed(px,pz));
  }, true);
}

export function rockery(layout: Fresh, bed: Bed, relief: Relief) {
  const surface = new Surface();
  const place: number[] = [];
  const split = (stone: Stone, k: number) => shard(surface, place, bed, stone, k);
  function sail(...a: Parameters<typeof relic> extends [Surface, Bed, ...infer R] ? R : never) {
    const from = surface.count;
    relic(surface,bed,...a);
    for (let i = from; i < surface.count; i++) {
      const [x,y,z] = surface.position.slice(i*3,i*3+3);
      place.push(a[7] * 1.37, y - bed(x,z));
    }
  }
  const arrangement = layout === 'iwagumi' ? iwagumi : roots;
  if (night==='iwagumi') {
    // Nested mineral sails lean into the central valley.
    sail(-3.37,-.37,4.04,.62,.69,-.27,1.69,1);
    sail(-2.73,-.18,3.06,.36,.55,-.19,1.67,2);
    sail(-2.18,-.05,2.16,.25,.39,-.12,1.52,3);
    sail(3.73,-.51,2.44,.51,.61,.04,-1.54,5);
    sail(3.15,-.22,1.67,.27,.36,.12,-1.62,6);
    arrangement.forEach((stone,i)=>{ if(i!==0 && i!==1 && i!==8) split(stone,i); });
  } else {
    arrangement.forEach(split);
    if(night) {
      // Lower ribs surface through the roots, leaving the channel clear.
      for(let i=0;i<4;i++) {
        sail(-4.56+.52*i,.83-.14*i,2.24-.32*i,.28,.33,.13,1.41,11+i);
        sail(4.41-.39*i,.43-.09*i,1.89-.24*i,.23,.29,-.14,-1.6,20+i);
      }
    }
  }
  // Broken feet soften the seam with the soil. Rock chips are buried
  // to different depths, including fragments later hidden by runners.
  for (let i = 0; i < 118; i++) {
    const r = (j:number) => unitAt(3014,i,j);
    const [x,z,,w,d,lean,,roll] = arrangement[i % arrangement.length];
    const theta = r(1)*PI, size = .032 + r(4)**2 * .221;
    const u = x + (w + r(2)*.59) * cos(theta), v = z + (d + r(3)*.38)*sin(theta);
    if (abs(u) > 5.68 || v > 2) continue;
    split([u,v,size*(.51 + r(6)),size,size*.78,size*lean*.5,r(7)*2,roll], 50+i);
  }
  const geo = surface.geometry();
  geo.setAttribute('site', new Float32BufferAttribute(place,2));
  relief.raster(geo);
  relief.bake(geo);
  const stone = new MeshBasicNodeMaterial({ side: DoubleSide });
  const p: N = positionWorld;
  const attr: N = attribute('traits','vec4');
  const ridge = attr.xy.mul(vec2(1.12,.72));
  const site: N = attribute('site','vec2');
  const rough = grain(ridge.mul(.48)), field = grain(ridge.add(rough.gr.sub(.5).mul(.105)).mul(1.68));
  // Relief from three sides, so a slope is never a stretched projection. The
  // bedding dips, and each stone reads its own part of the pattern.
  const flat: N = normalWorld;
  const axes = flat.abs().pow(5), share = axes.div(axes.x.add(axes.y).add(axes.z));
  // Iwagumi is all stone, so it gets beds and fractures. Smaller or glowing
  // stones keep the denser bowls.
  const seiryu = layout === 'iwagumi' && !night, carve = seiryu ? crag : scallop;
  const q = p.add(vec3(site.x)).mul(.64);
  const front = carve(vec2(q.x.mul(.94).add(q.y.mul(.34)), q.y.mul(.94).sub(q.x.mul(.34)).mul(.72)));
  const above = carve(q.xz.mul(vec2(.8,1))), flank = carve(q.zy.mul(vec2(1,.76)));
  const carved = front.mul(share.z).add(above.mul(share.y)).add(flank.mul(share.x));
  const cut = vec3(
    front.b.sub(.5).mul(share.z).add(above.b.sub(.5).mul(share.y)),
    front.a.sub(.5).mul(share.z).add(flank.a.sub(.5).mul(share.x)),
    above.a.sub(.5).mul(share.y).add(flank.b.sub(.5).mul(share.x)));
  const n = normalize(flat.add(cut.mul(2.7)).add(vec3(field.b.sub(.5),field.a.sub(.5),rough.b.sub(.5)).mul(.4)));
  const incidence = n.dot(vec3(-.48,.816,.322)).mul(.93).add(.07).max(0).pow(1.15);
  const mica = n.dot(vec3(-.26,.634,.728)).max(0).pow(14).mul(carved.r.pow(2)).mul(.16);
  const calcite = smoothstep(.12,.5,carved.g).mul(smoothstep(.26,.46,rough.r));
  const weather = rough.g.mul(.68).add(field.g.mul(.32));
  const base = mix(vec3(.105,.122,.146), vec3(.262,.258,.25), smoothstep(.3,.68,weather));
  const moss = smoothstep(.51,.81,field.g.mul(.38).add(rough.r.mul(.62)).add(n.y.mul(.086)));
  const film = mix(base, vec3(.112,.138,.038), moss.mul(.5));
  // In seiryu the lamp draws the relief: colour only knows the deep fractures
  // and the wide rubbed areas a whole face shares. Elsewhere crests are rubbed
  // pale and bowls hold silt.
  const worn = seiryu
    ? smoothstep(.02,.34,carved.r).mul(.34).add(.66).mul(smoothstep(.34,.68,grain(q.xy.add(q.zx.mul(.6)).mul(.21)).r).mul(.75).add(.95))
    : smoothstep(.12,.86,carved.r).mul(1.6).add(.36);
  const outcrop = film.mul(worn).mul(rough.r.mul(.7).add(.65))
    .add(calcite.mul(vec3(.72,.7,.64))).mul(attr.z.min(1.15).pow(1.2));
  // Damp soil climbs the foot and the light dies where stone meets it.
  const soil = smoothstep(.02,.34,site.y.add(field.r.sub(.5).mul(.3)));
  const skirt = smoothstep(-2.3,-.76,p.y).mul(.29).add(.71);
  const patina=periphyton(outcrop,p,ridge,field,attr.w);
  // Grass and the lit water behind the tank reach the side the lamp cannot.
  const fill = patina.mul(vec3(.2,.235,.2)).mul(n.x.mul(.3).add(n.y.mul(-.2)).add(.5)).mul(attr.w.mul(.5).add(.5)).mul(lamp);
  stone.colorNode = daylight(mix(vec3(.034,.036,.02), patina, soil.mul(.72).add(.28)).mul(skirt).mul(soil.mul(.35).add(.65)), attr.w.mul(.72).add(.42), incidence).add(fill).add(mica.mul(attr.w).mul(skirt));
  if (night) stone.colorNode = (stone.colorNode as N).add(colonyLight(calcite.mul(attr.z).mul(.64)));
  const mesh = new Mesh(geo,stone);
  mesh.name = 'Ryuoh';
  return mesh;
}

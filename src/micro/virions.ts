import { IcosahedronGeometry, Quaternion, Vector3 } from 'three/webgpu';
import { spindleTails } from '../genome/collection';
import type { Genome } from '../genome/genome';
import { mixSeeds, unitAt } from '../genome/hash';
import type { Tissue } from './tissue';

const { sin, cos, PI } = Math;
const tau = 2 * PI;
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const shift = (p: Vector3, n: Vector3, d: number) => p.clone().addScaledVector(n, d);

/** Polar coordinates in the plane normal to the local growth axis. */
function meridian(n: Vector3) {
  const x = v(0, 1, 0).cross(Math.abs(n.y) < .9 ? n : v(0, 0, 1)).normalize();
  const y = n.clone().cross(x).normalize();
  x.crossVectors(y, n);
  return (a: number) => x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a));
}

// The dual of a subdivided icosahedron. Each triangular face contributes
// one common corner to three neighbouring cups. Twelve cups have five sides.
function tiles(frequency: number) {
  const solid = new IcosahedronGeometry(1, frequency - 1);
  const positions = solid.getAttribute('position');
  const cells = new Map<string, { pole: Vector3; corners: Vector3[] }>();
  for (let i = 0; i < positions.count; i += 3) {
    const triangle = [0, 1, 2].map(j => v().fromBufferAttribute(positions, i + j));
    const node = v().add(triangle[0]).add(triangle[1]).add(triangle[2]).normalize();
    for (const pole of triangle) {
      const id = pole.toArray().map(x => Math.round(x * 10000)).join('/');
      if (!cells.has(id)) cells.set(id, { pole, corners: [] });
      cells.get(id)!.corners.push(node);
    }
  }
  solid.dispose();
  for (const { pole, corners } of cells.values()) {
    const radial = meridian(pole), x = radial(0), y = radial(PI / 2);
    const angle = (p: Vector3) => Math.atan2(p.dot(y), p.dot(x));
    corners.sort((a, b) => angle(a) - angle(b));
  }
  return Array.from(cells.values());
}

const planes = Array.from(new Set(tiles(1).flatMap(cell => cell.corners)));

/** A continuous shell with a raised, scalloped lip and a dark lumen in each tile. */
function shell(s: Tissue, g: Genome, key: number, center: Vector3, axis: Vector3,
  radius: number, stretch: number, free: boolean) {
  const p = g.plan;
  const frequency = free ? 2 + Math.floor(p.count * 3) : 3 + Math.floor(p.count * 2);
  const cells = tiles(frequency);
  const first = cells.find(cell => cell.corners.length === 5)!;
  const orientation = new Quaternion().setFromUnitVectors(first.pole.clone().normalize(), axis);
  const angular = free ? .92 - .86 * p.flare : .95;
  // The supporting planes of a unit icosahedron lie .794654 from its centre.
  const project = (d: Vector3) => {
    let projection = 0;
    for (const normal of planes) projection = Math.max(projection, d.dot(normal));
    const q = d.clone().multiplyScalar(radius * (1 - angular + angular * .794654 / projection));
    q.applyQuaternion(orientation);
    return q.addScaledVector(axis, q.dot(axis) * (stretch - 1)).add(center);
  };
  const pitch = radius * .62 / frequency;
  for (const [i, { pole, corners }] of cells.entries()) {
    const pentagon = corners.length === 5;
    const n = pole.clone().applyQuaternion(orientation);
    n.addScaledVector(axis, n.dot(axis) * (1 / stretch - 1)).normalize();
    const c = project(pole), verts = corners.map(project);
    const lift = pitch * (.42 + .24 * p.rise + .16 * unitAt(key, i, 0));
    const tone = .05 + .29 * unitAt(key, i, 1);
    const highlight = pentagon ? 2.17 : .58 + .23 * unitAt(key, i, 2);
    const count = corners.length * 3;
    // Distance from the tile centre, elevation, pigment, detector response.
    const rows = [[1,0,0,.24], [.9,.35,tone,.72], [.78,.7,tone,1], [.56,.93,highlight,1.1],
      [.41,.84,highlight,.9], [.31,.33,tone,.34], [.25,.17,0,.14]];
    let prev = 0;
    for (const [r, height, ink, shade] of rows) {
      let row = 0;
      for (let j = 0; j < count; j++) {
        const k = Math.floor(j / 3);
        const edge = verts[k].clone().lerp(verts[(k + 1) % verts.length], j % 3 / 3);
        const petal = j % 3 ? .85 : 1.1;
        const point = c.clone().lerp(edge, r).addScaledVector(n, height * lift * petal);
        const id = s.vertex(point, ink, shade);
        if (!j) row = id;
        if (r < 1) {
          const next = (j + 1) % count;
          s.tri(prev + j, prev + next, id);
          s.tri(id, prev + next, row + next);
        }
      }
      prev = row;
    }
    const floor = s.vertex(c, 0, .08);
    for (let j = 0; j < count; j++) s.tri(prev+j, prev+(j+1)%count, floor);

    if (pentagon && free) {
      const stalk = radius * (.24 + .4 * p.reach) * (.84 + .3 * unitAt(key, i, 3));
      const radial = meridian(n), a = tau * unitAt(key, i, 4);
      const point = (t: number) => shift(c, n, lift * .38 + t * stalk)
        .addScaledVector(radial(a + t), stalk * .16 * t * t);
      const w = Math.min(.048 * radius, .2 * pitch);
      s.tube([shift(c,n,-.26*lift), ...[.09,.21,.75,.9,1].map(point)], [1.35,1.85,1,.68,.83,1].map(m => m*w),
        [.13,2,.5,.25,1,2], 12);
      const tip = point(1);
      s.ball(tip, v(w*1.4, w*1.4, w*(p.skirt > .5 ? 1.2 : 2.2)), 2.2, 14, 9, n);
      if (p.skirt > .5) {
        for (let k=0; k<5; k++) {
          const d = radial(a + tau*k/5);
          const bud = shift(tip, d, 1.1*w).addScaledVector(n, w);
          s.ball(bud, v(.59*w,.59*w,1.8*w), k%2 ? 2.6 : 1, 9, 6, shift(n,d,.86));
        }
      }
    } else if (pentagon || unitAt(key,i,5) < g.pattern.speck * .62) {
      const w = .253*pitch;
      s.ball(shift(c,n,lift*.47), v(w,w,.57*lift), pentagon ? 2.5 : 1.99, 9, 6, n);
    }
  }
}

/** A tilted lantern on a ridged stem. The bowed fibres share a basal
 * rosette and spread into flattened pads resting on the membrane. */
function phage(s: Tissue, g: Genome, key: number) {
  const p = g.plan;
  const base = v(0, -.42, .22);
  const axis = v(-.49 + .51*p.lean, .55 + .32*p.curve, 1).normalize();
  const radial = meridian(axis), along = (t: number) => shift(base, axis, t);
  const neck = .58 + .49*p.reach, r = .39 + .16*p.size, aspect = 1.05 + .36*p.tall;
  shell(s, g, key, along(neck + r*aspect), axis, r, aspect, false);
  s.focus.copy(along(neck * .66));
  const segments = 9 + Math.floor(8*p.ribs);
  const shaft = .062 + .032*p.flare;
  s.tube([-.08,0,neck,neck+.11].map(along), [shaft*.8,shaft,shaft,shaft*.8], .11, 18);
  s.ball(along(-.064),v(.112,.112,.093),.22,18,10,axis);
  // Interlocking scales wind up the stem in counterpoint to the long ribs.
  for (let j=0; j<segments; j++) {
    const z = (j+.5)*neck/segments;
    for (let k=0; k<8; k++) {
      const d = radial(tau*k/8 + j*.19);
      const q = shift(along(z), d, shaft);
      s.ball(q,v(.031,.03,.56*neck/segments), .22+.43*k/8, 8, 5, axis);
    }
  }
  for (const z of [0, neck-.05]) {
    s.tube([-.08,-.055,-.015,.02,.038,.076].map(t=>along(z+t)),
      [.052,.14,.151,.12,.135,.048], [.1,.6,2.15,.27,.68,.2], 26);
  }
  const n = 6 + 2*Math.floor(2*p.count);
  for (let i=0; i<n; i++) {
    const a = tau*(i+.5)/n + .32*p.whorl;
    const span = (.65 + .25*p.skirt)*(.8 + .2*unitAt(key,i,13));
    const elbow = .36 + .17*unitAt(key,i,14);
    const reach = (d: number, z: number, twist: number) =>
      v(span*d*cos(a+twist), base.y+span*d*sin(a+twist), z);
    const knee = reach(.59, elbow, .13), ankle = reach(.93,.088,.37), foot = reach(1,.026,.39);
    s.tube([base, reach(.17,.226,0), reach(.28,.25,.013),reach(.5,elbow-.014,.08),knee,
      reach(.65,elbow-.04,.22), reach(.77,.19,.31),ankle,foot],
      [.048,.044,.031,.022,.031,.024,.017,.012,.017], [.2,.54,.71,.63,2.1,.62,.16,.91,2], 12);
    s.ball(knee, .035, 2.12, 12, 7);
    s.ball(foot, v(.043,.043,.026), 2.46, 12, 8);
    const tendril = Array.from({length:16},(_,j) => {
      const t = j/15;
      return shift(along(neck-.036),radial(a+.84*t),.106+.15*t).addScaledVector(axis,-t*t*.26);
    });
    s.tube(tendril,tendril.map((_,j)=>.019-.012*j/15),.62);
    s.ball(tendril[15],.021,2,10,6);
  }
}

/** Fusiform shell with spiralling flutes. Thread bundles unfurl from
 * one or both poles and follow the handedness of the ribs. */
function spindle(s: Tissue, g: Genome, key: number) {
  const p = g.plan;
  const axis = v(1, p.lean*.75-.18, p.rise*.62-.31).normalize();
  const radial = meridian(axis);
  const length = .72 + .16*p.tall, girth = .28 + .23*p.flare;
  const ribs = 8 + Math.floor(11*p.ribs), around = ribs*9, rows = 84;
  const twist = (p.curve < .5 ? -1 : 1) * (.57 + 1.5*p.whorl);
  const phase = (u: number) => twist*u + tau*p.lean;
  const center = (u: number) => axis.clone().multiplyScalar(u*length);
  const size = (u: number) => .038 + girth * Math.max(0,1-u*u)**(.72+.61*p.skirt) * (1+u*(p.gap-.5)*.54);
  let prev = 0;
  for (let j=0; j<=rows; j++) {
    const u = 2*j/rows-1, c = center(u), r = size(u);
    let row = 0;
    for (let i=0; i<around; i++) {
      const a = tau*i/around, ridge = (.5+.5*cos(ribs*a))**1.7;
      const d = radial(a+phase(u));
      const scales = sin(34*PI*u + 2*a);
      const raised = ridge*(1+.15*scales);
      const q = shift(c,d,r*(1+.127*raised));
      const id = s.vertex(q, .05+.64*raised, .55+.49*ridge+.08*scales);
      if (!i) row = id;
      if (j) {
        const k = (i+1)%around;
        s.tri(prev+i, prev+k, id);
        s.tri(id, prev+k, row+k);
      }
    }
    prev = row;
  }
  const beads = 12 + Math.floor(10*p.count);
  for (let i=0; i<ribs; i++) for (let j=0; j<beads; j++) {
    const u = 1.78*(j+.5*(i%2))/beads-.89;
    const d = radial(tau*i/ribs + phase(u));
    const r = size(u);
    const w = r * (.045+.021*unitAt(key,i,j));
    s.ball(shift(center(u),d,r*1.126),v(w,w,w*1.38),i%3 ? .85 : 2.04,8,5,d);
  }
  const { paired, strands: count } = spindleTails(p);
  for (const sign of [-1,1]) {
    const n = axis.clone().multiplyScalar(sign);
    const c = center(sign);
    s.ball(c,v(.067,.067,.094),2.01,18,10,n);
    if (sign>0 && !paired) continue;
    for (let i=0; i<count; i++) {
      const a = tau*i/count + phase(sign);
      const span = (.48+.74*p.reach)*(.63+.37*unitAt(key,i,42+sign));
      const points: Vector3[] = [], widths: number[] = [], tones: number[] = [];
      for (let j=0; j<=40; j++) {
        const t = j/40;
        const flare = .023 + t*t*(.11+.21*p.fringe) + .035*sin(t*8)**2;
        const d = radial(a+twist*2*sin(2.6*t)*sign);
        const q = shift(c,n,span*t).addScaledVector(d,flare);
        q.addScaledVector(radial(phase(sign)),.13*t*sin(5.5*t+sign));
        points.push(q);
        widths.push(.019-.012*t+.002*sin(52*t));
        tones.push(.62+.35*sin(6*t));
      }
      s.tube(points,widths,tones,9);
      s.ball(points[40], .019, 2.38, 10, 7);
    }
  }
}

export function virion(s: Tissue, g: Genome, kind: 'phage'|'capsid'|'spindle') {
  const [a, b] = g.seeds;
  const key = b === undefined ? a : mixSeeds(a, b);
  const p = g.plan;
  if (kind === 'phage') phage(s,g,key);
  else if (kind === 'capsid') shell(s,g,key,v(),v(.46-p.lean, .25+p.rise, 1).normalize(),.72,.86+.47*p.tall,true);
  else spindle(s,g,key);
}

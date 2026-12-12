// Test the indexed frill triangles at rest, cruise, burst, touch and recovery.
// CPU mirror of frillMaterial and the swimmer branch of bodyPoint.
import assert from 'node:assert/strict';
import { Ray, Vector3, MathUtils } from 'three/webgpu';
import { createServer } from 'vite';

const ray = new Ray(), hit = new Vector3();
function cuts(points, a, b) {
  for (let j = 0; j < 3; j++) {
    ray.origin.copy(points[a[j]]);
    ray.direction.subVectors(points[a[(j+1)%3]], ray.origin);
    const length = ray.direction.length();
    ray.direction.normalize();
    if (ray.intersectTriangle(points[b[0]], points[b[1]], points[b[2]], false, hit)
      && hit.distanceTo(ray.origin) < length - 1e-7) return true;
  }
  return false;
}
function intersections(points, faces) {
  for (const f of faces) {
    const a = points[f[0]], b = points[f[1]], c = points[f[2]];
    f.lo = Math.min(a.x,b.x,c.x); f.hi = Math.max(a.x,b.x,c.x);
    f.bottom = Math.min(a.y,b.y,c.y); f.top = Math.max(a.y,b.y,c.y);
    f.back = Math.min(a.z,b.z,c.z); f.front = Math.max(a.z,b.z,c.z);
  }
  faces.sort((a,b) => a.lo - b.lo);
  let count = 0, first;
  for (let i=0; i<faces.length; i++) {
    const a = faces[i];
    for(let j=i+1; j<faces.length && faces[j].lo<=a.hi; j++) {
      const b = faces[j];
      if (a.bottom>b.top || b.bottom>a.top || a.back>b.front || b.back>a.front) continue;
      if (a.includes(b[0]) || a.includes(b[1]) || a.includes(b[2])) continue;
      if (cuts(points,a,b) || cuts(points,b,a)) {
        count++;
        first ??= [a[0],b[0]];
      }
    }
  }
  return {count, first};
}
const server = await createServer({ server:{middlewareMode:true,hmr:false}, appType:'custom' });
try {
  const load = path => server.ssrLoadModule('/src/' + path + '.ts');
  const {fromSeed} = await load('genome/genome');
  globalThis.location = new URL('http://localhost/');
  const {buildCreature} = await load('creature/creature');
  const {sway} = await load('motion/sway');
  const {Behaviour} = await load('motion/behaviour');
  const {fieldAt} = await load('motion/field');
  const args = process.argv.slice(2);
  const dense = args.includes('--dense');
  const ids = args.filter(arg => arg !== '--dense');
  const seeds = ids.length ? ids.map(Number) : [9269111,7978538,456];
  for(const seed of seeds) {
    const g = fromSeed(seed), plan = buildCreature(g);
    assert.ok(plan.ribbonFins);
    const geometry = plan.space.children.find(mesh=>mesh.geometry.attributes.fold).geometry;
    const {position,normal,fold,along,centre} = geometry.attributes;
    const points = Array.from({length:position.count},()=>new Vector3());
    const faces = [];
    for(let i=0; i<geometry.index.count; i+=3) faces.push(Array.from(geometry.index.array.slice(i,i+3)));
    const waves = plan.waves;
    const motion = new Behaviour(g,waves,plan,()=>.1);
    const s = new Vector3(), c = new Vector3(), d = new Vector3();
    let failures = 0, peak = 0, poses = 0;
    for(let step=0;step<=60*(dense ? 30 : 20);step++) {
      if (step===240) motion.touch(new Vector3(0,0,1));
      const time = step/60;
      motion.update(1/60,time);
      if (step % (dense ? 2 : 20)) continue;
      const stroke = sway.stroke.value, pulse = sway.pulse.value;
      peak = Math.max(peak, stroke.w*sway.finRatio.value/(2*Math.PI));
      for(let i=0;i<points.length;i++) {
        const q = fold.getY(i) - stroke.x*sway.finRatio.value + .15*Math.sin(time*.6+fold.getY(i)*.37);
        const p = points[i].fromBufferAttribute(position,i).addScaledVector(s.fromBufferAttribute(normal,i),fold.getX(i)*Math.sin(q));
        const u = along.getX(i), a = u * stroke.z * Math.PI * 2 - stroke.x;
        const r = stroke.y*(.22+.78*u*u);
        fieldAt(waves,p.x,p.y,p.z,time,d);
        const x = MathUtils.euclideanModulo(pulse.x-u*pulse.z,1);
        const contraction = MathUtils.smoothstep(x,0,.3)*(1-MathUtils.smoothstep(x,.3,pulse.w))*pulse.y;
        p.lerp(c.fromBufferAttribute(centre,i),contraction).addScaledVector(d,sway.fieldAmp.value*(.45+.55*u));
        p.y += r*Math.sin(a);
        p.z += .3*r*Math.sin(a+1.1);
      }
      const result = intersections(points,faces);
      if (result.count && failures===0) console.log(seed,time,result);
      failures += result.count;
      poses++;
    }
    console.log({seed,poses,triangles:faces.length,failures,peakHz:peak});
    assert.equal(failures,0);
    assert.ok(peak<.45);
    plan.dispose();
  }
} finally { await server.close(); }

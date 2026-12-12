// node tools/pisces.mjs [--rest | --dense] [seed ...]
// Inspect one continuous skin, including the flanks, dorsal and caudal fins.
// Rest and animated poses only sample the motion. The test excludes face
// pairs sharing a vertex and does not detect purely coplanar overlap.
import { createServer } from 'vite';
import { Ray, Vector3, MathUtils } from 'three/webgpu';
import assert from 'node:assert/strict';

// The weld leaves unreferenced attribute entries at the seam, nose and tail.
// Each used edge must occur exactly twice and in opposite directions.
function topology(geom, points) {
  const ids = geom.index.array;
  assert.equal(geom.index.count, ids.length);
  assert.equal(ids.length % 3, 0);
  for (const attribute of Object.values(geom.attributes)) {
    assert.equal(attribute.count, points.length);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  const vertices = new Set(ids), edges = new Map(), parent = new Uint32Array(points.length);
  const n = new Vector3();
  for (const i of vertices) {
    assert.ok(i < points.length);
    assert.ok(Math.abs(n.fromBufferAttribute(geom.attributes.normal,i).lengthSq()-1) < 1e-5);
    parent[i] = i;
  }
  function root(v) {
    while (parent[v] !== v) v = parent[v] = parent[parent[v]];
    return v;
  }
  for (let i=0; i<ids.length; i++) {
    const a = ids[i], b = ids[i%3 === 2 ? i-2 : i+1];
    assert.notEqual(a,b);
    const key = Math.min(a,b)*points.length+Math.max(a,b);
    const direction = a<b ? 1 : -1;
    if (edges.has(key)) {
      assert.equal(edges.get(key), -direction, 'winding or edge multiplicity');
      edges.set(key,0);
    } else edges.set(key,direction);
    parent[root(a)] = root(b);
  }
  for (const value of edges.values()) assert.equal(value,0,'open boundary');
  for (const i of vertices) assert.equal(root(i),root(ids[0]),'disconnected skin');
  assert.equal(vertices.size - edges.size + ids.length/3, 2, 'unexpected Euler characteristic');
}

const ray = new Ray(), hit = new Vector3();
function pierces(a,b,x,y,z) {
  ray.origin.copy(a);
  ray.direction.subVectors(b,a);
  return ray.intersectTriangle(x,y,z,false,hit) && hit.distanceToSquared(a) <= ray.direction.lengthSq();
}
function crosses(a,b,c,x,y,z) {
  if (a===x || a===y || a===z || b===x || b===y || b===z || c===x || c===y || c===z) return false;
  return pierces(a,b,x,y,z) || pierces(b,c,x,y,z) || pierces(c,a,x,y,z)
      || pierces(x,y,a,b,c) || pierces(y,z,a,b,c) || pierces(z,x,a,b,c);
}

// A small spatial hash. Each bucket contains earlier triangles. Check a
// candidate pair only in the first bucket that contains both.
function inspect(geom, part, points) {
  const ids = geom.index.array, cells = new Map(), visited = new Int32Array(ids.length);
  const bounds = new Float64Array(ids.length*2);
  const unit = .05;
  const edge = new Vector3(), area = new Vector3();
  let volume = 0, count = 0, first;
  const report = k => {
    const a = ids[k], stride = part.sides+1;
    return [geom.attributes.along.getX(a).toFixed(4), ((a%stride)*360/part.sides).toFixed(1)];
  };
  for (let i=0;i<ids.length;i+=3) {
    const a = points[ids[i]], b = points[ids[i+1]], c = points[ids[i+2]];
    area.subVectors(b,a).cross(edge.subVectors(c,a));
    if (!(area.lengthSq() > 1e-24)) throw Error('collapsed face at ' + report(i));
    volume += a.dot(area);
    const x0=Math.min(a.x,b.x,c.x), x1=Math.max(a.x,b.x,c.x);
    const y0=Math.min(a.y,b.y,c.y), y1=Math.max(a.y,b.y,c.y);
    const z0=Math.min(a.z,b.z,c.z), z1=Math.max(a.z,b.z,c.z);
    bounds.set([x0,x1,y0,y1,z0,z1],2*i);
    for (let x=Math.floor(x0/unit); x<=x1/unit; x++) for (let y=Math.floor(y0/unit); y<=y1/unit; y++)
      for (let z=Math.floor(z0/unit); z<=z1/unit; z++) {
        const key = (x*512+y)*512+z;
        const list = cells.get(key);
        if (!list) { cells.set(key,[i]); continue; }
        for (const j of list) {
          if (visited[j]===i) continue;
          visited[j] = i;
          const at = j*2;
          if (bounds[at]>x1 || bounds[at+1]<x0 || bounds[at+2]>y1 ||
              bounds[at+3]<y0 || bounds[at+4]>z1 || bounds[at+5]<z0) continue;
          if (crosses(a,b,c,points[ids[j]],points[ids[j+1]],points[ids[j+2]])) {
            first ??= [report(i),report(j)];
            count++;
          }
        }
        list.push(i);
      }
  }
  assert.ok(volume > 0, 'inward winding');
  return {count, first};
}

const server = await createServer({server:{middlewareMode:true, hmr:false, ws:false}, appType:'custom'});
try {
  globalThis.location = new URL('http://localhost/');
  const load = path => server.ssrLoadModule('/src/' + path + '.ts');
  const {fromSeed} = await load('genome/genome');
  const {pisces} = await load('creature/pisces');
  const {buildCreature} = await load('creature/creature');
  const {sway} = await load('motion/sway');
  const {Behaviour} = await load('motion/behaviour');
  const {fieldAt} = await load('motion/field');
  const seeds = process.argv.slice(2).filter(s=>!s.startsWith('--')).map(Number);
  if (!seeds.length) seeds.push(2020000041,2020000043,2020000021,2020000006,2020000022);
  const interval = process.argv.includes('--dense') ? 6 : 30;
  const steps = process.argv.includes('--rest') ? 0 : 360;
  let total = 0;
  for (const seed of seeds) {
    const g = fromSeed(seed);
    assert.ok(g.plan.pisces, 'not a fish seed: ' + seed);
    const plan = pisces(g), part = plan.body.parts[0];
    const creature = buildCreature(g);
    const surfaces = creature.space.children.filter(m => m.geometry.hasAttribute('along'));
    assert.equal(surfaces.length,1);
    const geom = surfaces[0].geometry;
    const {position, along, centre, aux} = geom.attributes;
    const points = Array.from({length:position.count}, (_,i) => new Vector3().fromBufferAttribute(position,i));
    assert.equal(plan.body.parts.length,1);
    assert.equal(plan.frills.length,0);
    topology(geom,points);
    const waves = creature.waves;
    const motion = new Behaviour(g,waves,creature,()=>.1);
    const d = new Vector3(), c = new Vector3();
    let failures = 0;
    function test(time) {
      const {count, first} = inspect(geom,part,points);
      if (count && !failures) console.error({seed, time, firstPairAtUAndDegrees:first});
      failures += count;
    }
    test('rest');
    for (let step=1; step<=steps; step++) {
      if (step===240) motion.touch(new Vector3(0,0,1));
      const time = step/60;
      motion.update(1/60,time);
      if (step%interval) continue;
      assert.equal(sway.lateral.value,1);
      const stroke = sway.stroke.value, pulse = sway.pulse.value;
      // Mirror fishMaterial and the lateral branch of bodyPoint. Use the
      // actual Behaviour uniforms for the cruise, startle and recovery.
      for (let i=0; i<points.length; i++) {
        const p = points[i].fromBufferAttribute(position,i);
        const u = along.getX(i), phase = u*10.3-stroke.x+aux.getX(i)*1.4;
        p.y += Math.sin(phase)*aux.getZ(i);
        p.z += Math.sin(phase+1.3)*aux.getW(i);
        fieldAt(waves,p.x,p.y,p.z,time,d);
        const x = MathUtils.euclideanModulo(pulse.x-u*pulse.z,1);
        const squeeze = MathUtils.smoothstep(x,0,.3)*(1-MathUtils.smoothstep(x,.3,pulse.w))*pulse.y;
        p.lerp(c.fromBufferAttribute(centre,i),squeeze).addScaledVector(d,sway.fieldAmp.value*(.45+.55*u));
        const angle = u*stroke.z*Math.PI*2-stroke.x;
        const reach = stroke.y*(.06+.94*u*u*u);
        p.y += .12*reach*Math.sin(angle+1.1);
        p.z += reach*Math.sin(angle);
        assert.ok(Number.isFinite(p.x+p.y+p.z));
      }
      test(time);
    }
    total += failures;
    console.log(seed,plan.oddity,steps/interval+1,'poses',geom.index.count/3,'faces',failures,'crossing pairs');
    creature.dispose();
  }
  assert.equal(total,0);
} finally { await server.close(); }

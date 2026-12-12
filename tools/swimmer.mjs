// Test indexed membranes at rest, cruise, burst, touch and recovery.
// CPU mirror of frillMaterial, curler wings and the swimmer branch of bodyPoint.
import assert from 'node:assert/strict';
import { Box3, Ray, Vector3, MathUtils } from 'three/webgpu';
import { createServer } from 'vite';

const ray = new Ray(), hit = new Vector3();
function cuts(a, b) {
  for (let j = 0; j < 3; j++) {
    ray.origin.copy(a[j]);
    ray.direction.subVectors(a[(j+1)%3], ray.origin);
    const length = ray.direction.length();
    ray.direction.normalize();
    if (ray.intersectTriangle(b[0], b[1], b[2], false, hit)
      && hit.distanceTo(ray.origin) < length - 1e-7) return true;
  }
  return false;
}

const FRILL = 1, WING = 2, SKIN = 4;
function surface(geometry, frill) {
  const {position, normal, aux} = geometry.attributes;
  const points = Array.from({length:position.count}, () => new Vector3());
  const index = geometry.index.array;
  // bodyMesh emits [a, a+1, a+stride]. The first and last columns share
  // the same skin. Verify both copies before welding them for adjacency.
  const stride = frill ? 0 : index[2];
  if (!frill) {
    assert.ok(stride > 2 && points.length % stride === 0);
    for (let i = 0; i < points.length; i += stride) {
      const j = i + stride - 1;
      for (const attr of [position, normal, aux]) {
        for (let k = 0; k < attr.itemSize; k++) {
          assert.ok(Math.abs(attr.getComponent(i,k) - attr.getComponent(j,k)) < 1e-5,
            `curler seam mismatch at vertices ${i}, ${j}, component ${k}`);
        }
      }
    }
  }
  // The two sides of the animal share a stroke. Their normal corrections
  // have opposite signs because the two wings extend along opposite Z axes.
  if (!frill) {
    const sides = stride - 1;
    let moving = 0;
    for (let i = 0; i < points.length; i++) {
      if (!aux.getY(i)) continue;
      const column = i % stride;
      const mirror = i - column + (sides * 1.5 - column) % sides;
      assert.ok(aux.getX(i) > 0 && aux.getY(i) > 0);
      assert.ok(Math.abs(aux.getY(i) - aux.getY(mirror)) < 1e-6);
      assert.ok(Math.abs(aux.getZ(i) - aux.getZ(mirror)) < 1e-6);
      assert.ok(Math.abs(aux.getW(i) + aux.getW(mirror)) < 1e-6);
      moving++;
    }
    assert.ok(moving > 0, 'no wing lift');
  }
  const weld = i => !frill && (i+1) % stride === 0 ? i-stride+1 : i;
  const faces = [];
  for (let i=0; i<index.length; i+=3) {
    const ids = [index[i], index[i+1], index[i+2]];
    const kind = frill ? FRILL : ids.some(id => aux.getX(id)>0) ? WING : SKIN;
    faces.push({kind, id:i/3, ids, vertices:ids.map(id => points[weld(id)]), box:new Box3()});
  }
  return {attributes:geometry.attributes, points, stride, faces};
}

// The two meshes are indexed in strips. Refit a binary tree over contiguous
// triangles each pose instead of sorting every face of the body from scratch.
function tree(faces, lo=0, hi=faces.length) {
  if (hi-lo === 1) return faces[lo];
  const mid = (lo+hi) >> 1;
  const left = tree(faces,lo,mid), right = tree(faces,mid,hi);
  return {left, right, size:hi-lo, kind:left.kind|right.kind, box:new Box3()};
}
function refit(node) {
  const {box,vertices} = node;
  if (vertices) return box.makeEmpty().expandByPoint(vertices[0]).expandByPoint(vertices[1]).expandByPoint(vertices[2]);
  return box.copy(refit(node.left)).union(refit(node.right));
}
function intersections(root) {
  refit(root);
  let count = 0, first;
  function visit(a,b) {
    // The crest is planted inside the back. Test frill against frill and
    // every wing face against both meshes, excluding only shared vertices.
    if (!((a.kind|b.kind)&WING) && !(a.kind&b.kind&FRILL)) return;
    if (a === b) {
      if (a.left) {
        visit(a.left,a.left);
        visit(a.right,a.right);
        visit(a.left,a.right);
      }
      return;
    }
    if (!a.box.intersectsBox(b.box)) return;
    if (a.left && (!b.left || a.size >= b.size)) {
      visit(a.left,b);
      visit(a.right,b);
    } else if (b.left) {
      visit(a,b.left);
      visit(a,b.right);
    } else {
      const u = a.vertices, v = b.vertices;
      if (u.includes(v[0]) || u.includes(v[1]) || u.includes(v[2])) return;
      if (cuts(u,v) || cuts(v,u)) {
        count++;
        first ??= [a,b].map(f => ({mesh:f.kind === FRILL ? 'frill' : f.kind === WING ? 'wing' : 'skin', face:f.id, vertices:f.ids}));
      }
    }
  }
  visit(root,root);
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
    const surfaces = [surface(plan.space.children.find(mesh=>mesh.geometry.attributes.fold).geometry,true)];
    if (plan.family === 'curler') surfaces.push(surface(plan.space.children[0].geometry,false));
    const faces = surfaces.flatMap(s => s.faces);
    const wings = faces.filter(f => f.kind === WING).length;
    if (plan.family === 'curler') assert.ok(wings > 0, 'missing integrated wings');
    const root = tree(faces);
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
      const beat = stroke.x*sway.finRatio.value;
      for (const {points,attributes,stride} of surfaces) {
        const {position,normal,fold,along,centre,aux} = attributes;
        for(let i=0;i<points.length;i++) {
          const p = points[i].fromBufferAttribute(position,i);
          if (fold) {
            const q = fold.getY(i) - beat + .15*Math.sin(time*.6+fold.getY(i)*.37);
            p.addScaledVector(s.fromBufferAttribute(normal,i),fold.getX(i)*Math.sin(q));
          } else {
            p.y += aux.getY(i)*Math.sin(aux.getZ(i)-beat);
          }
          const u = along.getX(i), a = u * stroke.z * Math.PI * 2 - stroke.x;
          const r = stroke.y*(.22+.78*u*u);
          fieldAt(waves,p.x,p.y,p.z,time,d);
          const x = MathUtils.euclideanModulo(pulse.x-u*pulse.z,1);
          const contraction = MathUtils.smoothstep(x,0,.3)*(1-MathUtils.smoothstep(x,.3,pulse.w))*pulse.y;
          p.lerp(c.fromBufferAttribute(centre,i),contraction).addScaledVector(d,sway.fieldAmp.value*(.45+.55*u));
          p.y += r*Math.sin(a);
          p.z += .3*r*Math.sin(a+1.1);
          if (!Number.isFinite(p.x+p.y+p.z)) throw Error(`invalid vertex ${i} at seed ${seed}, t=${time}`);
        }
        if (stride) for (let i=0; i<points.length; i+=stride) {
          const j = i+stride-1;
          assert.ok(points[i].distanceToSquared(points[j]) < 1e-12, `open seam ${i}, ${j} at seed ${seed}, t=${time}`);
        }
      }
      const result = intersections(root);
      if (result.count && failures===0) console.log(JSON.stringify({seed,time,...result}));
      failures += result.count;
      poses++;
    }
    console.log({seed,poses,triangles:faces.length,wings,failures,peakHz:peak});
    assert.equal(failures,0);
    assert.ok(peak<.45);
    plan.dispose();
  }
} finally { await server.close(); }

import { BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Quaternion, Vector3 } from 'three/webgpu';
import { buildCarpet } from '../flora/carpet';
import { unitAt } from '../genome/hash';
import { soilMaterials } from './soil';

/**
 * The foreground of a macro photograph on the ground (owner, 2026-12-11: "foreground soil and
 * foliage melting into blur"): between the lens and the subject there is always more floor, a
 * few shoots of moss, a stone, a dead leaf, so close that the lens turns them into soft shapes
 * along the bottom of the frame.
 *
 * With a long macro lens shot from the ground, the floor that near lies under the bottom of the
 * picture, so the fringe is a low bank whose crest just reaches into the frame, halfway between
 * the lens and the subject, with moss (or stones, in the desert) on top. It is built once, in
 * units of the frame's half height at that distance, and laid each frame across the view. As the
 * camera turns round the subject the bank's content slides sideways by the arc it would have
 * travelled were it fixed in the world (a strip that repeats, three copies wide), so it moves
 * across the frame faster than the subject, as a real foreground does. The depth of field does
 * the rest.
 */

export interface Fringe {
  group: Group;
  /** Lays the fringe for this camera, looking at `target`, over a ground plane at `groundY`. */
  place(camera: PerspectiveCamera, target: Vector3, groundY: number): void;
  setShare(share: number): void;
  dispose(): void;
}

/** Length of one repeat of the strip, in half frame heights (wider than any frame). */
const PERIOD = 5.2;
/** Depth of the bank's top, half frame heights, front to back. */
const DEPTH = 1.2;

/** Crest of the bank across the strip: 0 at the crest line, falling front and back, swelling slowly along it. */
function crest(x: number, z: number): number {
  const along = 0.06 * Math.sin((x / PERIOD) * Math.PI * 2 * 3 + 0.7) + 0.04 * Math.sin((x / PERIOD) * Math.PI * 2 * 7 + 2.1);
  return along - 0.35 * (z / (DEPTH * 0.5)) ** 2;
}

const forward = new Vector3(), down = new Vector3();

export function buildFringe(seed: number, desert: boolean, inner: number): Fringe {
  const key = (seed ^ 0x2f6b1c3d) >>> 0;
  const rand = (i: number, slot = 0) => unitAt(key, i, slot);
  const outer = new Group();
  outer.name = 'fringe';
  outer.visible = false;
  const strip = new Group();
  outer.add(strip);

  const carpet = buildCarpet(rand, {
    shoots: desert ? 0 : 3000, reach: 1, height: 0.15, stones: desert ? 40 : 8, grit: desert ? 700 : 120, setae: 0,
    stoneSize: desert ? 2.2 : 3, rock: desert ? 'desert' : 'pebble',
  }, []);
  const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3();
  const tiles: InstancedMesh[] = [];
  const counts: number[] = [];
  for (const part of carpet.parts) {
    const mesh = part.mesh;
    // The disc unrolled into one repeat of the strip: angle along it, radius across it.
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      m.decompose(p, q, s);
      const r = Math.min(1, Math.hypot(p.x, p.z)), a = Math.atan2(p.z, p.x);
      const x = (a / (Math.PI * 2)) * PERIOD, z = (r - 0.5) * DEPTH;
      p.set(x, p.y + crest(x, z), z);
      mesh.setMatrixAt(i, m.compose(p, q, s));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // Three copies side by side, sharing the instance data.
    for (const shift of [-PERIOD, 0, PERIOD]) {
      const copy = shift === 0 ? mesh : new InstancedMesh(mesh.geometry, mesh.material, mesh.count);
      if (copy !== mesh) { copy.instanceMatrix = mesh.instanceMatrix; copy.count = mesh.count; copy.frustumCulled = false; copy.castShadow = false; }
      copy.position.x = shift;
      strip.add(copy);
      tiles.push(copy);
      counts.push(mesh.count);
    }
  }
  const body = new Mesh(bankGeometry(), soilMaterials().crumb);
  body.frustumCulled = false;
  strip.add(body);

  return {
    group: outer,
    place(camera, target, groundY) {
      camera.getWorldDirection(forward);
      const tanV = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
      down.copy(camera.up).applyQuaternion(camera.quaternion);
      const ray = forward.clone().addScaledVector(down, -tanV * 0.97).normalize();
      const dx = target.x - camera.position.x, dz = target.z - camera.position.z;
      const toTarget = Math.hypot(dx, dz);
      const horizontal = Math.hypot(ray.x, ray.z);
      if (camera.position.y <= groundY || toTarget < 1e-3 || horizontal < 1e-3) { outer.visible = false; return; }
      // Halfway to the subject, along the view: the frame's bottom edge there, and its half height.
      const near = toTarget * 0.5;
      const edge = camera.position.y + (near / horizontal) * ray.y;
      const half = (near / horizontal) * tanV;
      const radius = toTarget - near;
      // Too near the subject's own patch, or the floor itself already in the frame: no bank.
      if (radius < inner || edge < groundY) { outer.visible = false; return; }
      const ux = -dx / toTarget, uz = -dz / toTarget;
      // On sand the bank sits lower: only the tops of its stones reach into the frame.
      outer.position.set(target.x + ux * radius, edge - half * (desert ? 0.07 : 0.01), target.z + uz * radius);
      outer.rotation.set(0, Math.atan2(ux, uz), 0);
      outer.scale.setScalar(half);
      // The arc a world-fixed bank would have travelled past the lens, in strip units.
      const travel = (Math.atan2(-dx, -dz) * radius) / half;
      strip.position.x = -(((travel % PERIOD) + PERIOD) % PERIOD);
      outer.visible = true;
    },
    setShare(share) { tiles.forEach((x, i) => { x.count = Math.max(0, Math.round(counts[i] * share)); }); },
    dispose() {
      for (const part of carpet.parts) part.mesh.geometry.dispose();
      body.geometry.dispose();
    },
  };
}

/** The bank's body: three repeats of the crest, and a skirt falling far down to the floor. */
function bankGeometry(): BufferGeometry {
  const along = 240, across = 12;
  const pos: number[] = [];
  for (let j = 0; j <= across + 1; j++) {
    for (let i = 0; i <= along; i++) {
      const x = (i / along - 0.5) * PERIOD * 3;
      if (j <= across) {
        const z = (j / across - 0.5) * DEPTH;
        pos.push(x, crest(x, z) - 0.01, z);
      } else pos.push(x, -60, DEPTH * 0.5);
    }
  }
  const index: number[] = [];
  for (let j = 0; j <= across; j++) for (let i = 0; i < along; i++) {
    const q = j * (along + 1) + i;
    index.push(q, q + along + 1, q + 1, q + 1, q + along + 1, q + along + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

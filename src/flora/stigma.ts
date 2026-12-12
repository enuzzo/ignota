import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { seamNormals, smoothLathe } from './shapes';

type Draw = (i: number, slot: number) => number;
const tau = Math.PI * 2;
const radial = 108, rows = 44;

/** The crest bulges off-axis. All instances fit inside a unit ball before scaling. */
export function papillaGeometry() {
  const g = smoothLathe([[.01, -.97], [.6, -.68], [.91, -.33], [.96, .06],
    [.77, .53], [.46, .84], [.01, .99]], 7, 10);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rib = .94 + .055 * Math.sin(4 * Math.atan2(z, x) + y);
    const p = new Vector3(x * rib + .085 * (y + .35), y, z * rib).clampLength(0, 1);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  seamNormals(g, 10, 7);
  return g;
}

/** Crown and its epidermis in one rigid frame. Sample the final triangles so each root
 * penetrates the cuticle even where the lobes bend sharply away from a round profile. */
export function stigma(rand: Draw, D: number) {
  const crownGeo = smoothLathe([[0.0005, 0.262], [0.022, 0.27], [0.043, 0.278], [0.075, 0.299], [0.094, 0.325], [0.088, 0.35], [0.065, 0.369], [0.03, 0.378], [0.0005, 0.38]]
    .map(([r, y]) => [r * D, y * D] as [number, number]), rows, radial);
  const phase = rand(6, 40) * tau;
  const pos = crownGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const t = Math.min(1, Math.max(0, (y / D - .33) / .04));
    const w = 1 - t * t * (3 - 2 * t);
    const k = 1 + .07 * w * Math.sin(9 * a + phase + .6 * Math.sin(3 * a));
    pos.setXYZ(i, x * k * 1.06, y - .003 * D * w * (1 + Math.sin(9 * a + phase)), z * k / 1.06);
  }
  crownGeo.computeVertexNormals();
  seamNormals(crownGeo, radial, rows);
  const normal = crownGeo.attributes.normal;
  const papillae: Matrix4[] = [], grainsM: Matrix4[] = [];
  // Variable-radius Poisson rejection in 3D, shared by all four zones. The largest
  // possible pair of bounds plus clearance fits in one grid cell.
  const cell = .009 * D;
  const cells = new Map<number, { at: Vector3; radius: number }[]>();
  const root = new Vector3(), axis = new Vector3(), scratch = new Vector3();
  const up = new Vector3(0, 1, 0), q = new Quaternion(), spin = new Quaternion();
  function place(count: number, lo: number, hi: number, salt: number, fringe = false, grain = false) {
    let accepted = 0;
    candidate: for (let i = 0; accepted < count && i < count * 10; i++) {
      const u = rand(i, salt) * radial;
      const v = (lo + (hi - lo) * rand(i, salt + 1)) * rows;
      const a = u % 1, b = v % 1;
      const k = Math.floor(v) * (radial + 1) + Math.floor(u);
      const upper = a + b > 1;
      const origin = upper ? k + radial + 2 : k;
      const along = upper ? 1 - a : a, rise = upper ? 1 - b : b;
      const step = upper ? -1 : 1;
      function interpolate(out: Vector3, attr: typeof pos) {
        out.fromBufferAttribute(attr, origin).multiplyScalar(1 - along - rise)
          .addScaledVector(scratch.fromBufferAttribute(attr, origin + step), along)
          .addScaledVector(scratch.fromBufferAttribute(attr, origin + step * (radial + 1)), rise);
      }
      interpolate(root, pos);
      // Avoid crowding the pole and the attachment to the style.
      if (Math.hypot(root.x, root.z) < D * (grain ? .061 : .1 * rand(i, salt + 2))) continue;
      interpolate(axis, normal);
      axis.normalize();
      if (fringe) axis.lerp(scratch.set(root.x, 0, root.z).normalize(), .42).normalize();
      const width = D * (grain ? .00165 + .00185 * rand(i, salt + 3) :
        (.00085 + .001 * rand(i, salt + 3)) * (fringe ? .86 : 1));
      const height = width * (grain ? .62 : (fringe ? 1.55 : 1.08) + .53 * rand(i, salt + 4));
      const radius = Math.max(width, height);
      root.addScaledVector(axis, height * .26);
      const key = Math.floor(root.x / cell) + 64 * Math.floor(root.z / cell) + 4096 * Math.floor(root.y / cell);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const bucket = cells.get(key + x + 64 * z + 4096 * y);
        if (bucket) for (const other of bucket) {
          if (root.distanceToSquared(other.at) < (radius + other.radius + .00027 * D) ** 2) continue candidate;
        }
      }
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push({ at: root.clone(), radius });
      q.setFromUnitVectors(up, axis).multiply(spin.setFromAxisAngle(up, tau * rand(i, salt + 5)));
      const scale = scratch.set(width, height, width * (.71 + .28 * rand(i, salt + 6)));
      (grain ? grainsM : papillae).push(new Matrix4().compose(root, q, scale));
      accepted++;
    }
  }
  place(504, .68, 1, 300);
  place(252, .51, .68, 320);
  place(84, .43, .51, 340, true);
  place(120, .26, .45, 380, false, true);
  return { crownGeo, papillae, grainsM };
}

/**
 * Ambient occlusion, worked out once when a creature is born.
 *
 * Each coat element is a capsule (root, tip, radius). For a point, every nearby capsule hides
 * a piece of the sky about as large as the disc it shows from there (r^2 / d^2 of a
 * hemisphere); the pieces add up and the light left is exp(-k * sum). Capsules further than
 * the cell size count for nothing. Elements are sampled at root, middle and tip, body
 * vertices where they are. A grid with numeric keys and a stamp per query (no allocations)
 * keeps a full coat to a few tens of milliseconds, and nothing at all per frame.
 */
export interface Capsule {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  r: number;
}

const STRENGTH = 0.75;
const key = (x: number, y: number, z: number) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);

export class OcclusionField {
  private cells = new Map<number, number[]>();
  private size: number;
  private stamp: Uint32Array;
  private query = 0;
  private data: Float32Array;

  /** `cell`: grid cell size, about the length of the longest element; also the reach of a capsule's shade. */
  constructor(capsules: Capsule[], cell: number) {
    this.size = Math.max(cell, 1e-3);
    this.stamp = new Uint32Array(capsules.length);
    this.data = new Float32Array(capsules.length * 8);
    capsules.forEach((c, i) => {
      const ux = c.bx - c.ax, uy = c.by - c.ay, uz = c.bz - c.az;
      this.data.set([c.ax, c.ay, c.az, ux, uy, uz, c.r, Math.sqrt(ux * ux + uy * uy + uz * uz)], i * 8);
      const s = this.size;
      const x0 = Math.floor((Math.min(c.ax, c.bx) - c.r) / s), x1 = Math.floor((Math.max(c.ax, c.bx) + c.r) / s);
      const y0 = Math.floor((Math.min(c.ay, c.by) - c.r) / s), y1 = Math.floor((Math.max(c.ay, c.by) + c.r) / s);
      const z0 = Math.floor((Math.min(c.az, c.bz) - c.r) / s), z1 = Math.floor((Math.max(c.az, c.bz) + c.r) / s);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
        const k = key(x, y, z);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(i);
      }
    });
  }

  /** Share of the sky (0..1) seen from (x, y, z), ignoring capsule `self`. */
  visibility(x: number, y: number, z: number, self = -1): number {
    const s = this.size, reach2 = s * s, d = this.data;
    const cx = Math.floor(x / s), cy = Math.floor(y / s), cz = Math.floor(z / s);
    const q = ++this.query;
    if (self >= 0) this.stamp[self] = q;
    let sum = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const list = this.cells.get(key(cx + i, cy + j, cz + k));
      if (!list) continue;
      for (let n = 0; n < list.length; n++) {
        const index = list[n];
        if (this.stamp[index] === q) continue;
        this.stamp[index] = q;
        const o = index * 8;
        const ax = d[o], ay = d[o + 1], az = d[o + 2], ux = d[o + 3], uy = d[o + 4], uz = d[o + 5], r = d[o + 6], len = d[o + 7];
        const len2 = len * len || 1e-9;
        let t = ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - (ax + ux * t), dy = y - (ay + uy * t), dz = z - (az + uz * t);
        let d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > reach2) continue;
        d2 = Math.max(d2, r * r * 1.2);
        // A capsule shows more than a sphere: its length counts where it is close.
        const stretch = 1 + Math.min(len / Math.sqrt(d2), 3) * 0.6;
        sum += Math.min((r * r) / d2, 1) * stretch;
      }
    }
    return Math.exp(-STRENGTH * sum);
  }
}

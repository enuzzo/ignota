import { BufferAttribute, BufferGeometry, Matrix4, Vector3, type Camera, type Mesh, type Scene } from 'three/webgpu';

/**
 * Frills: ruffled sheets rooted along a line (a collar round a body, a skirt). The mesh is a
 * flat strip; the vertex shader pleats it (creature/material.ts, frillMaterial). Every point
 * moves only across the strip's plane, never along it, so however deep the pleats the sheet
 * cannot pass through itself.
 *
 * Per vertex, `fold` = (amplitude A, phase, A times the local phase rate, rate of A across).
 * The folded point is p + S A sin(phase); its normal follows from the two slopes (see the
 * shader). Pleats are uneven on purpose: each one's length wanders, long ones deeper, short
 * ones shallower, as evenly spaced equal folds looked machined.
 */
export interface FrillSpec {
  /** Root line. */
  points: Vector3[];
  /** Unit direction across the strip at each root point, away from the body. */
  out: Vector3[];
  width: number[];
  /** A closed loop (a collar) or an open run. */
  closed: boolean;
  /** Pleats along the whole length. */
  folds: number;
  /** Sideways swing of the free edge, in widths. */
  swing: number;
  phase: number;
  /** Freedom, contraction centre, place along the creature, thickness for the light. */
  free: number;
  centre: Vector3;
  g: number;
  thick: number;
  /**
   * A fin along a swimming body: the place along the creature and the contraction centre of
   * each root point (its spine point), so the sheet strokes with the body under it. They
   * replace `g` and `centre`.
   */
  /**
   * Keep ribs from steering the fin. Fans use parallel rays along a fixed axis. The ribs of a supple veil turn over
   * as long a way as they are long: where its root bends within a row, wide ribs crossed and the edge ran backwards.
   */
  ruling?: 'spinal' | 'fan' | 'supple';
  gs?: number[];
  centres?: Vector3[];
}

const ACROSS = 12;
/** Rows of a strip that is sorted by its distance. One sheet folds over itself, so a whole one is too much. */
const STRIP = 8;

export function frillGeometry(specs: FrillSpec[]): BufferGeometry {
  const position: number[] = [], normal: number[] = [], ftan: number[] = [], fold: number[] = [];
  const along: number[] = [], centre: number[] = [], part: number[] = [], shade: number[] = [], index: number[] = [];
  const T = new Vector3(), O = new Vector3(), S = new Vector3();
  const sheets: Sheet[] = [];
  for (const f of specs) {
    const n = f.points.length, rows = f.closed ? n + 1 : n;
    const at = (i: number) => f.points[f.closed ? i % n : Math.min(i, n - 1)];
    const arc: number[] = [0];
    for (let i = 1; i < rows; i++) arc.push(arc[i - 1] + at(i).distanceTo(at(i - 1)));
    const total = arc[rows - 1] || 1;
    const k = (TAU * f.folds) / total, seed = 7.3 * f.phase;
    // Phase run with wandering pleat lengths, closed loops scaled to a whole number of pleats.
    const phase: number[] = [f.phase], rate: number[] = [], deep: number[] = [];
    for (let i = 0; i < rows; i++) {
      const q = arc[i] * k;
      const w = 1 + 0.3 * Math.sin(0.37 * q + seed) + 0.2 * Math.sin(0.83 * q + 1.7 * seed + 2);
      rate.push(k * w);
      deep.push(w ** -0.8 * (1 + 0.16 * Math.sin(0.59 * q + 2.3 * seed + 4)));
      if (i > 0) phase.push(phase[i - 1] + k * w * (arc[i] - arc[i - 1]));
    }
    if (f.closed) {
      const s = (TAU * f.folds) / Math.max(phase[rows - 1] - phase[0], 1e-6);
      for (let i = 0; i < rows; i++) { phase[i] = f.phase + (phase[i] - f.phase) * s; rate[i] *= s; }
    }
    const eased = f.ruling === 'supple' ? supple(f, arc) : null;
    const base = position.length / 3;
    for (let i = 0; i < rows; i++) {
      const p = at(i), j = f.closed ? i % n : Math.min(i, n - 1);
      T.subVectors(at(f.closed ? i + 1 : Math.min(i + 1, n - 1)), at(f.closed ? (i - 1 + n) % n : Math.max(i - 1, 0))).normalize();
      O.copy(f.out[j]);
      if (f.ruling === 'spinal' && f.centres) {
        T.subVectors(f.centres[Math.min(j + 1, n - 1)], f.centres[Math.max(j - 1, 0)]).normalize();
      }
      if (eased) { T.copy(eased[i].along); O.copy(eased[i].out); }
      if (f.ruling === 'fan') T.addScaledVector(O, -T.dot(O)).normalize();
      else O.addScaledVector(T, -O.dot(T)).normalize();
      S.crossVectors(T, O).normalize();
      const t = arc[i] / total;
      const fade = f.closed ? 1 : smooth(0, 0.13, Math.min(t, 1 - t));
      const w = f.width[j] * (0.05 + 0.95 * Math.sqrt(fade));
      for (let a = 0; a <= ACROSS; a++) {
        const v = a / ACROSS, e = Math.max(v ** 1.5, 1e-4);
        const amp = f.swing * w * e * deep[i] * fade;
        position.push(p.x + O.x * w * v, p.y + O.y * w * v, p.z + O.z * w * v);
        normal.push(S.x, S.y, S.z);
        ftan.push(T.x, T.y, T.z);
        fold.push(amp, phase[i], amp * rate[i], f.swing * 1.5 * Math.sqrt(v) * deep[i] * fade);
        const c = f.centres ? f.centres[j] : f.centre;
        along.push(f.gs ? f.gs[j] : f.g, v, arc[i]);
        centre.push(c.x, c.y, c.z);
        part.push(f.free, f.thick);
        shade.push(0.5 + 0.5 * v);
      }
    }
    const start = index.length;
    for (let i = 0; i < rows - 1; i++) for (let a = 0; a < ACROSS; a++) {
      const p = base + i * (ACROSS + 1) + a, q = p + ACROSS + 1;
      index.push(p, q, p + 1, p + 1, q, q + 1);
    }
    for (let from = 0; from < rows - 1; from += STRIP) {
      const to = Math.min(rows - 1, from + STRIP), j = Math.floor((from + to) / 2) % n, row = ACROSS * 6;
      sheets.push({ of: specs.indexOf(f), first: start + from * row, count: (to - from) * row, middle: f.points[j].clone().addScaledVector(f.out[j], 0.5 * f.width[j]), depth: 0 });
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('ftan', new BufferAttribute(new Float32Array(ftan), 3));
  geometry.setAttribute('fold', new BufferAttribute(new Float32Array(fold), 4));
  geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 3));
  geometry.setAttribute('centre', new BufferAttribute(new Float32Array(centre), 3));
  geometry.setAttribute('part', new BufferAttribute(new Float32Array(part), 2));
  geometry.setAttribute('shade', new BufferAttribute(new Float32Array(shade), 1));
  geometry.setIndex(index);
  geometry.userData.sheets = sheets;
  return geometry;
}

/** The heading of an open root line and its ribs, each the mean of those about as far as the ribs are long. */
function supple(f: FrillSpec, arc: number[]): { along: Vector3; out: Vector3 }[] {
  const n = f.points.length;
  const heading = f.points.map((_, i) => new Vector3().subVectors(f.points[Math.min(i + 1, n - 1)], f.points[Math.max(i - 1, 0)]).normalize());
  return f.points.map((_, i) => {
    const along = new Vector3(), out = new Vector3(), reach = Math.max(f.width[i], 1e-6);
    const add = (j: number) => {
      const d = Math.abs(arc[j] - arc[i]) / reach;
      if (d >= 1) return false;
      const w = (1 - d * d) ** 2; along.addScaledVector(heading[j], w); out.addScaledVector(f.out[j], w);
      return true;
    };
    for (let j = i; j < n && add(j); j++);
    for (let j = i - 1; j >= 0 && add(j); j--);
    return { along: along.normalize(), out: out.normalize() };
  });
}

interface Sheet { of: number; first: number; count: number; middle: Vector3; depth: number }

/**
 * Sheets are see-through, so the far ones must be drawn first, and within each its far strips: they change places
 * in the index when the camera or the animal has turned by a degree or two. Two sheets never trade strips: where
 * one strip lay above the other sheet and the next below it, a square patch showed. Returned as the mesh's onBeforeRender.
 */
export function farSheetsFirst(mesh: Mesh) {
  const sheets = mesh.geometry.userData.sheets as Sheet[], index = mesh.geometry.index!;
  const source = index.array.slice(), way = new Vector3(), last = new Vector3(), home = new Matrix4();
  let order = sheets.map((_, i) => i).join();
  const whole: number[] = [], strips: number[] = [];
  for (const s of sheets) strips[s.of] = (strips[s.of] ?? 0) + 1;
  return (_renderer: unknown, scene: Scene, camera: Camera) => {
    // A lamp's view needs no order.
    if (scene.name.startsWith('Shadow')) return;
    camera.getWorldDirection(way).transformDirection(home.copy(mesh.matrixWorld).invert());
    if (way.dot(last) > 0.9996) return;
    last.copy(way);
    whole.length = 0;
    for (const s of sheets) { s.depth = s.middle.dot(way); whole[s.of] = (whole[s.of] ?? 0) + s.depth / strips[s.of]; }
    const sorted = sheets.map((_, i) => i).sort((a, b) => {
      const p = sheets[a], q = sheets[b];
      return p.of === q.of ? q.depth - p.depth : whole[q.of] - whole[p.of] || p.of - q.of;
    }), now = sorted.join();
    if (now === order) return;
    order = now;
    let o = 0;
    for (const i of sorted) { const s = sheets[i]; index.array.set(source.subarray(s.first, s.first + s.count), o); o += s.count; }
    index.needsUpdate = true;
  };
}

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

import { BufferAttribute, BufferGeometry } from 'three/webgpu';

/**
 * Unit shapes of the coat's elements. In the mesh, y runs 0..1 from root to tip and x, z are
 * the cross-section in element radii (1 at the widest). The vertex shader scales them by each
 * instance's length and radius, places and bends them (motion/sway.ts), so one small mesh
 * serves thousands of instances.
 *
 * Shapes are designed as profiles in radii (height and radius in the same unit) for a nominal
 * length over width, then squeezed to height 1. Normals are taken in that squeezed space: the
 * shader multiplies their y by radius / length, which is exactly the inverse transpose of each
 * instance's scale, so normals stay right however an instance is stretched.
 *
 * Every vertex also carries `form` (vec4): painted shade (1 outside, darker down a bore),
 * cavity depth below the rim in inner radii, a lip flag (the rounded rim of a mouth), and the
 * colour gradient from root (0) to tip (1).
 */

export type ElementKind =
  | 'straw' | 'cup' | 'trumpet' | 'finger' | 'spine' | 'knob' | 'bead' | 'drum'
  | 'paddle' | 'bristle' | 'rod' | 'tentacle' | 'cilia' | 'frond' | 'grain' | 'lappet'
  // 2026-12-10, real families (docs/FAUNA-NOTES.md): bubble-tip tentacle, pinnate radiole.
  // (The ceras of the sea slugs went with them on 2026-12-11.)
  | 'flask' | 'plume';

export type Detail = 'full' | 'light';

/** A profile point: radius and height in element radii, and its form values. */
interface Point { r: number; h: number; shade?: number; cav?: number; lip?: number; grad?: number }

interface Surface {
  rows: number;
  /** Distinct points around each row (the seam column is added when meshing). Rows may
   * differ: a tip takes more sides than the shaft below it, and the rows are zipped. */
  sides(row: number): number;
  /** Position at (row, share of the turn 0..1), unit space, written into `out`. */
  at(row: number, around: number, out: number[]): void;
  form(row: number): [number, number, number, number];
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/**
 * Meshes a surface given on rows of points round it, closing each row. Normals by central
 * differences along and around (one-sided at the ends): a repeated point makes a crease. A
 * row shrunk to a point (a pole) takes the mean of its ring's normals, the axis itself, so a
 * round end has no star of tilted normals. Rows with different side counts are zipped
 * together by angle, so a tip can be finely divided without paying for it down the shaft.
 */
function mesh(surfaces: Surface[]): BufferGeometry {
  const positions: number[] = [], normals: number[] = [], forms: number[] = [], index: number[] = [];
  const p = [0, 0, 0], q = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], ring: number[] = [];
  for (const s of surfaces) {
    const starts: number[] = [];
    for (let i = 0; i < s.rows; i++) {
      const n = s.sides(i), f = s.form(i);
      const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, s.rows - 1);
      starts.push(positions.length / 3);
      ring.length = 0;
      let mx = 0, my = 0, mz = 0, extent = 0, x0 = 0, y0 = 0, z0 = 0;
      for (let j = 0; j <= n; j++) {
        const u = j / n;
        s.at(i1, u, a); s.at(i0, u, b);
        for (let k = 0; k < 3; k++) p[k] = a[k] - b[k];
        s.at(i, u + 1 / n, a); s.at(i, u - 1 / n, b);
        for (let k = 0; k < 3; k++) q[k] = a[k] - b[k];
        let nx = p[1] * q[2] - p[2] * q[1], ny = p[2] * q[0] - p[0] * q[2], nz = p[0] * q[1] - p[1] * q[0];
        const len = Math.hypot(nx, ny, nz);
        if (len < 1e-12) { nx = 0; ny = i === 0 ? -1 : 1; nz = 0; } else { nx /= len; ny /= len; nz /= len; }
        s.at(i, u, a);
        if (j === 0) { x0 = a[0]; y0 = a[1]; z0 = a[2]; }
        extent = Math.max(extent, Math.hypot(a[0] - x0, a[1] - y0, a[2] - z0));
        positions.push(a[0], a[1], a[2]);
        ring.push(nx, ny, nz);
        if (j < n) { mx += nx; my += ny; mz += nz; }
        forms.push(...f);
      }
      const ml = Math.hypot(mx, my, mz);
      if (extent < 1e-2 && ml > 1e-6) for (let j = 0; j <= n; j++) ring.splice(j * 3, 3, mx / ml, my / ml, mz / ml);
      normals.push(...ring);
    }
    for (let i = 0; i < s.rows - 1; i++) {
      const A = starts[i], B = starts[i + 1], na = s.sides(i), nb = s.sides(i + 1);
      let ja = 0, jb = 0;
      while (ja < na || jb < nb) {
        if (ja < na && (jb >= nb || (ja + 1) / na <= (jb + 1) / nb)) { index.push(A + ja, A + ja + 1, B + jb); ja++; }
        else { index.push(A + ja, B + jb + 1, B + jb); jb++; }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('form', new BufferAttribute(new Float32Array(forms), 4));
  geometry.setIndex(index);
  return geometry;
}

interface LatheOptions {
  /** Total height in radii (twice the nominal length over width). */
  height: number;
  sides: number;
  /** From this row on, the rows take `tipSides` round: a round end seen up close. */
  tipRow?: number;
  tipSides?: number;
  /** Squash of the cross-section along z (1 round). */
  flat?: number;
  /** Bends radius and height at (point, angle): a ruffled rim. */
  warp?: (point: Point, angle: number) => { r: number; h: number };
}

/** A profile turned round the y axis. */
function lathe(points: Point[], o: LatheOptions): Surface {
  const flat = o.flat ?? 1;
  const tipRow = o.tipRow ?? points.length, tipSides = Math.max(o.tipSides ?? o.sides, o.sides);
  return {
    rows: points.length,
    sides: (i) => (i >= tipRow ? tipSides : o.sides),
    at(i, u, out) {
      const a = u * Math.PI * 2;
      const pt = points[i];
      const w = o.warp ? o.warp(pt, a) : pt;
      const r = Math.max(w.r, 1e-3);
      out[0] = Math.cos(a) * r;
      out[1] = w.h / o.height;
      out[2] = Math.sin(a) * r * flat;
    },
    form(i) {
      const pt = points[i];
      return [pt.shade ?? 1, pt.cav ?? 0, pt.lip ?? 0, pt.grad ?? Math.min(Math.max(pt.h / o.height, 0), 1)];
    },
  };
}

/** Points on a circle in the profile plane, from angle a0 to a1 (k = 1..steps, a0 excluded). */
function arc(cr: number, ch: number, radius: number, a0: number, a1: number, steps: number, extra: Partial<Point> = {}, hScale = 1): Point[] {
  const out: Point[] = [];
  for (let k = 1; k <= steps; k++) {
    const a = a0 + ((a1 - a0) * k) / steps;
    out.push({ r: cr + Math.cos(a) * radius, h: ch + Math.sin(a) * radius * hScale, ...extra });
  }
  return out;
}

/** Full detail is what the high tier draws, also in macro close-ups: rounder profiles there. */
const pick = (detail: Detail, full: number, light: number) => (detail === 'full' ? Math.round(full * 1.4) : light);
/** Sides round an element: at full detail never fewer than 22, so a macro shot shows no facets. */
const sidesFor = (detail: Detail, full: number, light: number) => (detail === 'full' ? Math.max(full, 22) : light);
/**
 * Sides round a round end (ball, bulb, knob, rim, cap). The medium and low tiers draw the light
 * meshes in macro close-ups too, where 7 to 9 sides read as boxes: an end never takes fewer
 * than 16 there, and 30 at full detail. Only the end pays for them (lathe `tipRow`).
 */
const tipFor = (detail: Detail) => (detail === 'full' ? 30 : 16);
/** Steps over a quarter turn of a round end, so its profile is as round as its outline. */
const capSteps = (detail: Detail, full: number, light: number) => (detail === 'full' ? Math.max(Math.round(full * 1.4), 9) : Math.max(light, 5));

/**
 * Open tube: a wall, a rounded lip as thick as a fifth of the radius, a bore down to 55
 * percent of the height whose shade falls into the dark, and a floor.
 */
function straw(detail: Detail): BufferGeometry {
  const H = 4.4, top = H - 0.14, inner = 0.6, depth = 0.55 * H, floor = 0.12;
  const pts: Point[] = [];
  const nWall = pick(detail, 6, 4);
  for (let k = 0; k <= nWall; k++) pts.push({ r: 1 + 0.04 * Math.sin((Math.PI * k) / nWall), h: (top * k) / nWall });
  pts.push(...arc((1 + inner) / 2, top, (1 - inner) / 2, 0, Math.PI, capSteps(detail, 6, 6), { lip: 1, grad: 1 }, 0.8));
  const nBore = pick(detail, 5, 3);
  for (let k = 1; k <= nBore; k++) {
    const t = k / nBore;
    pts.push({ r: inner, h: top - depth * t, shade: 0.85 + (floor - 0.85) * t ** 0.6, cav: (depth * t) / inner, grad: 1 });
  }
  pts.push({ ...pts[pts.length - 1] });
  pts.push({ r: 0, h: top - depth, shade: floor * 0.6, cav: depth / inner, grad: 1 });
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 14, 9), tipRow: nWall - 1, tipSides: tipFor(detail) })]);
}

/** A short cup flaring to its mouth from a root a third as wide, with a shallow light bore. */
function cup(detail: Detail): BufferGeometry {
  const H = 3.2, top = H - 0.1, root = 0.34, wall = 0.24, depth = 0.3 * H, floor = 0.5;
  const outer = (h: number) => root + (1 - root) * Math.max(h / top, 0) ** 2.1;
  const pts: Point[] = [];
  const nWall = pick(detail, 8, 5);
  for (let k = 0; k <= nWall; k++) pts.push({ r: outer((top * k) / nWall), h: (top * k) / nWall });
  pts.push(...arc(1 - wall / 2, top, wall / 2, 0, Math.PI, capSteps(detail, 5, 6), { lip: 1, grad: 1 }));
  const nBore = pick(detail, 5, 3);
  for (let k = 1; k <= nBore; k++) {
    const t = k / nBore, h = top - depth * t;
    pts.push({ r: Math.max(outer(h) - wall, 0.06), h, shade: 0.9 + (floor - 0.9) * t ** 0.8, cav: (depth * t) / (1 - wall), grad: 1 });
  }
  pts.push({ ...pts[pts.length - 1] });
  pts.push({ r: 0, h: top - depth, shade: floor * 0.85, cav: depth / (1 - wall), grad: 1 });
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 14, 10), tipRow: Math.floor(nWall / 2), tipSides: tipFor(detail) })]);
}

/**
 * Trumpet: a slender stem widening into a bell whose rim is gathered into five uneven lobes
 * that rise and fall, a thick rounded lip, and a throat running down into the dark.
 */
function trumpet(detail: Detail): BufferGeometry {
  const H = 5.6, top = H - 0.16, neck = 0.6 * top, wall = 0.26, depth = 0.36 * H;
  const outer = (h: number) => h < neck ? 0.34 + 0.2 * (h / neck) : 0.54 + 0.46 * ((h - neck) / (top - neck)) ** 1.7;
  const pts: Point[] = [];
  const nStem = pick(detail, 6, 4), nBell = pick(detail, 9, 5);
  for (let k = 0; k <= nStem; k++) pts.push({ r: outer((neck * k) / nStem), h: (neck * k) / nStem, grad: 0.5 * (k / nStem) });
  for (let k = 1; k <= nBell; k++) {
    const h = neck + ((top - neck) * k) / nBell;
    pts.push({ r: outer(h), h, grad: 0.5 + 0.5 * (k / nBell) });
  }
  pts.push(...arc(1 - wall / 2, top, wall / 2, 0, Math.PI, capSteps(detail, 5, 6), { lip: 1, grad: 1 }));
  const nThroat = pick(detail, 6, 4);
  for (let k = 1; k <= nThroat; k++) {
    const t = k / nThroat, h = top - depth * t;
    const r = Math.max(outer(h) - wall, 0.04);
    pts.push({ r, h, shade: 0.9 + (0.4 - 0.9) * t ** 0.6, cav: (depth * t) / Math.max(r, 0.24), grad: 1 });
  }
  pts.push({ r: 0, h: top - depth - 0.05, shade: 0.35, cav: depth / 0.24, grad: 1 });
  const warp = (pt: Point, a: number) => {
    const f = smooth(neck + 0.1, top, pt.h) ** 1.3;
    if (f <= 0) return pt;
    const w = 5 * a + 1.1 * Math.sin(2 * a + 1.3);
    return { r: pt.r * (1 + f * (0.12 * Math.sin(w) + 0.025 * Math.sin(11 * a + 0.6))), h: pt.h + f * (0.16 * Math.cos(w) - 0.07 * Math.sin(w)) };
  };
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 24, 14), tipRow: nStem, tipSides: tipFor(detail) + 4, warp })]);
}

/** Fat finger: narrow root, full width three quarters up, a round tip. `aspect`: length over width. */
function finger(aspect: number, detail: Detail): BufferGeometry {
  const H = 2 * aspect, top = H - 1;
  const pts: Point[] = [];
  const n = pick(detail, 8, 5);
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    pts.push({ r: 0.55 + 0.45 * smooth(0, 0.9, t), h: t * top });
  }
  pts.push(...arc(0, top, 1, 0, Math.PI / 2, capSteps(detail, 7, 6)));
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 14, 9), tipRow: n - 1, tipSides: tipFor(detail) })]);
}

/** Spine: full width for half its length, then thinning to half and ending round. */
function spine(detail: Detail): BufferGeometry {
  const H = 10, top = H - 0.5;
  const pts: Point[] = [];
  const n = pick(detail, 9, 6);
  for (let k = 0; k <= n; k++) {
    const t = 1 - (1 - k / n) ** 1.4;
    pts.push({ r: 1 - 0.5 * smooth(0.4, 1, t), h: t * top });
  }
  pts.push(...arc(0, top, 0.5, 0, Math.PI / 2, capSteps(detail, 5, 5)));
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 10, 7), tipRow: n, tipSides: tipFor(detail) - 4 })]);
}

/** A ball on a thin stalk. `aspect`: length in ball diameters. */
function knob(aspect: number, detail: Detail): BufferGeometry {
  const H = 2 * aspect, stalk = 0.28, centre = H - 1;
  const a0 = -Math.acos(stalk);
  const neck = centre + Math.sin(a0);
  const pts: Point[] = [];
  const n = Math.max(3, Math.round(aspect * pick(detail, 1.6, 0.9)));
  for (let k = 0; k <= n; k++) {
    const h = (neck * k) / n;
    pts.push({ r: stalk * (1.25 - 0.25 * (h / neck)), h, grad: 0.8 * (h / H) });
  }
  const m = capSteps(detail, 12, 10);
  for (let k = 1; k <= m; k++) {
    const a = a0 + ((Math.PI / 2 - a0) * k) / m;
    pts.push({ r: Math.cos(a), h: centre + Math.sin(a), grad: 0.85 + 0.15 * (k / m) });
  }
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 12, 8), tipRow: n, tipSides: tipFor(detail) })]);
}

/** A ball sunk a third into the skin. Grains are the same shape with fewer sides. */
function bead(sides: number, rings: number): BufferGeometry {
  const H = 2, centre = 0.64;
  const pts: Point[] = [];
  for (let k = 0; k <= rings; k++) {
    const a = -Math.PI / 2 + (Math.PI * k) / rings;
    const h = centre + Math.sin(a);
    pts.push({ r: Math.cos(a), h, grad: Math.min(Math.max((h + 0.36) / 2, 0), 1) });
  }
  return mesh([lathe(pts, { height: H, sides })]);
}

/** A stack of four thin discs with grooves between them, half as tall as wide. */
function drum(detail: Detail): BufferGeometry {
  const H = 1.2, discs = 4, th = H / discs, edge = capSteps(detail, 5, 5);
  const pts: Point[] = [{ r: 0, h: -0.16, grad: 0 }, { r: 0.78, h: -0.16, grad: 0.1 }];
  for (let d = 0; d < discs; d++) {
    const y0 = d * th, grad = 0.1 + 0.8 * ((y0 + th / 2) / H);
    pts.push({ r: 0.78, h: y0, shade: 0.55, grad });
    for (let k = 1; k <= edge; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / (edge + 1);
      pts.push({ r: 0.86 + 0.14 * Math.cos(a), h: y0 + th * (0.5 + 0.45 * Math.sin(a)), grad });
    }
  }
  pts.push({ r: 0.78, h: H - 0.02, shade: 0.7, grad: 0.95 }, { r: 0.35, h: H - 0.05, grad: 1 }, { r: 0, h: H - 0.06, grad: 1 });
  // Seen from above a drum is its outline: every row takes the round-end sides.
  return mesh([lathe(pts, { height: H, sides: Math.max(sidesFor(detail, 20, 12), tipFor(detail)) })]);
}

/** A disc on a short stalk, facing sideways. */
function paddle(detail: Detail): BufferGeometry {
  const H = 4.4, centre = H - 1, stalk = 0.16, stalkTop = centre - 0.7;
  const stem: Point[] = [];
  for (let k = 0; k <= 4; k++) {
    const h = (stalkTop * k) / 4;
    stem.push({ r: stalk * (1.3 - 0.4 * (k / 4)), h, grad: 0.8 * (h / H) });
  }
  // The disc: a coin profile turned round its own axis, then laid so the axis runs along z.
  const coin: Point[] = [{ r: 0, h: -0.15 }, { r: 0.84, h: -0.15 }, ...arc(0.84, 0, 0.15, -Math.PI / 2, Math.PI / 2, capSteps(detail, 6, 6)), { r: 0.4, h: 0.12 }, { r: 0, h: 0.11 }];
  const sides = Math.max(sidesFor(detail, 24, 12), tipFor(detail) + 4);
  const disc: Surface = {
    rows: coin.length,
    sides: () => sides,
    at(i, u, out) {
      const a = u * Math.PI * 2, pt = coin[i], r = Math.max(pt.r, 1e-3);
      // (x, y, z) of the coin's own lathe, turned a quarter round x: y becomes -z.
      out[0] = Math.cos(a) * r;
      out[1] = (centre + Math.sin(a) * r) / H;
      out[2] = -pt.h;
    },
    form: () => [1, 0, 0, 0.92],
  };
  return mesh([lathe(stem, { height: H, sides: sidesFor(detail, 8, 6) }), disc]);
}

/** A hair with a blunt end. */
function bristle(detail: Detail): BufferGeometry {
  const H = 20, n = pick(detail, 5, 3);
  const pts: Point[] = [];
  for (let k = 0; k <= n; k++) pts.push({ r: 1 - 0.15 * (k / n), h: 0.96 * H * (k / n) });
  pts.push(...arc(0, 0.96 * H, 0.85, 0, Math.PI / 2, detail === 'full' ? 5 : 4, {}, (0.04 * H) / 0.85));
  // Hair-thin: its blunt end needs fewer sides than a ball to read round.
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 7, 5), tipRow: n, tipSides: detail === 'full' ? 22 : 9 })]);
}

/** A cut length of soft cord: thickening a little to a flat end with a rounded edge. */
function rod(detail: Detail): BufferGeometry {
  const H = 7, end = H - 0.24, n = pick(detail, 7, 4);
  const pts: Point[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    pts.push({ r: 0.74 + 0.26 * smooth(0.35, 0.95, t), h: t * end });
  }
  pts.push(...arc(0.76, end, 0.24, 0, Math.PI / 2, capSteps(detail, 4, 4), { lip: 0.5 }));
  pts.push({ r: 0.4, h: H - 0.02, grad: 1 }, { r: 0, h: H - 0.05, grad: 1 });
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 12, 8), tipRow: n - 1, tipSides: tipFor(detail) })]);
}

/**
 * Bubble tip (Entacmaea): a tentacle that narrows, swells into a bulb below its end, and ends
 * in a small nipple. Radius 1 is the bulb.
 */
function flask(aspect: number, detail: Detail): BufferGeometry {
  const H = 2 * aspect, tipR = 0.3, top = H - tipR;
  const raw = (t: number) => 0.66 - 0.18 * smooth(0, 0.5, t) + 0.52 * Math.exp(-(((t - 0.8) / 0.1) ** 2)) - 0.12 * smooth(0.9, 1, t);
  const pts: Point[] = [];
  const n = pick(detail, 16, 9);
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    pts.push({ r: Math.min(raw(t), 1), h: t * top });
  }
  pts.push(...arc(0, top, tipR, 0, Math.PI / 2, capSteps(detail, 4, 5)));
  // The bulb, from t 0.6, is the round end here.
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 14, 8), tipRow: Math.floor(0.6 * n), tipSides: tipFor(detail) })]);
}

/**
 * Pinnate radiole (serpulid crown, feather star arm): a slender core with two rows of
 * pinnules in one plane, leaning towards the tip and shortening up it. Radius 1 is the reach
 * of the longest pinnule, so the feather's span is its width.
 */
function plume(aspect: number, detail: Detail): BufferGeometry {
  const H = 2 * aspect, core = 0.17, end = H - core;
  const axisPts: Point[] = [];
  const n = pick(detail, 8, 5);
  for (let k = 0; k <= n; k++) axisPts.push({ r: core * (1 - 0.4 * (k / n)), h: (k / n) * end });
  axisPts.push(...arc(0, end, core * 0.6, 0, Math.PI / 2, capSteps(detail, 3, 4)));
  const surfaces: Surface[] = [lathe(axisPts, { height: H, sides: sidesFor(detail, 8, 5), tipRow: n, tipSides: detail === 'full' ? 22 : 10 })];
  const pairs = detail === 'full' ? 11 : 6, shaft = detail === 'full' ? 4 : 3, cap = detail === 'full' ? 3 : 2;
  // A closed root (a pole sunk in the core) first: a pinnule standing off the core showed an open cut tube.
  const rows = 1 + shaft + cap, sides = detail === 'full' ? 8 : 6;
  for (let i = 0; i < pairs; i++) {
    const f = (i + 0.5) / pairs, h0 = (0.14 + 0.82 * f) * H;
    const L = 0.95 * (1 - 0.6 * f ** 1.4), rise = 0.55 * L;
    for (const sign of [-1, 1]) {
      const dl = Math.hypot(L, rise), dx = (sign * L) / dl, dy = rise / dl;
      surfaces.push({
        rows, sides: () => sides,
        at(row, u, out) {
          const a = u * Math.PI * 2, r = Math.max(row - 1, 0);
          // Down the pinnule, tapering to a third, then a long rounded point (half an ellipse
          // three times as long as wide): never a cut end, never a folded blade.
          const s = Math.min(r / (shaft - 1), 1), end = 0.035;
          const th = r < shaft ? 0 : ((r - shaft + 1) / cap) * (Math.PI / 2);
          let rr = r < shaft ? 0.1 - (0.1 - end) * s ** 1.2 : end * Math.cos(th), past = r < shaft ? 0 : 3 * end * Math.sin(th);
          if (row === 0) { rr = 0; past = -0.06; }
          // Around the pinnule: z, and the in-plane normal (-dy, dx).
          const ox = -dy * Math.cos(a) * rr, oy = dx * Math.cos(a) * rr, oz = Math.sin(a) * rr;
          out[0] = sign * core * 0.8 + sign * L * s + dx * past + ox;
          out[1] = (h0 + rise * s + dy * past + oy) / H;
          out[2] = oz;
        },
        form: () => [1, 0, 0, Math.min(h0 / H + 0.1, 1)],
      });
    }
  }
  return mesh(surfaces);
}

/** The earlier kinds, as radius functions of height (0..1, radius 1 at the widest). */
function fromRadius(radius: (t: number) => number, rows: number, sides: number, flat = 1): BufferGeometry {
  const pts: Point[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = 1 - (1 - i / rows) ** 1.35;
    pts.push({ r: radius(t), h: t });
  }
  return mesh([lathe(pts, { height: 1, sides, flat })]);
}

/** A tapering arm: narrows to two fifths of its root and ends round, never in a point. */
function tentacle(aspect: number, detail: Detail): BufferGeometry {
  const H = 2 * aspect, tip = aspect > 12 ? 0.19 : 0.4, top = H - tip;
  const pts: Point[] = [];
  // A long hanging arm needs more rings to curve smoothly.
  const long = aspect > 12;
  const n = pick(detail, long ? 36 : 12, long ? 20 : 7);
  for (let k = 0; k <= n; k++) {
    const t = long ? k / n : 1 - (1 - k / n) ** 1.3;
    pts.push({ r: 1 - (1 - tip) * t ** (long ? 0.8 : 1.2), h: t * top });
  }
  pts.push(...arc(0, top, tip, 0, Math.PI / 2, capSteps(detail, 4, 5)));
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 12, 7), tipRow: n, tipSides: tipFor(detail) - 4 })]);
}
/** A lappet: a flat rounded flap, widest past its middle, a third as thick as wide. */
function lappet(aspect: number, detail: Detail): BufferGeometry {
  const H = 2 * aspect, top = H - 1;
  const pts: Point[] = [];
  const n = pick(detail, 7, 4);
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    pts.push({ r: 0.5 + 0.5 * smooth(0, 0.85, t), h: t * top });
  }
  pts.push(...arc(0, top, 1, 0, Math.PI / 2, capSteps(detail, 6, 6)));
  return mesh([lathe(pts, { height: H, sides: sidesFor(detail, 14, 9), tipRow: n - 2, tipSides: tipFor(detail), flat: 0.32 })]);
}
const cilia = (t: number) => (1 - t) ** 0.8;
const frond = (t: number) => (Math.sin(Math.min(1, t * 1.08) * Math.PI) ** 0.75 * 2.4 * (1 - 0.4 * t) + 0.25 * (1 - t)) / 2.4;

/**
 * Placement facts about a kind. Widths are diameters, in the same unit as the scatter's gaps.
 */
export interface ElementDef {
  /** Length over width of each mesh variant (several for kinds whose tip must stay round). */
  variants: number[];
  /** Length over width an instance may take; null for kinds scaled uniformly (round things). */
  stretch: [number, number] | null;
  /** 0 bends freely, 1 does not bend at all. */
  stiff: number;
  /** Spacing between roots as a multiple of the creature's unit spacing. */
  spacing: number;
  /** Width as a share of the measured gap to neighbours. */
  fill: number;
  /** Root sunk below the skin, in radii. */
  sink: number;
  /** Collision shape: a segment over [from, to] of the length, radius (in radii) rising from
   * `shaft` to `head` over [headFrom, headTo]. */
  capsule: { from: number; to: number; shaft: number; head: number; headFrom: number; headTo: number };
  /** Casts a shadow (small, numerous things do not). */
  shadow: boolean;
}

export const ELEMENTS: Record<ElementKind, ElementDef> = {
  straw: { variants: [2.2], stretch: [1.5, 3.4], stiff: 0.22, spacing: 1, fill: 0.95, sink: 0.25, capsule: { from: 0, to: 1, shaft: 1, head: 1, headFrom: 0, headTo: 1 }, shadow: true },
  cup: { variants: [1.6], stretch: [1.3, 2.4], stiff: 0.3, spacing: 1.1, fill: 1.05, sink: 0.2, capsule: { from: 0, to: 1, shaft: 0.4, head: 1, headFrom: 0.5, headTo: 1 }, shadow: true },
  trumpet: { variants: [2.8], stretch: [2.4, 3.4], stiff: 0.15, spacing: 1.35, fill: 1, sink: 0.25, capsule: { from: 0, to: 1, shaft: 0.42, head: 1.05, headFrom: 0.6, headTo: 1 }, shadow: true },
  finger: { variants: [2.3, 3.3, 4.6], stretch: [2, 5.2], stiff: 0.15, spacing: 1.1, fill: 0.9, sink: 0.3, capsule: { from: 0, to: 1, shaft: 0.6, head: 1, headFrom: 0, headTo: 0.75 }, shadow: true },
  spine: { variants: [5], stretch: [3, 7], stiff: 0.65, spacing: 1, fill: 0.85, sink: 0.3, capsule: { from: 0, to: 1, shaft: 1, head: 0.5, headFrom: 0.4, headTo: 1 }, shadow: true },
  knob: { variants: [2.6, 6.5], stretch: null, stiff: 0.25, spacing: 1.2, fill: 0.95, sink: 0.25, capsule: { from: 0, to: 1, shaft: 0.3, head: 1, headFrom: 0.7, headTo: 0.9 }, shadow: true },
  bead: { variants: [1], stretch: null, stiff: 1, spacing: 0.75, fill: 1.12, sink: 0, capsule: { from: 0.32, to: 0.32, shaft: 1, head: 1, headFrom: 0, headTo: 1 }, shadow: true },
  drum: { variants: [0.6], stretch: null, stiff: 1, spacing: 1.25, fill: 1.08, sink: 0.1, capsule: { from: 0.2, to: 0.8, shaft: 0.92, head: 0.92, headFrom: 0, headTo: 1 }, shadow: true },
  paddle: { variants: [2.2], stretch: null, stiff: 0.25, spacing: 1.4, fill: 0.95, sink: 0.2, capsule: { from: 0, to: 1, shaft: 0.2, head: 1, headFrom: 0.5, headTo: 0.75 }, shadow: true },
  bristle: { variants: [10], stretch: [6, 13], stiff: 0.3, spacing: 0.55, fill: 0.55, sink: 0.4, capsule: { from: 0, to: 1, shaft: 1, head: 0.85, headFrom: 0, headTo: 1 }, shadow: true },
  rod: { variants: [3.5], stretch: [2.5, 5], stiff: 0.3, spacing: 1, fill: 0.9, sink: 0.3, capsule: { from: 0, to: 1, shaft: 0.75, head: 1, headFrom: 0.35, headTo: 0.95 }, shadow: true },
  tentacle: { variants: [8, 22], stretch: [5, 9], stiff: 0, spacing: 1.6, fill: 0.75, sink: 0.6, capsule: { from: 0, to: 1, shaft: 1, head: 0.3, headFrom: 0, headTo: 1 }, shadow: true },
  cilia: { variants: [14], stretch: [10, 18], stiff: 0.1, spacing: 0.5, fill: 0.5, sink: 0.6, capsule: { from: 0, to: 1, shaft: 1, head: 0.2, headFrom: 0, headTo: 1 }, shadow: true },
  frond: { variants: [3.5], stretch: [2.5, 4.5], stiff: 0, spacing: 1.8, fill: 0.85, sink: 0.4, capsule: { from: 0, to: 1, shaft: 0.3, head: 1, headFrom: 0, headTo: 0.5 }, shadow: true },
  lappet: { variants: [1.6, 2.6], stretch: [1.2, 3], stiff: 0.2, spacing: 1.3, fill: 1, sink: 0.25, capsule: { from: 0, to: 1, shaft: 0.5, head: 0.9, headFrom: 0, headTo: 0.8 }, shadow: true },
  flask: { variants: [5, 8], stretch: [4, 9.5], stiff: 0.05, spacing: 1.2, fill: 0.85, sink: 0.35, capsule: { from: 0, to: 1, shaft: 0.6, head: 1, headFrom: 0.65, headTo: 0.82 }, shadow: true },
  plume: { variants: [7, 14], stretch: [5, 18], stiff: 0.12, spacing: 1, fill: 0.8, sink: 0.15, capsule: { from: 0, to: 1, shaft: 0.75, head: 0.45, headFrom: 0, headTo: 1 }, shadow: true },
  grain: { variants: [1], stretch: null, stiff: 1, spacing: 1, fill: 1, sink: 0, capsule: { from: 0.32, to: 0.32, shaft: 1, head: 1, headFrom: 0, headTo: 1 }, shadow: false },
};

/** Mesh of one variant of a kind (index into `variants`) at a level of detail. */
export function elementGeometry(kind: ElementKind, variant: number, detail: Detail, eye = false): BufferGeometry {
  const aspect = ELEMENTS[kind].variants[variant];
  switch (kind) {
    case 'straw': return straw(detail);
    case 'cup': return cup(detail);
    case 'trumpet': return trumpet(detail);
    case 'finger': return finger(aspect, detail);
    case 'spine': return spine(detail);
    case 'knob': return knob(aspect, detail);
    // Wholly a round end. Grains are many and small: a little fewer.
    // An eye is the first thing one looks at, and there are two of them: its outline stays round in a macro shot.
    case 'bead': return eye ? (detail === 'full' ? bead(72, 40) : bead(48, 27)) : detail === 'full' ? bead(32, 18) : bead(18, 10);
    case 'grain': return detail === 'full' ? bead(24, 13) : bead(14, 8);
    case 'drum': return drum(detail);
    case 'paddle': return paddle(detail);
    case 'bristle': return bristle(detail);
    case 'rod': return rod(detail);
    case 'tentacle': return tentacle(aspect, detail);
    case 'lappet': return lappet(aspect, detail);
    case 'flask': return flask(aspect, detail);
    case 'plume': return plume(aspect, detail);
    // Eight sides keep the projected width within 8% as a fine hair rotates.
    case 'cilia': return fromRadius(cilia, pick(detail, 5, 3), sidesFor(detail, 8, 8));
    case 'frond': return fromRadius(frond, pick(detail, 14, 8), sidesFor(detail, 16, 8), 0.22);
  }
}

/** Collision radius at height t (0..1), in element radii. */
export function capsuleRadius(def: ElementDef, t: number): number {
  const c = def.capsule;
  const k = Math.min(Math.max((t - c.headFrom) / Math.max(c.headTo - c.headFrom, 1e-3), 0), 1);
  return c.shaft + (c.head - c.shaft) * k * k * (3 - 2 * k);
}

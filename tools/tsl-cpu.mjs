/**
 * The shader language of three.js, on plain arrays of numbers: enough of it to run the page's own vertex
 * motion (src/motion: bellPoint, armPoint, bodyPoint, veilFold) on the CPU, thousands of points at a time.
 * A node is a list of components, each one number (the same for every point) or a Float64Array. Everything is
 * worked out at once, so `If` takes only conditions that hold for all points alike (uniforms).
 *
 * Used by tools/soft-check.mjs and tools/joined.mjs, which put it in the place of 'three/tsl' for the files in src/motion.
 */
const zip = (a, b, f) => {
  const A = typeof a !== 'number', B = typeof b !== 'number';
  if (!A && !B) return f(a, b);
  const n = A ? a.length : b.length, out = new Float64Array(n);
  if (A && B) for (let i = 0; i < n; i++) out[i] = f(a[i], b[i]);
  else if (A) for (let i = 0; i < n; i++) out[i] = f(a[i], b);
  else for (let i = 0; i < n; i++) out[i] = f(a, b[i]);
  return out;
};
const map = (a, f) => {
  if (typeof a === 'number') return f(a);
  const out = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = f(a[i]);
  return out;
};
const list = (v) => (typeof v === 'number' ? [v] : typeof v === 'boolean' ? [Number(v)] : v.c);
const both = (a, b, f) => {
  const x = list(a), y = list(b), n = Math.max(x.length, y.length), out = [];
  for (let i = 0; i < n; i++) out.push(zip(x[x.length === 1 ? 0 : i], y[y.length === 1 ? 0 : i], f));
  return new Node(out);
};
const each = (a, f) => new Node(list(a).map((c) => map(c, f)));
const sum = (cs) => cs.reduce((a, b) => zip(a, b, (x, y) => x + y));

class Base {
  add(...v) { return v.reduce((a, b) => both(a, b, (x, y) => x + y), this); }
  sub(...v) { return v.reduce((a, b) => both(a, b, (x, y) => x - y), this); }
  mul(...v) { return v.reduce((a, b) => both(a, b, (x, y) => x * y), this); }
  div(v) { return both(this, v, (x, y) => x / y); }
  pow(v) { return both(this, v, (x, y) => x ** y); }
  mod(v) { return both(this, v, (x, y) => x - y * Math.floor(x / y)); }
  negate() { return each(this, (x) => -x); }
  abs() { return each(this, Math.abs); }
  sign() { return each(this, Math.sign); }
  sqrt() { return each(this, Math.sqrt); }
  fract() { return each(this, (x) => x - Math.floor(x)); }
  floor() { return each(this, Math.floor); }
  sin() { return each(this, Math.sin); }
  cos() { return each(this, Math.cos); }
  exp() { return each(this, Math.exp); }
  max(v) { return max(this, v); }
  min(v) { return min(this, v); }
  clamp(a = 0, b = 1) { return min(max(this, a), b); }
  greaterThan(v) { return both(this, v, (x, y) => +(x > y)); }
  lessThan(v) { return both(this, v, (x, y) => +(x < y)); }
  equal(v) { return both(this, v, (x, y) => +(x === y)); }
  and(v) { return both(this, v, (x, y) => +(x && y)); }
  or(v) { return both(this, v, (x, y) => +(x || y)); }
  not() { return each(this, (x) => +!x); }
  select(a, b) { return select(this, a, b); }
  length() { return new Node([map(sum(this.c.map((c) => zip(c, c, (x, y) => x * y))), Math.sqrt)]); }
  dot(v) { return dot(this, v); }
  cross(v) { return cross(this, v); }
  normalize() { return normalize(this); }
  toVar() { return new Node([...this.c]); }
  toInt() { return this; }
  toFloat() { return this; }
}
for (const word of ['x', 'y', 'z', 'w', 'xy', 'xz', 'yz', 'zw', 'zx', 'zy', 'yx', 'xyz', 'yzw', 'zyx', 'yzx', 'zxy']) {
  Object.defineProperty(Base.prototype, word, { get() { const c = this.c; return new Node([...word].map((l) => c['xyzw'.indexOf(l)])); } });
}
class Node extends Base {
  constructor(c) { super(); this.c = c; }
  assign(v) { const c = list(v); this.c = this.c.map((_x, i) => c[c.length === 1 ? 0 : i]); return this; }
  addAssign(v) { return this.assign(this.add(v)); }
  subAssign(v) { return this.assign(this.sub(v)); }
  mulAssign(v) { return this.assign(this.mul(v)); }
}
const parts = (v) => (typeof v === 'number' ? [v] : 'w' in v ? [v.x, v.y, v.z, v.w] : 'z' in v ? [v.x, v.y, v.z] : [v.x, v.y]);
/** Its value may be changed at any time, as on the page: it is read when it is used. */
class Uniform extends Base {
  constructor(value) { super(); this.value = value; }
  get c() { return parts(this.value); }
}

/** Points for the shader: one array for each component. */
export const points = (...c) => new Node(c);
export const uniform = (value) => new Uniform(value);
/** An index of its own for every point reads as many rows; one past the end reads the last, as on the GPU. */
export const uniformArray = (array) => ({ array, element: (i) => {
  const at = typeof i === 'number' ? i : i.c[0];
  return new Node(typeof at === 'number' ? parts(array[at]) : ['x', 'y', 'z', 'w'].map((k) => Float64Array.from(at, (row) => array[Math.min(Math.max(Math.trunc(row), 0), array.length - 1)][k])));
} });
const make = (n) => (...v) => { const c = v.flatMap(list); return new Node(c.length === 1 ? Array(n).fill(c[0]) : c.length ? c.slice(0, n) : Array(n).fill(0)); };
export const float = make(1), int = (v) => each(float(v), Math.trunc), vec2 = make(2), vec3 = make(3), vec4 = make(4);
export const add = (a, ...b) => float(0).add(a).add(...b), sub = (a, b) => both(a, b, (x, y) => x - y), mul = (a, ...b) => b.reduce((p, q) => both(p, q, (x, y) => x * y), a);
export const max = (a, ...b) => b.reduce((p, q) => both(p, q, (x, y) => (x > y ? x : y)), a);
export const min = (a, ...b) => b.reduce((p, q) => both(p, q, (x, y) => (x < y ? x : y)), a);
export const abs = (v) => each(v, Math.abs), sign = (v) => each(v, Math.sign), floor = (v) => each(v, Math.floor), fract = (v) => each(v, (x) => x - Math.floor(x));
export const sin = (v) => each(v, Math.sin), cos = (v) => each(v, Math.cos), asin = (v) => each(v, Math.asin), acos = (v) => each(v, Math.acos), tan = (v) => each(v, Math.tan);
export const exp = (v) => each(v, Math.exp), log = (v) => each(v, Math.log), sqrt = (v) => each(v, Math.sqrt), tanh = (v) => each(v, Math.tanh);
export const atan = (y, x) => (x === undefined ? each(y, Math.atan) : both(y, x, Math.atan2));
export const pow = (a, b) => both(a, b, (x, y) => x ** y);
export const step = (edge, v) => both(edge, v, (e, x) => +(x >= e));
export const mix = (a, b, t) => both(a, both(both(b, a, (x, y) => x - y), t, (x, y) => x * y), (x, y) => x + y);
export const clamp = (v, a = 0, b = 1) => min(max(v, a), b);
export const smoothstep = (a, b, v) => { const t = clamp(both(both(v, a, (x, y) => x - y), both(b, a, (x, y) => x - y), (x, y) => x / y)); return each(t, (x) => x * x * (3 - 2 * x)); };
export const select = (when, a, b) => {
  const w = list(when)[0], x = list(a), y = list(b), n = Math.max(x.length, y.length), out = [];
  for (let i = 0; i < n; i++) {
    const p = x[x.length === 1 ? 0 : i], q = y[y.length === 1 ? 0 : i];
    if (typeof w === 'number') { out.push(w ? p : q); continue; }
    const r = new Float64Array(w.length);
    for (let k = 0; k < r.length; k++) { const v = w[k] ? p : q; r[k] = typeof v === 'number' ? v : v[k]; }
    out.push(r);
  }
  return new Node(out);
};
export const dot = (a, b) => new Node([sum(both(a, b, (x, y) => x * y).c)]);
export const cross = (a, b) => {
  const [ax, ay, az] = list(a), [bx, by, bz] = list(b), t = (p, q, r, s) => zip(zip(p, q, (x, y) => x * y), zip(r, s, (x, y) => x * y), (x, y) => x - y);
  return new Node([t(ay, bz, az, by), t(az, bx, ax, bz), t(ax, by, ay, bx)]);
};
export const length = (v) => v.length();
export const normalize = (v) => v.div(max(v.length(), 1e-30));
export const Fn = (body) => (...args) => body(args);
export const If = (when, then) => {
  const w = list(when)[0], next = (done) => ({ ElseIf: (c, f) => (done ? next(true) : If(c, f)), Else: (f) => { if (!done) f(); } });
  if (typeof w !== 'number') throw new Error('tsl-cpu: If needs a condition that is the same for every point');
  if (w) then();
  return next(!!w);
};
export const Loop = (n, body) => { for (let i = 0; i < n; i++) body({ i }); };
const absent = (name) => () => { throw new Error(`tsl-cpu: ${name} has no meaning here`); };
export const attribute = absent('attribute'), instanceIndex = float(0), positionLocal = vec3(0), normalLocal = vec3(0), textureLoad = absent('textureLoad'), texture = absent('texture'), ivec2 = make(2);

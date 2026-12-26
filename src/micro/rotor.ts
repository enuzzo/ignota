import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { pondKind, rotorArms, rotorFolds, rotorSpines } from '../genome/microKinds';
import { Axis } from './axis';
import { relief } from './lancea';
import { CLEAR, Swimmer, TABLE, TAU, absorb, atan2, cos, ease, exp, floor, grit, hypot, keyOf, lerp, max, min, PI, sin, sqrt, wave, type Bench, type Life, type Point } from './life';
import { dim } from './lobata';
import type { Ink } from './optics';

const o: Point & { a: number } = { x: 0, y: 0, a: 0 }, e0 = { x: 0, y: 0, a: 0 };
interface Dyes { skin: Ink; gut: Ink[]; bile: Ink; meal: Ink; egg: Ink; jaw: Ink; eye: Ink }
/** What each tissue takes out of the light. The skin is almost clear: the colour of a wheel animal is that of its meals. */
function dyes(g: Genome): Dyes {
  const h = g.palette.hue, food = 62 + 66 * g.plan.lean;
  return { skin: absorb(.85, .05, h, .1), gut: [absorb(.66, .1, food, .36), absorb(.6, .095, food - 16, .42), absorb(.7, .085, food + 24, .32), absorb(.5, .07, 52, .5)], bile: absorb(.7, .12, food, .3), meal: absorb(.6, .16, 135, .75), egg: absorb(.72, .07, h + 200, .3), jaw: absorb(.7, .06, 70, .35), eye: absorb(.48, .16, 27, 1.5) };
}
/** The cuticle: never a clean outline. It swells and sinks along each side in its own way. */
const cuticle = (axis: Axis, key: number, rough: number) => (u: number, v: number, out: Point) => {
  const end = sqrt(max(.0009, 1 - u * u)), q = v / end, side = q < 0 ? 40 : 0, k = 1 + rough * Math.abs(q) * (grit(key % 97 + side + u * 6.5) - .5 + .6 * (grit(key % 71 + side + u * 17) - .5));
  return axis.at(u, q * k, out) / end * .9;
};
/** The inner face of the body wall and the muscles that run along it. */
function wall(b: Bench, axis: Axis, key: number, from: number, to: number) {
  for (const [q, w, p] of [[-.87, .004, .05], [.87, .004, .05], [-.62, .007, .03], [-.28, .005, .022], [.2, .006, .025], [.55, .008, .03]]) {
    b.threads.start(p, CLEAR); for (let j = 0; j <= 30; j++) { const f = j / 30; axis.at(lerp(from, to, f), q + .1 * (grit(key % 61 + q * 30 + f * 5) - .5), o); b.threads.to(o.x, o.y, q * .1, w * (.6 + grit(q * 70 + f * 9)), .2 + 1.5 * grit(key % 53 + q * 50 + f * 8)); } b.threads.stop();
  }
}
interface Layout { t: number; w: number; jaws: number; gut: number; long: number; key: number; z?: number; eggs?: number }
/** Jaws, glands, stomach, yolk, bladder: what every wheel animal shows through its skin. */
function organs(b: Bench, axis: Axis, d: Dyes, { t, w, jaws, gut, long, key, z = 0, eggs = 0 }: Layout) {
  const at = (i: number, k: number) => unitAt(key, i, 1300 + k), spot = (u: number, q: number) => axis.at(u, q, o);
  // Cells of the wall: fine grain everywhere, trembling.
  for (let i = 0; i < 120; i++) { const u = lerp(gut - long * 1.5, jaws + .22, at(i, 1)), q = 1.76 * at(i, 2) - .88; spot(u, q); const s = at(i, 3); b.grains.put(o.x + .003 * wave(t * 1.3, i), o.y + .003 * wave(t * 1.3, i + 9), z + .12 * (at(i, 4) - .5), .004 + .011 * s * s, s > .75 ? .12 : i % 4 ? .045 : -.05, i % 9 ? CLEAR : d.bile); }
  // Glands and brain are packed round the throat, each cell with its nucleus.
  for (let i = 0; i < 20; i++) { const u = jaws + .3 * at(i, 5) - .1, q = (i % 2 ? 1 : -1) * (.36 + .42 * at(i, 6)), r = w * (.1 + .1 * at(i, 7)); spot(u, q); b.nuclei.put(o.x, o.y, z + .1 * (at(i, 8) - .5), r, .07, d.skin, 0, .8, i * 2, .9); b.grains.put(o.x, o.y, z, r * .32, .07, CLEAR); }
  // The stomach: a thick wall of cells full of what it has eaten, folded, slowly kneaded.
  const n = 58; for (let i = 0; i < n; i++) {
    const e = i * 2.4 + .5 * at(i, 9), f = sqrt((i + .5) / n), knead = 1 + .07 * sin(t * .55 - f * cos(e) * 3) + .05 * wave(t * .3, i), u = gut + long * f * cos(e) * knead, q = .66 * f * sin(e) * (1 - .25 * max(0, -cos(e)) * f) * knead, r = w * (.085 + .13 * at(i, 10) ** 1.5); spot(u, q);
    b.nuclei.put(o.x, o.y, z + .08 * (at(i, 11) - .5), r, .1, d.gut[floor(at(i, 12) * 3.6)], 0, .68 + .3 * at(i, 13), o.a + i, 1.25, .55 + .75 * at(i, 14));
  }
  // Its lumen, where cilia keep the food turning; drops of oil in the wall.
  b.threads.start(-.09, CLEAR); for (let j = 0; j <= 14; j++) { const f = j / 7 - 1; spot(gut + long * .72 * f, .12 * sin(f * 3 + t * .4)); b.threads.to(o.x, o.y, z, w * .09 * (1 - f * f * .7) * (.7 + .6 * grit(f * 4 + t * .2))); } b.threads.stop();
  for (let i = 0; i < 14; i++) { const e = i * 2.4 + t * (1.1 + .5 * at(i, 15)), f = .3 * sqrt(at(i, 16)); spot(gut + long * f * 1.5 * cos(e), f * sin(e)); b.grains.put(o.x, o.y, z, w * (.02 + .035 * at(i, 17)), .1, i % 3 ? d.gut[1] : d.meal); }
  for (let i = 0; i < 9; i++) { const e = i * 2.4 + 1; spot(gut + long * .85 * cos(e), .52 * sin(e)); const r = w * (.025 + .045 * at(i, 18)); b.grains.put(o.x, o.y, z, r, .16, i % 3 ? CLEAR : d.bile); }
  // The yolk gland lies along one side: clear nuclei in two rows, each with a dense heart.
  const side = at(1, 19) > .5 ? 1 : -1; for (let i = 0; i < 8; i++) { spot(gut + long * (.5 - .32 * floor(i / 2)), side * (.58 + .2 * (i % 2))); b.nuclei.put(o.x, o.y, z + .06, w * .13, .06, d.skin, 0, .9, i, .7); b.grains.put(o.x, o.y, z + .06, w * .075, -.07, CLEAR); b.grains.put(o.x, o.y, z + .06, w * .034, .11, CLEAR); }
  // The bladder fills and empties at once.
  const full = (t * .085 + at(2, 19)) % 1, r = w * .24 * (full < .94 ? ease(full * 1.1) : (1 - full) / .06); spot(gut - long * 1.28, -.1 * side); b.grains.put(o.x, o.y, z, r, -.16, CLEAR); b.grains.put(o.x, o.y, z, r, .03, CLEAR, 1);
  // Flame cells flicker along both sides.
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { spot(gut + .35 - .32 * i, .74 * k); const { x, y, a } = o; b.threads.start(.045 + .03 * sin(t * 31 + i * 2 + k), CLEAR); for (let j = 0; j <= 5; j++) b.threads.to(x + cos(a) * j * .008 * w * 4, y + sin(a) * j * .008 * w * 4 + .004 * sin(t * 28 - j * 1.4 + i), z, .004); b.threads.stop(); }
  for (let i = 0; i < eggs; i++) { spot(gut - long * (.55 + .5 * i), -side * .42); egg(b, d, o.x, o.y, z + .05, w * (.34 + .05 * at(i, 20)), o.a, key + i, t); }
  // The mill: a ball of muscle, and in it two ridged plates that grind by fits, with rests.
  spot(jaws, 0); const { x, y, a } = o, c = cos(a), s = sin(a), R = w * .33, work = ease(grit(t * .4 + key % 83) * 3 - .5), turn = sin(t * 6.4 + 5 * grit(t * .7)), bite = work * (.5 + .5 * turn) ** 1.6, P = (u: number, v: number, W: number, k = 1) => b.threads.to(x + c * u - s * v, y + s * u + c * v, z, W, k);
  b.nuclei.put(x, y, z, R * (1.03 + .04 * bite), .2, d.skin, 0, .92, a, .8); for (const k of [-1, 1]) { b.nuclei.put(x - s * R * .55 * k - c * R * .2, y + c * R * .55 * k - s * R * .2, z, R * (.42 - .05 * bite), .1, d.skin, 0, .75, a, 1); }
  for (const k of [-1, 1]) {
    const gap = R * (.05 + .2 * bite), swing = .22 * bite * k;
    b.threads.start(.3, d.jaw); for (let j = 0; j <= 10; j++) { const f = j / 5 - 1; P(R * .62 * f, k * (gap + R * .44 * sqrt(max(0, 1 - f * f))) + swing * R * f, R * .06, .7 + .5 * grit(j + k * 9)); } b.threads.stop();
    b.threads.start(.3, d.jaw); P(-R * .64, k * gap - swing * R, R * .045); P(R * .64, k * gap + swing * R, R * .045); b.threads.stop();
    for (let i = -3; i <= 3; i++) { const f = i / 4.2; b.threads.start(.16 + (Math.abs(i) < 2 ? .16 : 0), d.jaw); P(R * .6 * f, k * gap + swing * R * f, R * (Math.abs(i) < 2 ? .05 : .025)); P(R * .54 * f, k * (gap + R * .4 * sqrt(1 - f * f)) + swing * R * f, R * .02); b.threads.stop(); }
  }
  // The gullet leads from the mill to the stomach.
  for (const k of [-1, 1]) { b.threads.start(.06, CLEAR); for (let j = 0; j <= 8; j++) { const f = j / 8; spot(lerp(jaws - .05, gut + long * .8, f), k * (.07 + .03 * sin(f * 9 - t * 2.2))); b.threads.to(o.x, o.y, z, .004); } b.threads.stop(); }
}
/** An egg: a shell with two faces, and in it cells that have begun to divide. */
function egg(b: Bench, d: Dyes, x: number, y: number, z: number, r: number, a: number, key: number, t: number) {
  const n = 9 + key % 12, ca = cos(a), sa = sin(a);
  b.nuclei.put(x, y, z, r, .22, d.egg, 0, .7, a, .6); b.grains.put(x, y, z, r * 1.06, .07, CLEAR, 1, .7, a); b.grains.put(x, y, z, r * .95, .035, CLEAR, 1, .7, a);
  for (let i = 0; i < n; i++) { const e = i * 2.4 + key, f = .68 * sqrt((i + .5) / n), u = r * f * cos(e), v = r * .7 * f * sin(e), s = r * (.62 / sqrt(n)) * (1.1 + .4 * TABLE[(i + key) & 2047]); b.nuclei.put(x + ca * u - sa * v + .002 * wave(t * .5, i), y + sa * u + ca * v, z + .03 * sin(i * 3), s, .1, d.egg, 0, .85, i, 1.1, .7); b.grains.put(x + ca * u - sa * v, y + sa * u + ca * v, z, s * .36, -.05, CLEAR); }
}
/** A ring of cilia whose beat travels, so that it seems to turn like a cogged wheel. It stands on a pad of clear cells. */
function wheel(b: Bench, x: number, y: number, a: number, r: number, open: number, spin: number, d: Dyes, z: number, n = 26) {
  if (open < .05) return;
  const c = cos(a), s = sin(a), slant = .42; r *= open;
  b.nuclei.put(x - c * r * .12, y - s * r * .12, z, r * 1.02, .16, d.skin, 0, slant + .16, a + PI / 2, .7);
  for (let i = 0; i < 12; i++) { const e = i * 2.4, f = .8 * sqrt((i + .5) / 12), u = sin(e) * r * slant * f, v = cos(e) * r * f; b.nuclei.put(x + c * u - s * v, y + s * u + c * v, z - .03, r * .15, .055, CLEAR, 0, .8, i, .9); }
  b.threads.start(.12, CLEAR); for (let i = 0; i <= 36; i++) { const e = TAU * i / 36, u = sin(e) * r * slant, v = cos(e) * r; b.threads.to(x + c * u - s * v, y + s * u + c * v, z - sin(e) * r * .3, .006, .5 + .9 * grit(i % 36 * .6 + r * 90)); } b.threads.stop();
  for (let i = 0; i < n * 4; i++) {
    // Cilia crowd together on the working stroke and spread on the return: those crowds are the cogs.
    const e = TAU * (i + .5 * TABLE[i]) / (n * 4), cog = .5 + .5 * sin(e * 9 - spin), u = sin(e) * r * slant, v = cos(e) * r, dir = a + atan2(v * 1.15, r * (.55 + .4 * sin(e))), X = x + c * u - s * v, Y = y + s * u + c * v, Z = z - sin(e) * r * .3, l = r * (.44 + .2 * cog + .14 * TABLE[i + 90]), k = dir + .5 * (cog - .5);
    b.threads.start(.012 + .05 * cog ** 3, CLEAR); b.threads.to(X, Y, Z, .0042); b.threads.to(X + cos(k + .2) * l * .55, Y + sin(k + .2) * l * .55, Z, .0034); b.threads.to(X + cos(k) * l, Y + sin(k) * l, Z, .0018); b.threads.stop();
  }
}

/** Near extinction the picture is grey and every slope stands out, as in most plates of these animals. The lamp warms or cools it; one slide in seven is sea green. */
const field = (unit: number) => {
  const i = floor(unit * 6.999), light = relief([.03, .08, .1, .05, .02, .065, .8][i], .32, i < 6 ? .052 : .07);
  return { ...light, tint: ([[1.07, 1, .88], [.97, 1, 1.04], [1.03, 1, .95], [.9, 1, 1.1], [1, 1, 1], [.94, 1, .97], [1, .98, .95]] as Ink[])[i] };
};

export function rotatoria(g: Genome): Life { const k = pondKind(g, 'rotor'); return k === 'wheels' ? creeper(g) : k === 'urn' ? urn(g) : crown(g); }

/** After the bdelloids: it holds by the toes, feeds with two wheels, folds up like a telescope and walks like a leech. */
function creeper(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1310 + k), d = dyes(g), L = 1.5 + .7 * p.tall, W = .21 + .2 * p.flare, thorns = p.gap > .55 ? 3 + floor(4 * p.oddity) : 0, axis = new Axis(44);
  let t = 0, open = 1, tall = 1, toe = { x: -.55, y: -.35 }, head = .55 + 1.2 * (at(1) - .5), mode: 'feed' | 'walk' = 'feed', until = 9 + 5 * at(2), step = 0; const mouth = { x: 0, y: 0, a: 0 }, folds = rotorFolds(g);
  const girth = (u: number) => {
    const f = (u + 1) / 2, foot = .16 + .1 * ease(f / .2), trunk = lerp(foot, 1, ease((f - .16) / .2)) * (1 - .1 * ease((f - .55) / .2)), neck = lerp(trunk, .56, ease((f - .68) / .14)), collar = lerp(neck, lerp(.3, .82, open), ease((f - .88) / .1));
    return W * collar * (1 + .3 * (1 - tall)) * min(1, (1 - f) * 26 + .3);
  };
  const shape = () => axis.set(toe.x, toe.y, L, u => head + .3 * sin(u * 1.7 + t * .24) * (.4 + .6 * open) + .12 * wave(t * .5, 3) * (u + 1), girth, u => (u < -.45 ? lerp(.25, 1, tall) : lerp(.62, 1, tall)) * (u > .6 ? lerp(.75, 1.05, open) : 1));
  shape();
  return {
    light: field(at(3)), span: 265 + 110 * p.size, motus: ['Feeds with two wheels, walks like a leech', 'Si nutre con due ruote, cammina come una sanguisuga'], spread: .13,
    company: { specks: 170, bacteria: 14, neighbours: 1, strength: .5 }, centre(out) { axis.at(.1, 0, out); },
    current(x, y, out) { if (open < .4) return; for (const s of [-1, 1]) { const cx = mouth.x + cos(mouth.a) * .16 - s * sin(mouth.a) * .3, cy = mouth.y + sin(mouth.a) * .16 + s * cos(mouth.a) * .3, dx = x - cx, dy = y - cy, k = 2.1 * s * open * exp(-(dx * dx + dy * dy) / .1); out.x -= dy * k; out.y += dx * k; } },
    step(dt, _b, drop) {
      t += dt; if (t > until) { mode = mode === 'feed' ? 'walk' : 'feed'; until = t + (mode === 'walk' ? 7.5 : 12 + 9 * at(floor(t), 4)); step = 0; }
      open += ((mode === 'feed' && t + 1 < until ? 1 : 0) - open) * (1 - exp(-dt * (mode === 'feed' ? 1.6 : 5)));
      if (mode === 'walk') {
        // Reach, plant the snout, pull the toes up behind it.
        step += dt / 2.4; const f = step % 1; tall = f < .5 ? lerp(.55, 1.12, ease(f / .5)) : lerp(1.12, .55, ease((f - .5) / .5));
        if (f < .5) head += .22 * sin(t * .8 + key % 9) * dt; else { axis.at(1, 0, o); const hx = o.x, hy = o.y; shape(); axis.at(1, 0, o); toe.x += hx - o.x; toe.y += hy - o.y; }
      } else { const twitch = sin(t * .7 + 2 * at(5)) > .985 ? .6 : 1.02; tall += (twitch - tall) * (1 - exp(-dt * (twitch < 1 ? 14 : 1.6))); }
      shape(); axis.at(.08, 0, o); const k = 1 - exp(-dt * .8), dx = o.x * k, dy = o.y * k; toe.x -= dx; toe.y -= dy; drop.shift(-dx, -dy); shape(); axis.at(.96, 0, mouth);
    },
    draw(b) {
      b.skins.add(cuticle(axis, key, .11), { path: .95, rim: .15, edge: .055, ink: d.skin, rough: .16, grain: 13, sx: L / 2, sy: W, seed: key % 60 }, 11, 108);
      // Some wear thorns along the trunk, which stand up when the tube shortens.
      for (let i = 0; i < thorns; i++) for (const s of [-1, 1]) { axis.at(-.3 + .85 * i / (thorns - 1), s * .97, o); const a = o.a + PI - s * (1 + .5 * (1 - tall)), l = W * (.55 + .5 * p.reach); b.threads.start(.16, CLEAR); for (let j = 0; j <= 5; j++) b.threads.to(o.x + cos(a + s * .09 * j) * l * j / 5, o.y + sin(a + s * .09 * j) * l * j / 5, 0, .014 * (1 - j / 5) + .0015); b.threads.stop(); }
      // Folds where the tube slides into itself: broken lines, deeper when it is short.
      for (let i = 0; i < folds; i++) { const u = -.92 + 1.72 * (i + .3 * at(i, 40)) / folds, k = .05 + .13 * (1 - ease(tall)); b.threads.start(k, CLEAR); for (let j = 0; j <= 12; j++) { const q = j / 6 - 1; axis.at(u - .03 * (1 - q * q) + .02 * (grit(i * 9 + q * 3) - .5), q * .98, o); b.threads.to(o.x, o.y, .08, .0045 * (.6 + grit(i * 5 + q * 4)), max(0, 1.7 * grit(i * 13 + q * 2.6 + key % 40) - .25)); } b.threads.stop(); }
      wall(b, axis, key, -.72, .82);
      organs(b, axis, d, { t, w: W, jaws: .43, gut: -.04, long: .3, key, eggs: p.skirt > .4 ? 1 : 0 });
      axis.at(.93, 0, o); const { x, y, a } = o, w = W * (.62 + .25 * p.gap);
      for (const s of [-1, 1]) { const side = w * .86 * s * open, X = x - sin(a) * side + cos(a) * w * .22 * open, Y = y + cos(a) * side + sin(a) * w * .22 * open; if (open > .1) { for (let i = 0; i < 4; i++) { const f = i / 4; b.nuclei.put(lerp(x - cos(a) * w * .35, X, f), lerp(y - sin(a) * w * .35, Y, f), .02 * i, W * (.34 - .04 * i), .1, d.skin, 0, .85, a + i, .8); } } wheel(b, X, Y, a + s * .2, w * .78, open, t * 9 * s, d, 0); }
      for (const s of [-1, 1]) { axis.at(p.rise > .5 ? .93 : .7, .32 * s, o); b.nuclei.put(o.x, o.y, 0, W * .055, .05, d.eye, 0, .8, s, 1); }
      axis.at(.76, 1, o); b.threads.start(.12, CLEAR); b.threads.to(o.x, o.y, 0, .014); b.threads.to(o.x + cos(o.a + 1.3) * W * .5, o.y + sin(o.a + 1.3) * W * .5, 0, .006); b.threads.stop();
      axis.at(-.98, 0, o); for (const s of [-1, 0, 1]) { b.threads.start(.16, CLEAR); b.threads.to(o.x, o.y, 0, .016); b.threads.to(o.x + cos(o.a + PI + s * .6) * W * .4, o.y + sin(o.a + PI + s * .6) * W * .4, 0, .004); b.threads.stop(); }
      axis.at(-.66, 0, o); for (const s of [-1, 1]) { axis.at(-.66, s, o); b.threads.start(.14, CLEAR); b.threads.to(o.x, o.y, 0, .011); b.threads.to(o.x + cos(o.a + PI - s * .8) * W * .42, o.y + sin(o.a + PI - s * .8) * W * .42, 0, .003); b.threads.stop(); }
    },
  };
}

/** After Brachionus: a hard glassy case with spines, a wheel organ, a ringed foot, and the eggs carried outside. */
function urn(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1330 + k), d = dyes(g), L = 1.12 + .25 * p.tall, W = .45 + .15 * p.flare, axis = new Axis(32), foot = new Axis(20), spines = rotorSpines(g), back = p.gap > .4, eggs = 1 + floor(3 * p.skirt);
  const swimmer = new Swimmer(key, { speed: .2, roll: .3, wander: .9, graze: .35, startle: .2 }); let t = 0, hide = 0;
  const shape = (u: number) => W * (u < 0 ? sqrt(max(.02, 1 - (u * (.92 + .07 * p.curve)) ** 2)) : lerp(1, .8 - .14 * p.curve, u * u));
  const set = () => { swimmer.place(-L / 2, 0, o); axis.set(o.x, o.y, L, () => swimmer.heading, shape); };
  set();
  return {
    light: field(at(1)), span: 188 + 98 * p.size, motus: ['Swims behind its wheel', 'Nuota dietro la sua ruota'], spread: .13, company: { specks: 130, bacteria: 14, neighbours: 1, strength: .5 },
    centre(out) { axis.at(0, 0, out); }, current(x, y, out) { axis.at(1, 0, e0); for (const s of [-1, 1]) { const cx = e0.x + cos(e0.a) * .2 - s * sin(e0.a) * .4, cy = e0.y + sin(e0.a) * .2 + s * cos(e0.a) * .4, dx = x - cx, dy = y - cy, k = 1.8 * s * (1 - hide) * exp(-(dx * dx + dy * dy) / .14); out.x -= dy * k; out.y += dx * k; } },
    step(dt, _b, drop) { t += dt; swimmer.step(dt * (1 - .8 * hide), drop); const want = (t + 9 * at(2)) % 19 < 1.3 ? 1 : 0; hide += (want - hide) * (1 - exp(-dt * (want ? 20 : 1.7))); set(); },
    draw(b) {
      b.skins.add(cuticle(axis, key, .035), { path: .5, rim: .26, edge: .035, ink: d.skin, rough: .14, grain: 12, sx: L / 2, sy: W, seed: key % 60 }, 12, 112);
      // Facets of the case.
      const facets = 3 + floor(3 * p.ribs); for (let i = 1; i <= facets; i++) for (const s of [-1, 1]) { b.threads.start(.05, CLEAR); for (let j = 0; j <= 14; j++) { const f = j / 14; axis.at(-.85 + 1.8 * f, s * (i / (facets + 1)) * (.55 + .45 * sin(f * PI)), o); b.threads.to(o.x, o.y, .15, .005, 1.8 * grit(i * 20 + s * 7 + f * 5)); } b.threads.stop(); }
      for (let i = 0; i < 70; i++) { axis.at(1.8 * at(i, 20) - .9, 1.8 * at(i, 21) - .9, o); b.grains.put(o.x, o.y, .15, .006 + .005 * at(i, 22), .035, CLEAR, .6); }
      const spine = (u: number, q: number, dir: number, l: number, w: number) => { axis.at(u, q, o); b.threads.start(.22, CLEAR); for (let j = 0; j <= 8; j++) { const f = j / 8; b.threads.to(o.x + cos(o.a + dir * (1 - .4 * f)) * l * f, o.y + sin(o.a + dir * (1 - .4 * f)) * l * f, .08, w * (1 - f) + .0015); } b.threads.stop(); };
      for (let i = 0; i < spines; i++) { const q = spines > 1 ? i / (spines - 1) * 2 - 1 : 0, tallest = p.rise > .5 ? 1 - Math.abs(q) : Math.abs(q); spine(.97, q * .95, q * .35, W * (.32 + .75 * tallest * (.5 + p.reach)), W * .1); }
      if (back) for (const s of [-1, 1]) spine(-.72, s * .98, PI - s * .5, W * (.5 + 1.1 * p.reach), W * .1);
      // The head comes out between the spines and is pulled in when alarmed.
      axis.at(.98 - .3 * hide, 0, o); const { x, y, a } = o, head = W * .66 * (1 - .55 * hide);
      b.nuclei.put(x + cos(a) * W * .12, y + sin(a) * W * .12, 0, head, .3, d.skin, 0, .62, a + PI / 2, .6); for (let i = 0; i < 16; i++) { const e = i * 2.4, f = .8 * sqrt((i + .5) / 16), u = W * .12 + head * .6 * f * sin(e), v = head * f * cos(e); b.nuclei.put(x + cos(a) * u - sin(a) * v, y + sin(a) * u + cos(a) * v, .02, head * .17, .07, CLEAR, 0, .85, i, .9); }
      for (const s of [-1, 1]) wheel(b, x + cos(a) * W * .34 * (1 - hide) - sin(a) * head * .62 * s, y + sin(a) * W * .34 * (1 - hide) + cos(a) * head * .62 * s, a + s * .25, head * .58, 1 - hide, t * 10 * s, d, 0, 22);
      for (let i = -1; i <= 1; i++) { b.threads.start(.09 * (1 - hide), CLEAR); b.threads.to(x + cos(a) * W * .3, y + sin(a) * W * .3 + 0 * i, 0, .012); b.threads.to(x + cos(a + i * .3) * W * .85, y + sin(a + i * .3) * W * .85, 0, .002); b.threads.stop(); }
      wall(b, axis, key, -.8, .8); organs(b, axis, d, { t, w: W * .8, jaws: .42, gut: -.14, long: .42, key });
      axis.at(.68, 0, o); b.nuclei.put(o.x, o.y, .1, W * .055, .05, d.eye, 0, .85, 1, 1);
      // A wrinkled foot that steers, with two toes.
      axis.at(-.93, 0, o); const l = W * (1.15 + .5 * p.fringe) * (1 - .6 * hide), dir = swimmer.heading + PI; foot.set(o.x, o.y, l, u => dir + (u + 1) * (.45 * sin(t * 1.1) - swimmer.turning * .7), u => W * .125 * (1 - .22 * u));
      b.skins.add(cuticle(foot, key + 5, .2), { path: 1.6, rim: .1, edge: .14, ink: d.skin, rough: .3, grain: 14, sx: l / 2, sy: W * .12 }, 7, 60);
      for (let i = 1; i < 12; i++) { b.threads.start(.07, CLEAR); for (const q of [-1, -.4, .3, 1]) { foot.at(i / 6 - 1 + .05 * (1 - q * q), q, o); b.threads.to(o.x, o.y, 0, .004, .3 + 1.2 * grit(i * 7 + q * 2)); } b.threads.stop(); }
      foot.at(1, 0, o); for (const s of [-1, 1]) { b.threads.start(.16, CLEAR); b.threads.to(o.x, o.y, 0, .012); b.threads.to(o.x + cos(o.a + s * .4) * W * .26, o.y + sin(o.a + s * .4) * W * .26, 0, .002); b.threads.stop(); }
      for (let i = 0; i < eggs; i++) { const s = i % 2 ? 1 : -1; axis.at(-.9 - .02 * i, s * (.6 + .25 * floor(i / 2)), o); const r = W * .34, X = o.x - cos(o.a) * r * (.75 + .35 * floor(i / 2)), Y = o.y - sin(o.a) * r * (.75 + .35 * floor(i / 2)); egg(b, d, X, Y, .02 * i, r, o.a + s * .5, key + i, t); if (i === 0) b.nuclei.put(X + r * .3, Y, 0, r * .09, .04, d.eye, 0, 1, 0, .8); }
    },
  };
}

/** After Stephanoceros and Floscularia: a living trap. Arms with whorls of still bristles close over what wanders in. */
function crown(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1350 + k), d = dyes(g), n = rotorArms(g), L = 1.2 + .25 * p.tall, W = .2 + .07 * p.flare, reach = .72 + .3 * p.reach, axis = new Axis(40), base = { x: .25 * (p.lean - .5), y: -1.3 }, lobed = p.curve > .55, whorls = lobed ? 3 : 9 + floor(6 * p.fringe);
  let t = 0, shut = 0, hide = 0, caught = 0; const prey = { x: at(6) > .5 ? 1.7 : -1.7, y: .2 + 1.3 * at(7), a: 0, in: false, deep: 0 }, mouth = { x: 0, y: 0, a: 0 };
  const set = () => { axis.set(base.x, base.y, L, u => PI / 2 + (.13 * wave(t * .4, 1) + .5 * (p.gap - .5) * .5) * (u + 1) * .6, u => { const f = (u + 1) / 2, body = f < .36 ? .2 + .1 * f : lerp(.24, 1, ease((f - .36) / .2)) * (1 - .3 * ease((f - .74) / .18)); return W * lerp(body, body * 1.25 + .12, hide) * min(1, sqrt((1 - f) * 22 + .12)) * min(1, sqrt(f * 26 + .2)); }, u => (u < -.2 ? lerp(1, .3, hide) : lerp(1, .8, hide))); axis.at(1, 0, mouth); };
  set();
  return {
    light: field(at(1)), span: 440 + 200 * p.size, motus: ['Waits with open arms', 'Attende a braccia aperte'], spread: .12, company: { specks: 170, bacteria: 12, neighbours: 1, strength: .5 }, centre(out) { axis.at(.7, 0, out); },
    current(x, y, out) { const dx = mouth.x - x, dy = mouth.y + .35 - y, r = hypot(dx, dy) + .1, k = .06 * (1 - shut) * exp(-r * r) / r; out.x = dx * k; out.y = dy * k; },
    step(dt) {
      t += dt; const alarm = (t + 20 * at(2)) % 37 < 1.1 ? 1 : 0; hide += (alarm - hide) * (1 - exp(-dt * (alarm ? 26 : .55))); set();
      if (!prey.in) {
        // Something small swims about, drawn slightly to the funnel.
        prey.a += (Math.sin(t * 2.1) + Math.sin(t * 3.7 + 1)) * dt * 1.4; const tx = mouth.x + cos(mouth.a) * reach * .5, ty = mouth.y + sin(mouth.a) * reach * .5, dx = tx - prey.x, dy = ty - prey.y; prey.x += (cos(prey.a) * .16 + dx * .13) * dt; prey.y += (sin(prey.a) * .16 + dy * .13) * dt;
        if (hypot(dx, dy) < reach * .3 && hide < .1) { prey.in = true; prey.deep = 0; caught = t; }
      } else { prey.deep += dt * .16; const f = min(1, prey.deep); axis.at(lerp(1, .5, ease((f - .4) / .6)), .2 * sin(t * 7) * (1 - f), o); const q = ease(f / .5), hx = mouth.x + cos(mouth.a) * reach * .3 * (1 - q), hy = mouth.y + sin(mouth.a) * reach * .3 * (1 - q); prey.x += ((f < .45 ? hx : o.x) - prey.x) * (1 - exp(-dt * 3)); prey.y += ((f < .45 ? hy : o.y) - prey.y) * (1 - exp(-dt * 3)); prey.a += dt * 6 * (1 - f); if (prey.deep > 1.5) { prey.in = false; const a = at(floor(t), 3) * PI; prey.x = 1.9 * cos(a); prey.y = .2 + 1.4 * sin(a); prey.a = a + PI; } }
      const want = prey.in && t - caught < 4.5 ? 1 : 0; shut += (want - shut) * (1 - exp(-dt * (want ? 9 : .9)));
    },
    draw(b) {
      // The tube of jelly, with what has stuck to it.
      // A soft sack: a round foot, a slack belly, lumps where it was laid down in turns, and its two sides unlike.
      const H = L * .82, lump = key % 63 / 10, slack = (f: number, s: number) => W * (1.45 + .6 * p.skirt) * (.7 + .2 * sin(.5 + 2 * f) + .045 * sin(9 * f + lump + s * .9) + .03 * sin(17 * f + 2 * lump - s * 1.7)), lean = (f: number) => .05 * sin(f * 3) + .035 * sin(f * 5 + lump);
      b.skins.add((u, v, out) => { const f = (u + 1) / 2, y = v / sqrt(max(.001, 1 - u * u)), w = slack(f, y) * sqrt(max(0, 1 - Math.abs(u) ** (u < 0 ? 3 : 8))); out.x = base.x + y * w + lean(f); out.y = base.y - .08 + f * H; return w * .6; }, { path: .22, rim: .045, edge: .09, ink: dim(d.skin, .5), rough: .55, grain: 9, sx: H / 2, sy: W * 2 }, 8, 72);
      for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, f = at(i, 10); b.grains.put(base.x + s * slack(f, s) * .98 * sqrt(1 - Math.abs(2 * f - 1) ** (f < .5 ? 3 : 8)) + lean(f) + .03 * (at(i, 11) - .5), base.y - .08 + f * H, .3 * (at(i, 12) - .5), .006 + .022 * at(i, 13) ** 2, .09, i % 3 ? i % 5 ? CLEAR : d.gut[3] : dim(d.meal, .6), .2, .5 + .5 * at(i, 14), i); }
      b.skins.add(cuticle(axis, key, .13), { path: 1.05, rim: .13, edge: .07, ink: d.skin, rough: .2, grain: 14, sx: L / 2, sy: W, seed: key % 60 }, 10, 100);
      wall(b, axis, key, -.95, .85); for (let i = 0; i < 9; i++) { b.threads.start(.05, CLEAR); for (let j = 0; j <= 6; j++) { const q = j / 3 - 1; axis.at(-.93 + .07 * i, q, o); b.threads.to(o.x, o.y, .03, .004, .2 + 1.3 * grit(i * 8 + q * 3)); } b.threads.stop(); }
      organs(b, axis, d, { t, w: W * 1.05, jaws: .52, gut: .16, long: .24, key });
      if (p.oddity > .4) for (let i = 0; i < 1 + floor(2 * p.size); i++) { const f = -.55 + .28 * i; axis.at(f, i % 2 ? 2.6 : -2.6, o); egg(b, d, o.x, o.y, .04, W * .5, PI / 2, key + i, t); }
      const { x, y, a } = mouth, c = cos(a), s = sin(a), close = max(shut * .85, hide);
      for (let i = 0; i < n; i++) {
        const e = TAU * (i + .5) / n + .3, side = cos(e), z = sin(e), long = reach * (1 - .45 * hide) * (.92 + .1 * sin(t * .7 + i)), px: number[] = [], py: number[] = [], pa: number[] = [], m = 18;
        for (let j = 0; j <= m; j++) { const f = j / m, bow = (lobed ? .7 : .5 + .34 * p.skirt) * sin(f * PI * (.45 + .45 * p.rise)) * (1 - .84 * close) + W * .7, u = long * f, v = side * bow + .02 * f * wave(t * .8, i); px.push(x + c * u - s * v); py.push(y + s * u + c * v); }
        for (let j = 0; j <= m; j++) pa.push(atan2(py[min(m, j + 1)] - py[max(0, j - 1)], px[min(m, j + 1)] - px[max(0, j - 1)]));
        const depth = z * .3 * (1 - close), k = z > -.2 ? 1 : .6;
        b.threads.start(.2 * k, dim(d.skin, .8)); for (let j = 0; j <= m; j++) b.threads.to(px[j], py[j], depth * j / m, (W * (.17 - .1 * j / m) * min(1, sqrt((m - j) * .55 + .03))) * (.86 + .3 * grit(i * 11 + j * .7)), .8 + .4 * grit(i * 17 + j)); b.threads.stop();
        if (lobed) { b.nuclei.put(px[m], py[m], depth, W * .2, .2, d.skin, 0, .72, pa[m] + PI / 2, .8); for (let j = 0; j < 5; j++) b.nuclei.put(px[m] + W * .1 * cos(j * 2.4), py[m] + W * .1 * sin(j * 2.4), depth, W * .055, .07, CLEAR, 0, .9, j, .6); }
        // A muscle down the middle, and grains that creep in the hollow of the arm.
        b.threads.start(.05 * k, CLEAR); for (let j = 0; j <= m; j++) b.threads.to(px[j], py[j], depth * j / m, .0045, .3 + 1.3 * grit(i * 5 + j * .8)); b.threads.stop();
        for (let j = 0; j < 12; j++) { const f = (at(i * 12 + j, 15) + .012 * t * (j % 2 ? 1 : -1) + 9) % 1 * (m - 1), q = floor(f), h = f - q, v = W * .1 * (at(j, 16) - .5) * 1.6 * (1 - .5 * f / m); b.grains.put(lerp(px[q], px[q + 1], h) - sin(pa[q]) * v, lerp(py[q], py[q + 1], h) + cos(pa[q]) * v, depth * f / m, .005 + .008 * at(j, 17), .07, j % 4 ? CLEAR : d.bile); }
        for (let j = 0; j < whorls; j++) {
          const f = lobed ? .97 : .12 + .88 * j / (whorls - 1), q = min(m, floor(f * m)), l = (lobed ? .62 : .27) * (.75 + .5 * at(i * 9 + j, 5)) * (1 - .35 * hide), bunch = lobed ? 14 : 6;
          for (let h = 0; h < bunch; h++) { const w = (h / (bunch - 1) - .5) * (lobed ? 1.7 : 2.5), dir = pa[q] + w * (1 - .75 * close) + .06 * wave(t * .6, i + j + h) + .5 * (TABLE[(i * 60 + j * 7 + h) & 2047] - .5) + (j - 1) * .05, L = l * (.65 + .6 * TABLE[(i * 31 + j * 13 + h * 3) & 2047]); b.threads.start(.05 * k, CLEAR); const X = px[q], Y = py[q]; b.threads.to(X, Y, depth, .0036); b.threads.to(X + cos(dir) * L * .5, Y + sin(dir) * L * .5, depth, .0026); b.threads.to(X + cos(dir + .1 * sin(h)) * L, Y + sin(dir + .1 * sin(h)) * L, depth, .0014, .7); b.threads.stop(); }
        }
      }
      const f = prey.in ? prey.deep : 0, r = .042 * (1 - .4 * ease((f - .7) / .5)), k = 1 - ease((f - 1.1) / .4);
      b.nuclei.put(prey.x, prey.y, 0, r, .3 * k, dim(d.meal, k), .1, .75, prey.a, .8); b.grains.put(prey.x + cos(prey.a) * r * .6, prey.y + sin(prey.a) * r * .6, 0, r * .22, .05 * k, dim(d.eye, .8 * k));
      if (f < .5) for (const q of [-1, 1]) { b.threads.start(.05, CLEAR); for (let j = 0; j <= 8; j++) b.threads.to(prey.x + cos(prey.a) * (r + j * .009) - sin(prey.a) * q * j * .006 * sin(t * 20 + j), prey.y + sin(prey.a) * (r + j * .009) + cos(prey.a) * q * j * .006 * sin(t * 20 + j), 0, .003); b.threads.stop(); }
    },
  };
}

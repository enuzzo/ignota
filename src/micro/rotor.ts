import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { pondKind, rotorArms, rotorFolds, rotorSpines } from '../genome/microKinds';
import { Axis } from './axis';
import { Swimmer, TAU, atan2, cos, ease, exp, floor, hypot, ink, keyOf, lerp, max, min, PI, sin, sqrt, wave, type Bench, type Life, type Point } from './life';
import { dark, dim } from './lobata';
import type { Ink } from './optics';

const o: Point & { a: number } = { x: 0, y: 0, a: 0 }, e0 = { x: 0, y: 0, a: 0 };
interface Dyes { skin: Ink; edge: Ink; gut: Ink; meal: Ink; egg: Ink; jaw: Ink; eye: Ink; hair: Ink }
function dyes(g: Genome): Dyes {
  const h = g.palette.hue;
  return { skin: ink(.82, .06, h + 20), edge: ink(.93, .05, h + 40), gut: ink(.7, .17, 70 + 70 * g.plan.lean), meal: ink(.68, .18, 135), egg: ink(.78, .1, h + 180), jaw: ink(.97, .03, 90), eye: ink(.62, .24, 25), hair: ink(.92, .06, h + 60) };
}
/** Jaws, stomach, glands, eyes: the organs every wheel animal shows through its glassy skin. */
function organs(b: Bench, axis: Axis, d: Dyes, t: number, w: number, jaws: number, gut: number, key: number, z = 0) {
  axis.at(jaws, 0, o); const a = o.a, c = cos(a), s = sin(a), bite = .5 + .5 * sin(t * 6.5), r = w * .27;
  b.nuclei.put(o.x, o.y, z, r * 1.25, .03, dim(d.skin, .35), 0, 1, a, .4);
  for (const k of [-1, 1]) {
    const gap = r * (.1 + .32 * bite) * k; b.grains.put(o.x - s * (gap + k * r * .3), o.y + c * (gap + k * r * .3), z, r * .62, .1, dim(d.jaw, .75), 0, .5, a + k * .25 * bite);
    for (let i = -2; i <= 2; i++) { b.threads.start(.02, dim(d.jaw, .9)); b.threads.to(o.x + c * i * r * .2 - s * gap, o.y + s * i * r * .2 + c * gap, z, .003); b.threads.to(o.x + c * i * r * .16 - s * (gap + k * r * .5), o.y + s * i * r * .16 + c * (gap + k * r * .5), z, .004); b.threads.stop(); }
  }
  // The stomach churns: food is carried round by the cilia that line it.
  axis.at(gut, 0, o); const gx = o.x, gy = o.y, ga = o.a; b.nuclei.put(gx, gy, z, w * .62, .05, dim(d.gut, .4), 0, .78, ga, .9);
  for (let i = 0; i < 26; i++) { const e = i * 2.4 + t * 1.5, q = w * .42 * sqrt((i + .5) / 26); axis.at(gut, 0, o); const x = cos(e) * q * 1.2, y = sin(e) * q * .8; b.grains.put(gx + cos(ga) * x - sin(ga) * y, gy + sin(ga) * x + cos(ga) * y, z, w * (.05 + .05 * unitAt(key, i, 1300)), .03, dim(i % 3 ? d.gut : d.meal, .75)); }
  for (let i = 0; i < 40; i++) { axis.at(1.5 * unitAt(key, i, 1301) - .85, 1.5 * unitAt(key, i, 1302) - .75, o); b.grains.put(o.x + .006 * wave(t, i), o.y + .006 * wave(t, i + 9), z, .006 + .012 * unitAt(key, i, 1303), .02, dim(i % 4 ? d.edge : d.gut, .4)); }
  // Flame cells flicker along both sides.
  for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { axis.at(gut + .35 - .32 * i, .72 * k, o); b.threads.start(0, dim(d.edge, .55 + .35 * sin(t * 31 + i * 2 + k))); for (let j = 0; j <= 5; j++) b.threads.to(o.x + cos(o.a) * j * .009, o.y + sin(o.a) * j * .009 + .004 * sin(t * 28 - j * 1.4 + i), z, .005); b.threads.stop(); }
}
/** A ring of cilia whose beat travels, so that it seems to turn like a cogged wheel. */
function wheel(b: Bench, x: number, y: number, a: number, r: number, open: number, spin: number, d: Dyes, z: number, n = 26) {
  if (open < .05) return;
  const c = cos(a), s = sin(a), slant = .42; r *= open;
  b.threads.start(.05, dim(d.edge, .7)); for (let i = 0; i <= 32; i++) { const e = TAU * i / 32, u = sin(e) * r * slant, v = cos(e) * r; b.threads.to(x + c * u - s * v, y + s * u + c * v, z - sin(e) * r * .5, .008); } b.threads.stop();
  for (let i = 0; i < n * 3; i++) {
    // Cilia crowd together on the working stroke and spread on the return: those crowds are the cogs.
    const e = TAU * i / (n * 3), cog = .5 + .5 * sin(e * 9 - spin), u = sin(e) * r * slant, v = cos(e) * r, dir = a + atan2(v * 1.15, r * (.55 + .4 * sin(e)));
    b.threads.start(0, dim(d.hair, (.12 + .75 * cog ** 3) * (.6 + .4 * sin(e + PI)))); b.threads.to(x + c * u - s * v, y + s * u + c * v, z - sin(e) * r * .5, .007); const l = r * (.5 + .16 * cog), k = dir + .35 * (cog - .5); b.threads.to(x + c * u - s * v + cos(k) * l, y + s * u + c * v + sin(k) * l, z - sin(e) * r * .6, .0035); b.threads.stop();
  }
}

export function rotatoria(g: Genome): Life { const k = pondKind(g, 'rotor'); return k === 'wheels' ? creeper(g) : k === 'urn' ? urn(g) : crown(g); }

/** After the bdelloids: it holds by the toes, feeds with two wheels, folds up like a telescope and walks like a leech. */
function creeper(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1310 + k), d = dyes(g), L = 1.25 + .75 * p.tall, W = .15 + .19 * p.flare, thorns = p.gap > .55 ? 3 + floor(4 * p.oddity) : 0, axis = new Axis(44);
  let t = 0, open = 1, tall = 1, toe = { x: -.55, y: -.35 }, head = .55 + 1.2 * (at(1) - .5), mode: 'feed' | 'walk' = 'feed', until = 9 + 5 * at(2), step = 0; const mouth = { x: 0, y: 0, a: 0 }, folds = rotorFolds(g);
  const girth = (u: number) => {
    const f = (u + 1) / 2, foot = .16 + .1 * ease(f / .2), trunk = lerp(foot, 1, ease((f - .16) / .2)) * (1 - .1 * ease((f - .55) / .2)), neck = lerp(trunk, .56, ease((f - .68) / .14)), collar = lerp(neck, lerp(.3, .82, open), ease((f - .88) / .1));
    return W * collar * (1 + .3 * (1 - tall)) * min(1, (1 - f) * 26 + .3);
  };
  const shape = () => axis.set(toe.x, toe.y, L, u => head + .3 * sin(u * 1.7 + t * .24) * (.4 + .6 * open) + .12 * wave(t * .5, 3) * (u + 1), girth, u => (u < -.45 ? lerp(.25, 1, tall) : lerp(.62, 1, tall)) * (u > .6 ? lerp(.75, 1.05, open) : 1));
  shape();
  return {
    light: dark(g, at(3)), span: 310 + 140 * p.size, motus: ['Feeds with two wheels, walks like a leech', 'Si nutre con due ruote, cammina come una sanguisuga'], spread: .13,
    company: { specks: 170, bacteria: 14, neighbours: 1, ink: dim(d.edge, .5), strength: .32 }, centre(out) { axis.at(.1, 0, out); },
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
      b.skins.add(axis.skin, { path: .035, rim: .13, edge: .1, ink: dim(d.skin, .13), rimInk: dim(d.edge, .5), rough: .25, grain: 10, sx: L / 2, sy: W, seed: key % 60 }, 11, 108);
      // Some wear thorns along the trunk, which stand up when the tube shortens.
      for (let i = 0; i < thorns; i++) for (const s of [-1, 1]) { axis.at(-.3 + .85 * i / (thorns - 1), s * .97, o); const a = o.a + PI - s * (1 + .5 * (1 - tall)), l = W * (.55 + .5 * p.reach); b.threads.start(.05, dim(d.edge, .6)); for (let j = 0; j <= 5; j++) b.threads.to(o.x + cos(a + s * .09 * j) * l * j / 5, o.y + sin(a + s * .09 * j) * l * j / 5, 0, .014 * (1 - j / 5) + .0015); b.threads.stop(); }
      // Folds where the tube slides into itself.
      for (let i = 0; i < folds; i++) { const u = -.92 + 1.72 * i / folds, k = .22 + .5 * (1 - ease(tall)); b.threads.start(.02, dim(d.edge, k)); for (let j = 0; j <= 8; j++) { const q = j / 4 - 1; axis.at(u - .018 * (1 - q * q) * 2, q, o); b.threads.to(o.x, o.y, 0, .004); } b.threads.stop(); }
      for (const s of [-1, 0, 1]) { b.threads.start(0, dim(d.edge, .3)); for (let j = 0; j <= 24; j++) { axis.at(-.3 + .95 * j / 24, s * .5, o); b.threads.to(o.x, o.y, 0, .004); } b.threads.stop(); }
      organs(b, axis, d, t, W, .4, -.02, key);
      if (p.skirt > .4) for (let i = 0; i < 2; i++) { axis.at(-.28 - .02 * i, i ? .4 : -.42, o); const r = W * (.32 + .1 * at(i, 7)); b.nuclei.put(o.x, o.y, .05, r * 1.25, .03, dim(d.egg, .55), 0, .68, o.a, .8); b.grains.put(o.x, o.y, .05, r * 1.25, .06, dim(d.egg, .4), 1, .68, o.a); }
      axis.at(.93, 0, o); const { x, y, a } = o, w = W * (.62 + .25 * p.gap);
      for (const s of [-1, 1]) { const side = w * .86 * s * open, X = x - sin(a) * side + cos(a) * w * .22 * open, Y = y + cos(a) * side + sin(a) * w * .22 * open; if (open > .1) { b.threads.start(.03, dim(d.skin, .35)); b.threads.to(x - cos(a) * w * .3, y - sin(a) * w * .3, 0, W * .3); b.threads.to(X, Y, 0, W * .22); b.threads.stop(); } wheel(b, X, Y, a + s * .2, w * .78, open, t * 9 * s, d, 0); }
      for (const s of [-1, 1]) { axis.at(p.rise > .5 ? .93 : .7, .32 * s, o); b.grains.put(o.x, o.y, 0, W * .075, 0, dim(d.eye, 2)); }
      axis.at(.76, 1, o); b.threads.start(.03, dim(d.edge, .5)); b.threads.to(o.x, o.y, 0, .014); b.threads.to(o.x + cos(o.a + 1.3) * W * .5, o.y + sin(o.a + 1.3) * W * .5, 0, .006); b.threads.stop();
      axis.at(-.98, 0, o); for (const s of [-1, 0, 1]) { b.threads.start(.04, dim(d.edge, .6)); b.threads.to(o.x, o.y, 0, .016); b.threads.to(o.x + cos(o.a + PI + s * .6) * W * .4, o.y + sin(o.a + PI + s * .6) * W * .4, 0, .004); b.threads.stop(); }
      axis.at(-.66, 0, o); for (const s of [-1, 1]) { axis.at(-.66, s, o); b.threads.start(.03, dim(d.edge, .55)); b.threads.to(o.x, o.y, 0, .011); b.threads.to(o.x + cos(o.a + PI - s * .8) * W * .42, o.y + sin(o.a + PI - s * .8) * W * .42, 0, .003); b.threads.stop(); }
    },
  };
}

/** After Brachionus: a hard glassy case with spines, a wheel organ, a ringed foot, and the eggs carried outside. */
function urn(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1330 + k), d = dyes(g), L = 1 + .25 * p.tall, W = .4 + .14 * p.flare, axis = new Axis(32), foot = new Axis(20), spines = rotorSpines(g), back = p.gap > .4, eggs = 1 + floor(3 * p.skirt);
  const swimmer = new Swimmer(key, { speed: .2, roll: .3, wander: .9, graze: .35, startle: .2 }); let t = 0, hide = 0;
  const shape = (u: number) => W * (u < 0 ? sqrt(max(.02, 1 - (u * (.92 + .07 * p.curve)) ** 2)) : lerp(1, .8 - .14 * p.curve, u * u));
  const set = () => { swimmer.place(-L / 2, 0, o); axis.set(o.x, o.y, L, () => swimmer.heading, shape); };
  set();
  return {
    light: dark(g, at(1)), span: 210 + 110 * p.size, motus: ['Swims behind its wheel', 'Nuota dietro la sua ruota'], spread: .13, company: { specks: 130, bacteria: 14, neighbours: 1, ink: dim(d.edge, .5), strength: .32 },
    centre(out) { axis.at(0, 0, out); }, current(x, y, out) { axis.at(1, 0, e0); for (const s of [-1, 1]) { const cx = e0.x + cos(e0.a) * .2 - s * sin(e0.a) * .4, cy = e0.y + sin(e0.a) * .2 + s * cos(e0.a) * .4, dx = x - cx, dy = y - cy, k = 1.8 * s * (1 - hide) * exp(-(dx * dx + dy * dy) / .14); out.x -= dy * k; out.y += dx * k; } },
    step(dt, _b, drop) { t += dt; swimmer.step(dt * (1 - .8 * hide), drop); const want = (t + 9 * at(2)) % 19 < 1.3 ? 1 : 0; hide += (want - hide) * (1 - exp(-dt * (want ? 20 : 1.7))); set(); },
    draw(b) {
      b.skins.add(axis.skin, { path: .025, rim: .2, edge: .055, ink: dim(d.skin, .08), rimInk: dim(d.edge, .6), rough: .2, grain: 9, sx: L / 2, sy: W, seed: key % 60 }, 12, 112);
      // Facets of the case.
      const facets = 3 + floor(3 * p.ribs); for (let i = 1; i <= facets; i++) for (const s of [-1, 1]) { b.threads.start(.02, dim(d.edge, .3)); for (let j = 0; j <= 14; j++) { const f = j / 14; axis.at(-.85 + 1.8 * f, s * (i / (facets + 1)) * (.55 + .45 * sin(f * PI)), o); b.threads.to(o.x, o.y, .15, .004); } b.threads.stop(); }
      for (let i = 0; i < 70; i++) { axis.at(1.8 * at(i, 20) - .9, 1.8 * at(i, 21) - .9, o); b.grains.put(o.x, o.y, .15, .008, .02, dim(d.edge, .3), .6); }
      const spine = (u: number, q: number, dir: number, l: number, w: number) => { axis.at(u, q, o); b.threads.start(.06, dim(d.edge, .6)); for (let j = 0; j <= 8; j++) { const f = j / 8; b.threads.to(o.x + cos(o.a + dir * (1 - .4 * f)) * l * f, o.y + sin(o.a + dir * (1 - .4 * f)) * l * f, .08, w * (1 - f) + .0015); } b.threads.stop(); };
      for (let i = 0; i < spines; i++) { const q = spines > 1 ? i / (spines - 1) * 2 - 1 : 0, tallest = p.rise > .5 ? 1 - Math.abs(q) : Math.abs(q); spine(.97, q * .95, q * .35, W * (.32 + .75 * tallest * (.5 + p.reach)), W * .1); }
      if (back) for (const s of [-1, 1]) spine(-.72, s * .98, PI - s * .5, W * (.5 + 1.1 * p.reach), W * .1);
      // The head comes out between the spines and is pulled in when alarmed.
      axis.at(.98 - .3 * hide, 0, o); const { x, y, a } = o, head = W * .66 * (1 - .55 * hide);
      b.nuclei.put(x + cos(a) * W * .12, y + sin(a) * W * .12, 0, head, .03, dim(d.skin, .3), 0, .62, a + PI / 2, .5);
      for (const s of [-1, 1]) wheel(b, x + cos(a) * W * .34 * (1 - hide) - sin(a) * head * .62 * s, y + sin(a) * W * .34 * (1 - hide) + cos(a) * head * .62 * s, a + s * .25, head * .58, 1 - hide, t * 10 * s, d, 0, 22);
      for (let i = -1; i <= 1; i++) { b.threads.start(0, dim(d.hair, .7 * (1 - hide))); b.threads.to(x + cos(a) * W * .3, y + sin(a) * W * .3 + 0 * i, 0, .012); b.threads.to(x + cos(a + i * .3) * W * .85, y + sin(a + i * .3) * W * .85, 0, .002); b.threads.stop(); }
      organs(b, axis, d, t, W * .8, .42, -.12, key);
      axis.at(.68, 0, o); b.grains.put(o.x, o.y, .1, W * .075, 0, dim(d.eye, 2.2));
      // A wrinkled foot that steers, with two toes.
      axis.at(-.93, 0, o); const l = W * (1.15 + .5 * p.fringe) * (1 - .6 * hide), dir = swimmer.heading + PI; foot.set(o.x, o.y, l, u => dir + (u + 1) * (.45 * sin(t * 1.1) - swimmer.turning * .7), u => W * .125 * (1 - .22 * u));
      b.skins.add(foot.skin, { path: .05, rim: .1, edge: .2, ink: dim(d.skin, .5), rimInk: dim(d.edge, .4), rough: .2, grain: 14, sx: l / 2, sy: W * .12 }, 7, 60);
      for (let i = 1; i < 12; i++) { b.threads.start(.01, dim(d.edge, .35)); foot.at(i / 6 - 1, -1, o); b.threads.to(o.x, o.y, 0, .003); foot.at(i / 6 - 1, 1, o); b.threads.to(o.x, o.y, 0, .003); b.threads.stop(); }
      foot.at(1, 0, o); for (const s of [-1, 1]) { b.threads.start(.05, dim(d.edge, .6)); b.threads.to(o.x, o.y, 0, .012); b.threads.to(o.x + cos(o.a + s * .4) * W * .26, o.y + sin(o.a + s * .4) * W * .26, 0, .002); b.threads.stop(); }
      for (let i = 0; i < eggs; i++) { const s = i % 2 ? 1 : -1; axis.at(-.9 - .02 * i, s * (.6 + .25 * floor(i / 2)), o); const r = W * .34, X = o.x - cos(o.a) * r * (.75 + .35 * floor(i / 2)), Y = o.y - sin(o.a) * r * (.75 + .35 * floor(i / 2)); b.nuclei.put(X, Y, .02 * i, r, .05, dim(d.egg, .6), 0, .74, o.a + s * .5, 1); b.grains.put(X, Y, .02 * i, r * 1.04, .08, dim(d.egg, .55), 1, .74, o.a + s * .5); if (i === 0) b.grains.put(X + r * .3, Y, 0, r * .1, 0, dim(d.eye, 1.5)); }
    },
  };
}

/** After Stephanoceros and Floscularia: a living trap. Arms with whorls of still bristles close over what wanders in. */
function crown(g: Genome): Life {
  const p = g.plan, key = keyOf(g), at = (i: number, k = 0) => unitAt(key, i, 1350 + k), d = dyes(g), n = rotorArms(g), L = 1.05 + .25 * p.tall, W = .15 + .06 * p.flare, reach = .68 + .3 * p.reach, axis = new Axis(40), base = { x: .25 * (p.lean - .5), y: -1.22 }, lobed = p.curve > .55, whorls = lobed ? 3 : 9 + floor(6 * p.fringe);
  let t = 0, shut = 0, hide = 0, caught = 0; const prey = { x: at(6) > .5 ? 1.7 : -1.7, y: .2 + 1.3 * at(7), a: 0, in: false, deep: 0 }, mouth = { x: 0, y: 0, a: 0 };
  const set = () => { axis.set(base.x, base.y, L, u => PI / 2 + (.13 * wave(t * .4, 1) + .5 * (p.gap - .5) * .5) * (u + 1) * .6, u => { const f = (u + 1) / 2, body = f < .36 ? .2 + .1 * f : lerp(.24, 1, ease((f - .36) / .2)) * (1 - .3 * ease((f - .74) / .18)); return W * lerp(body, body * 1.25 + .12, hide); }, u => (u < -.2 ? lerp(1, .3, hide) : lerp(1, .8, hide))); axis.at(1, 0, mouth); };
  set();
  return {
    light: dark(g, at(1)), span: 520 + 240 * p.size, motus: ['Waits with open arms', 'Attende a braccia aperte'], spread: .12, company: { specks: 170, bacteria: 12, neighbours: 1, ink: dim(d.edge, .5), strength: .3 }, centre(out) { axis.at(.7, 0, out); },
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
      const H = L * .82; b.skins.add((u, v, out) => { const f = (u + 1) / 2, w = W * (1.7 + .7 * p.skirt) * (.75 + .25 * f) * min(1, (1 - Math.abs(u)) * 9) ** .4, y = v / sqrt(max(.001, 1 - u * u)) * w; out.x = base.x + y + .05 * sin(f * 3); out.y = base.y - .08 + f * H; return w * .6; }, { path: .02, rim: .07, edge: .12, ink: dim(d.skin, .035), rimInk: dim(d.skin, .22), rough: .5, grain: 14, sx: H / 2, sy: W * 2 }, 8, 72);
      for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1, f = at(i, 10); b.grains.put(base.x + s * W * (1.7 + .7 * p.skirt) * (.72 + .25 * f) + .03 * (at(i, 11) - .5), base.y + f * H * .95, .3 * (at(i, 12) - .5), .008 + .022 * at(i, 13) ** 2, .06, dim(i % 3 ? d.edge : d.meal, .4), .3); }
      b.skins.add(axis.skin, { path: .035, rim: .12, edge: .12, ink: dim(d.skin, .2), rimInk: dim(d.edge, .5), rough: .25, grain: 12, sx: L / 2, sy: W, seed: key % 60 }, 10, 100);
      organs(b, axis, d, t, W * 1.05, .5, .18, key);
      if (p.oddity > .4) for (let i = 0; i < 1 + floor(2 * p.size); i++) { const f = -.55 + .28 * i; axis.at(f, i % 2 ? 2.6 : -2.6, o); const r = W * .5; b.nuclei.put(o.x, o.y, .05, r, .05, dim(d.egg, .6), 0, .72, PI / 2, 1); b.grains.put(o.x, o.y, .05, r, .06, dim(d.egg, .5), 1, .72, PI / 2); }
      const { x, y, a } = mouth, c = cos(a), s = sin(a), close = max(shut * .85, hide);
      for (let i = 0; i < n; i++) {
        const e = TAU * (i + .5) / n + .3, side = cos(e), z = sin(e), long = reach * (1 - .45 * hide) * (.92 + .1 * sin(t * .7 + i)), px: number[] = [], py: number[] = [], pa: number[] = [], m = 18;
        for (let j = 0; j <= m; j++) { const f = j / m, bow = (lobed ? .7 : .5 + .34 * p.skirt) * sin(f * PI * (.45 + .45 * p.rise)) * (1 - .84 * close) + W * .7, u = long * f, v = side * bow + .02 * f * wave(t * .8, i); px.push(x + c * u - s * v); py.push(y + s * u + c * v); }
        for (let j = 0; j <= m; j++) pa.push(atan2(py[min(m, j + 1)] - py[max(0, j - 1)], px[min(m, j + 1)] - px[max(0, j - 1)]));
        const depth = z * .3 * (1 - close), k = z > -.2 ? 1 : .6;
        b.threads.start(.05 * k, dim(d.skin, .55 * k)); for (let j = 0; j <= m; j++) b.threads.to(px[j], py[j], depth * j / m, W * (.22 - .13 * j / m) + (lobed && j > m - 3 ? W * .16 : 0)); b.threads.stop();
        b.threads.start(0, dim(d.edge, .7 * k)); for (let j = 0; j <= m; j++) b.threads.to(px[j], py[j], depth * j / m, .005); b.threads.stop();
        for (let j = 0; j < whorls; j++) {
          const f = lobed ? .97 : .12 + .88 * j / (whorls - 1), q = min(m, floor(f * m)), l = (lobed ? .62 : .27) * (.75 + .5 * at(i * 9 + j, 5)) * (1 - .35 * hide), bunch = lobed ? 9 : 4;
          for (let h = 0; h < bunch; h++) { const w = (h / (bunch - 1) - .5) * (lobed ? 1.7 : 2.5), dir = pa[q] + w * (1 - .75 * close) + .06 * wave(t * .6, i + j + h) + (j - 1) * .05; b.threads.start(0, dim(d.hair, .34 * k)); const X = px[q], Y = py[q]; b.threads.to(X, Y, depth, .0042); b.threads.to(X + cos(dir) * l * .5, Y + sin(dir) * l * .5, depth, .003); b.threads.to(X + cos(dir + .08 * sin(h)) * l, Y + sin(dir + .08 * sin(h)) * l, depth, .0014); b.threads.stop(); }
        }
      }
      const f = prey.in ? prey.deep : 0, r = .042 * (1 - .4 * ease((f - .7) / .5)), k = 1 - ease((f - 1.1) / .4);
      b.nuclei.put(prey.x, prey.y, 0, r, .08, dim(d.meal, 1.1 * k), 0, .75, prey.a, .6); b.grains.put(prey.x + cos(prey.a) * r * .6, prey.y + sin(prey.a) * r * .6, 0, r * .25, 0, dim(d.eye, 1.5 * k));
      if (f < .5) for (const q of [-1, 1]) { b.threads.start(0, dim(d.hair, .6)); for (let j = 0; j <= 8; j++) b.threads.to(prey.x + cos(prey.a) * (r + j * .009) - sin(prey.a) * q * j * .006 * sin(t * 20 + j), prey.y + sin(prey.a) * (r + j * .009) + cos(prey.a) * q * j * .006 * sin(t * 20 + j), 0, .003); b.threads.stop(); }
    },
  };
}

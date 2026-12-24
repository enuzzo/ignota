/**
 * Runs the camera of the page (src/main.ts: show, tap, step) without a browser or a GPU, and walks round specimens.
 *
 *   node tools/camera-check.mjs [--seeds=1,2] [--against=<git ref>] [--size=1440x900]
 *
 * jump    after a tap at the opening zoom, the largest step of the picture in one frame while a hand walks round, px
 * drawer  after a tap, how far the held picture and its point of focus part from the room when a drawer takes the left, px
 * slide   how far the picture travels by itself on the same walk, with reduced motion, px
 * behind  weight of the eye in the focus when the lens faces the back of the head (0: the surface seen is read instead; none: it never gets there)
 * hidden  animals that walk: most of the body the things of its place hide from any side, %, and from where, degrees round it
 * fright  whether a new animal feels the touch given to the one before
 * --against reads src/main.ts from another commit. Exit code 1 when something is out of bounds.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

const flag = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const seeds = flag('seeds', '1003182,1000581,1000292,1013790,1000904,1002009,1010373,1000870,2000000011,2020000011,14,29,42,69').split(',').map(Number);
const [W, H] = flag('size', '1440x900').split('x').map(Number), ref = flag('against');

// The page, as far as the camera needs one.
const element = () => ({ style: {}, clientWidth: W, clientHeight: H, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getRootNode: () => element(), get ownerDocument() { return element(); }, classList: { toggle() {}, add() {} } });
let reduced = false, clock = 0;
const media = { get matches() { return reduced; }, addEventListener() {} };
const DRAWER = [0, 0, 420, H], boxes = [[14, 8, 344, 54], [1360, 8, 1420, 56], [20, H - 270, 560, H - 200], [W - 220, H - 270, W - 20, H - 206], [0, H - 180, W, H]];
Object.assign(globalThis, {
  location: { search: '', hash: '' }, fetch: () => new Promise(() => {}), innerWidth: W, innerHeight: H, devicePixelRatio: 1, addEventListener() {}, history: { replaceState() {} },
  matchMedia: (q) => (q.includes('reduced') ? media : { matches: false, addEventListener() {} }),
  document: { body: element(), hidden: false, fonts: { ready: new Promise(() => {}) }, addEventListener() {}, getElementById: element, querySelector: element, createElement: element,
    querySelectorAll: () => boxes.map(([left, top, right, bottom]) => ({ getBoundingClientRect: () => ({ left, top, right, bottom, width: right - left, height: bottom - top }) })) },
});
globalThis.window = globalThis;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock, mark() {}, measure() {} }, configurable: true });

/** Modules that draw: every export answers anything. */
const DRAWS = /\/src\/(render\/(pipeline|stage|landStage|rehearse|survey|understudy|ground|moss)|ui\/(?!room)\w+|aquarium\/catalog|micro\/scope)\.ts$/;
const OWN = {
  stage: `export const camera = new PerspectiveCamera(30, ${W / H}); export const isWebGPU = () => true;`,
  pipeline: `const made = {}; export const post = new Proxy(made, { get: (_, k) => made[k] ??= { value: k === 'focusPoint' ? new Vector2(.5, .5) : 0 } }); export const FOCUS_RANGE = 12; export const frameHeight = () => ${H};`,
  landStage: `export const land = { active: false }; export const LAND_VIEW = new Vector3(.3, .2, 1); export const enterLand = () => { land.active = true; }; export const leaveLand = () => { land.active = false; }; export const layMoss = () => {};`,
};
const plugin = {
  name: 'camera-only', enforce: 'pre',
  load(id) {
    const file = id.split('?')[0], name = file.match(/(\w+)\.ts$/)?.[1];
    if (DRAWS.test(file)) {
      const own = OWN[name] ?? '', names = [...readFileSync(file, 'utf8').matchAll(/^export (?:async )?(?:const|let|function\*?|class) (\w+)/gm)].map((m) => m[1]);
      return `import { PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu';
        const any = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any, apply: () => any, construct: () => any, set: () => true });
        ${own} ${names.filter((n) => !own.includes(`const ${n} `)).map((n) => `export const ${n} = any;`).join(' ')}`;
    }
    if (file.endsWith('/src/main.ts')) {
      const text = ref ? execFileSync('git', ['show', `${ref}:src/main.ts`], { encoding: 'utf8', maxBuffer: 1e7 }) : readFileSync(file, 'utf8');
      // Older versions opened the page from here.
      const at = text.lastIndexOf('\nbegin()');
      return (at < 0 ? text : text.slice(0, at)) + `
        export { show, tap, step, camera, post, sway, stand, placeCamera, measureRoom };
        export const handle = (element) => { controls = new OrbitControls(camera, element as never); controls.enableDamping = true; controls.dampingFactor = .07; controls.autoRotate = true;
          pacer = { grace() {}, state: { scale: 1 } } as never; return controls; };
        export const now = () => ({ creature: creature!, zoom, facing });`;
    }
  },
};

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error', plugins: [plugin] });
let bad = 0;
try {
  const page = await vite.ssrLoadModule('/src/main.ts'), { fromSeed } = await vite.ssrLoadModule('/src/genome/genome.ts'), { Vector3 } = await vite.ssrLoadModule('three/webgpu');
  const controls = page.handle(element()), v = new Vector3();
  // What stands in the way goes down (terra/lane.ts); older versions of the page raise the lens instead.
  const { downOf } = ref ? {} : await vite.ssrLoadModule('/src/flora/terra/lane.ts');
  const frame = () => { clock += 1000 / 60; page.step(1 / 60); };
  const settle = (n) => { for (let i = 0; i < n; i++) frame(); };
  const shift = () => page.camera.view?.enabled ? page.camera.view.offsetX : 0;
  /** Once round in ten seconds, as a hand drags. */
  const round = (each, turns = 1) => { for (let i = 0; i < 600 * turns; i++) { controls._rotateLeft(2 * Math.PI / 600); frame(); each(i); } };

  /** Share of the body, by points inside its own volume, that the things standing round it cover. */
  function covered() {
    const { creature } = page.now(), w = creature.subject, set = creature.space.children[1], at = set.geometry.getAttribute('position'), thing = set.geometry.getAttribute('beat'), index = set.geometry.index, n = index ? index.count : at.count;
    const eye = page.camera.position, project = [];
    page.camera.updateMatrixWorld(); creature.group.updateMatrixWorld(true);
    const m = page.camera.projectionMatrix.clone().multiply(page.camera.matrixWorldInverse), body = [];
    for (let i = 0; i < 40; i++) {
      const u = ((i + .5) / 40 - .5) * w.wide * .8, y = ((i * .618) % 1 - .5) * w.tall * .7;
      v.set(w.at.x + w.ahead.x * u, w.at.y + y, w.at.z + w.ahead.z * u).applyMatrix4(creature.group.matrixWorld);
      const far = v.distanceTo(eye); v.applyMatrix4(m); body.push([v.x, v.y, far, false]);
    }
    const lo = [0, 1].map((k) => Math.min(...body.map((b) => b[k]))), hi = [0, 1].map((k) => Math.max(...body.map((b) => b[k])));
    for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i); if (downOf) v.y -= downOf(thing.getY(i)); v.applyMatrix4(set.matrixWorld); const far = v.distanceTo(eye); v.applyMatrix4(m); project.push(v.x, v.y, v.z > 1 ? 1e9 : far); }
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => 3 * (index ? index.getX(i + k) : i + k)), P = project;
      if (Math.max(P[a], P[b], P[c]) < lo[0] || Math.min(P[a], P[b], P[c]) > hi[0] || Math.max(P[a + 1], P[b + 1], P[c + 1]) < lo[1] || Math.min(P[a + 1], P[b + 1], P[c + 1]) > hi[1]) continue;
      for (const q of body) {
        if (q[3] || (P[a + 2] + P[b + 2] + P[c + 2]) / 3 > q[2] - w.tall * .5) continue;
        const side = (e, f) => (P[f] - P[e]) * (q[1] - P[e + 1]) - (P[f + 1] - P[e + 1]) * (q[0] - P[e]), s = side(a, b), t = side(b, c), r = side(c, a);
        if ((s >= 0 && t >= 0 && r >= 0) || (s <= 0 && t <= 0 && r <= 0)) q[3] = true;
      }
    }
    return Math.round(100 * body.filter((b) => b[3]).length / body.length);
  }

  for (const seed of seeds) {
    const row = {}, fails = [];
    reduced = false;
    page.show(fromSeed(seed)); settle(30);
    row.family = page.now().creature.family ?? page.now().creature.plan;
    // Round it with the picture held by a tap.
    page.tap(W * .55, H * .4); settle(2);
    let last = shift(), jump = 0;
    round(() => { const x = shift(); jump = Math.max(jump, Math.abs(x - last)); last = x; });
    row.jump = Math.round(jump);
    // A drawer opens: the picture and the point of focus go where the room goes.
    const held = () => [shift() / W + page.stand.x, page.post.focusPoint.value.x - page.stand.x];
    const was = held(), stood = page.stand.x;
    boxes.push(DRAWER); page.measureRoom(); page.placeCamera(); settle(2);
    row.drawer = Math.round(W * Math.max(...held().map((x, k) => Math.abs(x - was[k]))));
    row.moved = Math.round(W * (page.stand.x - stood));
    boxes.pop(); page.measureRoom(); page.placeCamera();
    // The next one, half a second after a touch.
    page.sway.tap.value.set(.1, 1, 99, 0);
    page.show(fromSeed(seed));
    row.fright = page.sway.tap.value.x < 5;
    reduced = true;
    page.show(fromSeed(seed)); settle(5);
    let low = Infinity, high = -Infinity;
    round(() => { const x = shift(); low = Math.min(low, x); high = Math.max(high, x); });
    row.slide = Math.round(high - low);
    reduced = false;
    page.show(fromSeed(seed)); settle(5);
    const { creature, facing } = page.now();
    if (!creature.subject && facing.lengthSq() > 0) {
      let least = Infinity, seen = false;
      round(() => { if (v.copy(facing).applyQuaternion(creature.group.quaternion).dot(page.camera.position.clone().sub(creature.group.position).normalize()) < -.8) { seen = true; least = Math.min(least, page.post.trackedDepth.value > 0 ? page.post.trackedMix.value : 0); } });
      row.behind = seen ? +least.toFixed(2) : 'none';
    }
    if (creature.subject) {
      let most = 0, where = 0;
      const seen = [];
      round((i) => { if (i % 25 === 0) { const c = covered(); seen.push(c); if (c > most) { most = c; where = Math.round(i * .6); } } }, 1.05);
      row.hidden = most; row.where = where; row.round = seen.join(' ');
    }
    if (row.jump > 20) fails.push('jump');
    if (row.drawer > 4) fails.push('drawer');
    if (row.slide > 20) fails.push('slide');
    if (row.behind > .1) fails.push('behind');
    if (row.hidden > 60) fails.push('hidden');
    if (row.fright) fails.push('fright');
    bad += fails.length > 0;
    console.log(fails.length ? 'FAIL' : 'ok  ', seed, Object.entries(row).map(([k, x]) => `${k} ${x}`).join('  '), fails.length ? `<- ${fails}` : '');
  }
} finally { await vite.close(); }
process.exit(bad ? 1 : 0);

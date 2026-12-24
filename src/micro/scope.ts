import { MOUSE, OrthographicCamera, TOUCH } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Genome } from '../genome/genome';
import { microForm, type MicroForm } from '../genome/collection';
import { renderer } from '../render/stage';
import { Bench, Drop, keyOf, type Life, type Reading, type Room } from './life';
import { families } from './families';
import { placeInRoom, room } from '../ui/room';
import { whole, type Slices } from '../slices';

/** The scale bar and the reading beside the lens. Nominal magnification at a print 100 mm wide. */
export function calibration(technique: string, span: number) {
  const bar = document.getElementById('scale')!, line = document.getElementById('lensline')!;
  let last = 0;
  return (half: number, zoom: number) => {
    const pixels = innerHeight * zoom / (half * span);
    if (Math.abs(pixels / last - 1) < 1e-4) return;
    last = pixels;
    const most = Math.min(innerWidth * .27, 150) / pixels, decade = 10 ** Math.floor(Math.log10(most));
    const length = (most >= 5 * decade ? 5 : most >= 2 * decade ? 2 : 1) * decade;
    line.textContent = technique + ' · ' + Math.round(100000 * pixels / innerWidth / 10) * 10 + '×';
    bar.textContent = length < 1 ? Math.round(length * 1000) + ' nm' : length + ' µm';
    bar.style.width = length * pixels + 'px';
  };
}

/** Half height of the field at zoom 1, and where its middle stands, in pixels from the middle of the window. */
let known = { boxes: room.boxes, bare: true, reach: 0, x: 0, y: 0, half: 1.48 };
export function field(reach = 0) {
  const bare = document.body.classList.contains('bare'), { boxes } = room;
  if (known.boxes === boxes && known.bare === bare && known.reach === reach) return known;
  // A body needs a tenth of air round it.
  const wide = Math.max(2.64, reach * 2.1);
  if (bare) return known = { boxes, bare, reach, x: 0, y: 0, half: wide * .56 / Math.min(1, innerWidth / innerHeight) };
  const { x, y, scale } = placeInRoom(wide, wide, Math.min(innerWidth, innerHeight) / (wide * 1.12), 1);
  return known = { boxes, bare, reach, x: x - innerWidth / 2, y: y - innerHeight / 2, half: innerHeight / (2 * scale) };
}

export interface Microscope {
  genome: Genome;
  plan: MicroForm;
  scene: unknown;
  camera: OrthographicCamera;
  motus: Reading;
  method: Reading;
  render(dt: number, capture?: () => void): void;
  /** Draws it once as it is, for its shaders. Nothing on the page hears of it. */
  rehearse(): void;
  /** On the screen: the hand may move the slide. */
  wake(): void;
  /** Fine focus on what lies under a point of the screen. */
  focus(x: number, y: number): void;
  dispose(): void;
}

const methods: Record<string, Reading> = {
  DIC: ['Interference contrast', 'Contrasto interferenziale'],
  PC: ['Phase contrast', 'Contrasto di fase'],
  DF: ['Dark field', 'Campo scuro'],
  FL: ['Fluorescence', 'Fluorescenza'],
  CLSM: ['Confocal', 'Confocale'],
  ET: ['Electron tomography', 'Tomografia elettronica'],
};

export const microscope = (genome: Genome): Microscope => whole(raiseMicroscope(genome));

/** Prepares a slide in slices, while something else is on the screen. */
export function* raiseMicroscope(genome: Genome): Slices<Microscope> {
  const plan = microForm(genome), family = families[plan], life = family.build(genome);
  yield;
  return yield* light(genome, plan, life, family.rows, family.room);
}

function* light(genome: Genome, plan: MicroForm, life: Life, rows = 0, room?: Room): Slices<Microscope> {
  const bench = new Bench(life.light, rows, room), { eyepiece } = bench;
  const drop = new Drop(keyOf(genome), life.company);
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 20);
  camera.position.set(0, 0, 10);
  // The hand moves the slide and the objective. A cell seen by transmitted light has no other side to turn to.
  const hand = new OrbitControls(camera, renderer.domElement);
  hand.enableRotate = false;
  hand.screenSpacePanning = true;
  hand.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
  hand.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN };
  hand.minZoom = .6;
  hand.maxZoom = 12;
  hand.enableDamping = true;
  hand.enabled = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const read = calibration(life.light.technique, life.span);
  const middle = { x: 0, y: 0 };
  let t = 0, age = 99, from = 0, goal = 0, plane = 0;

  function pose(dt: number) {
    if (dt > 0) {
      t += dt;
      life.step(dt, bench, drop);
      drop.step(dt, life.current && ((x, y, out) => life.current!(x, y, out)));
    }
    bench.begin();
    drop.draw(bench);
    life.draw(bench);
    bench.end();
    eyepiece.clock.value = Math.floor(t * 15) % 97;
  }
  // The preparation has been under the lens for a while.
  for (let i = 0; i < 90; i++) { if (i % 3 === 0) yield; t += 1 / 30; life.step(1 / 30, bench, drop); drop.step(1 / 30, life.current && ((x, y, out) => life.current!(x, y, out))); }
  yield;
  pose(0);

  function draw(half: number, across: number, down: number) {
    const width = half * innerWidth / innerHeight;
    // Closing in, the field settles on the living part of the body.
    const near = 1 - 1 / Math.max(1, camera.zoom) ** 2;
    life.centre(middle);
    const x = middle.x * near - across, y = middle.y * near + down;
    camera.top = y + half; camera.bottom = y - half; camera.left = x - width; camera.right = x + width;
    camera.updateProjectionMatrix();
    Object.assign(bench.view, { x: camera.position.x + x, y: camera.position.y + y, w: width / camera.zoom, h: half / camera.zoom });
    eyepiece.render(camera);
  }

  return {
    genome, plan, camera, scene: eyepiece.scene, motus: life.motus, method: methods[life.light.technique],
    render(dt, capture) {
      dt = Math.min(dt, .05);
      if (dt > 0 && !reduce.matches) pose(dt / Math.sqrt(Math.max(1, camera.zoom)));
      hand.update(dt);
      // The slide stops at the edge of the stage.
      const { target } = hand, far = Math.hypot(target.x, target.y), room = 1.25;
      if (far > room) {
        const k = room / far - 1;
        camera.position.x += target.x * k; camera.position.y += target.y * k;
        target.x += target.x * k; target.y += target.y * k;
      }
      // Fine focus: a short pull with one overshoot, held a while, then back to the middle of the body.
      age += dt;
      if (age > 9 && goal) { from = plane; goal = 0; age = 0; }
      const f = Math.min(1, age / 1.1);
      plane = reduce.matches ? goal : goal + (from - goal) * Math.cos(f * 4.71) * (1 - f) ** 2;
      eyepiece.focus.plane.value = plane + (reduce.matches ? 0 : .035 * Math.sin(t * .31));
      eyepiece.focus.spread.value = (life.spread ?? .14) * (1 + .22 * Math.log2(Math.max(1, camera.zoom)));
      const { x, y, half } = field(life.reach), pixel = 2 * half / (innerHeight * camera.zoom);
      read(half, camera.zoom);
      if (capture) { draw(half, 0, 0); capture(); if (!x && !y) return; }
      draw(half, x * pixel, y * pixel);
    },
    rehearse() { draw(1.48, 0, 0); },
    wake() { hand.enabled = true; },
    focus(px, py) {
      const x = camera.position.x + (camera.left + camera.right) / 2 + (px / innerWidth - .5) * (camera.right - camera.left) / camera.zoom;
      const y = camera.position.y + (camera.top + camera.bottom) / 2 - (py / innerHeight - .5) * (camera.top - camera.bottom) / camera.zoom;
      const found = bench.nuclei.depthAt(x, y) ?? bench.grains.depthAt(x, y);
      from = plane; age = 0;
      goal = found ?? 0;
      // Tapping what is already sharp still pulls through focus.
      if (Math.abs(goal - from) < .06) from = goal + .3;
    },
    dispose() { hand.dispose(); bench.eyepiece.dispose(); },
  };
}

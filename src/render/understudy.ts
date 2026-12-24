import { type Light, Mesh, type Object3D, PerspectiveCamera, Scene } from 'three/webgpu';
import { raiseCreature, type Creature } from '../creature/creature';
import { dress, undress, type Worn } from '../creature/wardrobe';
import type { Hold } from '../creature/holdfast';
import type { Genome } from '../genome/genome';
import type { Microscope } from '../micro/scope';
import type { Slices } from '../slices';
import { quarry, settle } from './anchorage';
import { exposeAhead, farPlate, landAir } from './landStage';
import type { Tier } from './pacer';
import { drawAside } from './pipeline';
import { layBed, plotOf, type Bed, type Plot } from './plot';
import type { Rock } from './reefRock';
import { frame, offstage, rehearse } from './rehearse';
import { tryShelter } from './shelter';
import { camera, fill, isWebGPU, key, leaveRoom, renderer, rim, scene, tryRoom, waterBackdrop } from './stage';

/**
 * The next creature, made ready behind the one on the screen. It is built in slices between two frames, in a dress of its
 * own (creature/wardrobe.ts). Then each of its parts is drawn once where nobody sees it, so that all its shaders are
 * built aside, by the very objects that will draw it. After that the two change places within a frame.
 */
export interface Ready {
  creature?: Creature;
  /** What it wears, to be put on as it goes on the stage. */
  worn?: Worn;
  /** Where it holds on, if it lives anchored, and its rock. */
  hold?: Hold | null;
  rock?: Rock;
  plot?: Plot;
  bed?: Bed;
  micro?: Microscope;
}

interface Company {
  /** Whether it will stand on the ground. */
  onLand(genome: Genome): boolean;
  /** Share of its coat at the present quality. */
  density(): number;
  tier(): Tier;
  microscope(): Promise<(genome: Genome) => Slices<Microscope>>;
  /** False while a hand is on the picture. */
  calm(): boolean;
  /** One piece has taken longer than a frame: nobody should judge the machine by it. */
  stumbled(): void;
}

/** Parts on trial are seen by this layer only: whatever is on the stage does not notice. */
const LAYER = 6;
const eye = new PerspectiveCamera();
/** Skies that have had their shaders built. They stay, and their shaders with them. */
const skies = new Map<'land' | 'water', Scene>();
let lit = false;
/** Nobody waits for it: a piece every few frames, and never a long one next to another. */
const REST = 5, QUIET = 3, URGENT = 7;
const GONE = Symbol('gone');

export type Understudy = ReturnType<typeof understudy>;

export function understudy(genome: Genome, company: Company) {
  let urgent = false, gone = false, told = 0, tell: ((share: number) => void) | undefined;
  const ready: Ready = {};
  const step = (share: number) => { if (share > told) { told = share; tell?.(share); } };

  async function rest() {
    let n = 0;
    do await frame(); while (!gone && !urgent && (document.hidden || !company.calm() || ++n < REST));
    if (gone) throw GONE;
  }
  // One piece a frame, whoever asks: three draws the shadows of a lamp once a frame, and a second trial would go without.
  let queue: Promise<unknown> = Promise.resolve();
  const cue = () => (queue = queue.then(rest));

  function piece<T>(work: () => T): T {
    const from = performance.now();
    try { return work(); } finally { if (performance.now() - from > 12) company.stumbled(); }
  }

  let own: Worn | undefined, worn = undress();
  /** Works in the dress of the one being made. The one on the screen has its own back before anyone looks. */
  function inside<T>(work: () => T): T {
    own = undress(own);
    dress(worn);
    try { return work(); } finally { worn = undress(worn); dress(own); }
  }

  /** `from` and `to`: the share of the whole it stands for. How many slices there are is known at the end only. */
  async function carve<T>(work: Slices<T>, from: number, to: number): Promise<T> {
    for (let n = 1; ; n++) {
      await cue();
      const slice = piece(() => inside(() => {
        const end = performance.now() + (urgent ? URGENT : QUIET);
        let s = work.next();
        while (!s.done && performance.now() < end) s = work.next();
        return s;
      }));
      if (slice.done) { step(to); return slice.value; }
      step(from + (to - from) * (1 - 1 / (1 + n / 16)));
    }
  }

  /** Draws `mesh`, a part of `root`, alone: in the scene pass, in both shadows, and in the map of the ground's shade. */
  function draw(mesh: Mesh, root: Object3D, land: boolean) {
    const { fogNode, backgroundNode } = scene, { frustumCulled } = mesh, { mask } = mesh.layers;
    eye.copy(camera, false);
    eye.layers.set(LAYER);
    for (const lamp of [key, rim, fill] as Light[]) lamp.layers.enable(LAYER);
    mesh.layers.set(LAYER);
    mesh.frustumCulled = false;
    scene.fogNode = land ? landAir().haze : null;
    scene.backgroundNode = null;
    scene.add(root);
    try {
      drawAside(scene, eye);
      if (land && mesh.castShadow && mesh !== ready.bed?.ground.mesh) { mesh.userData.tread ??= 0; tryShelter(renderer, scene, LAYER); }
    } finally {
      scene.remove(root);
      Object.assign(scene, { fogNode, backgroundNode });
      mesh.frustumCulled = frustumCulled;
      mesh.layers.mask = mask;
    }
  }

  async function trials(roots: { root: Object3D; land: boolean }[], land: boolean, from: number) {
    const parts: (() => void)[] = [];
    const kind = land ? 'land' : 'water';
    if (!skies.has(kind)) {
      const sky = new Scene();
      sky.backgroundNode = land ? landAir().backdrop : waterBackdrop();
      skies.set(kind, sky);
      parts.push(() => drawAside(sky, eye));
    }
    if (!lit) { lit = true; parts.push(tryRoom); }
    if (land) parts.push(() => exposeAhead(ready.plot!));
    for (const { root } of roots) root.traverse((o) => { if (o instanceof Mesh) parts.push(() => draw(o, root, land)); });
    let done = 0;
    const each = parts.map((part) => async () => {
      await rehearse(() => { if (!gone) piece(part); }, undefined, urgent, cue);
      step(from + (1 - from) * ++done / parts.length);
    });
    // Side by side the shaders are ready sooner, one after the other they leave the picture more room.
    const lanes = Array.from({ length: urgent && isWebGPU() ? 6 : 1 }, async () => { for (let next = each.shift(); next; next = each.shift()) await next(); });
    const ends = await Promise.allSettled(lanes);
    leaveRoom();
    for (const end of ends) if (end.status === 'rejected') throw end.reason;
  }

  async function learn(): Promise<Ready> {
    if (genome.habitat.kind === 'micro') {
      const raise = await company.microscope();
      ready.micro = await carve(raise(genome), 0, 0.5);
      await offstage(() => { if (!gone) piece(() => ready.micro!.rehearse()); }, cue);
      return ready;
    }
    const creature = ready.creature = await carve(raiseCreature(genome), 0, 0.4), land = company.onLand(genome);
    inside(() => creature.setDensity(company.density()));
    // The last grains of its coat, and the shade between them.
    await carve((function* () { while (creature.bakedMs === undefined) { creature.work(2); yield; } })(), 0.4, 0.5);
    const roots = [{ root: creature.group as Object3D, land }];
    // One that lives anchored brings the rock it holds on to.
    const hold = ready.hold = await carve(settle(genome, creature, land), 0.5, 0.52);
    if (hold) {
      const { mesh, feet } = ready.rock = await carve(await quarry(hold, creature, company.tier()), 0.52, 0.6);
      if (feet) creature.space.add(feet);
      roots.push({ root: mesh, land });
    }
    if (land) {
      ready.plot = inside(() => plotOf(creature, genome));
      const plate = farPlate(ready.plot);
      ready.bed = await carve(layBed(ready.plot), 0.5, 0.6);
      roots.push({ root: ready.bed.ground.mesh, land });
      if (ready.bed.moss) roots.push({ root: ready.bed.moss.group, land });
      // The far world is exposed once with its photograph, not once without and once more.
      for (let n = 0; n < 60 && !(plate.image as HTMLImageElement | undefined)?.width; n++) await rest();
    }
    await trials(roots, land, 0.6);
    ready.worn = worn;
    return ready;
  }

  function clear() {
    ready.rock?.dispose();
    ready.creature?.dispose();
    ready.bed?.ground.dispose();
    ready.bed?.moss?.dispose();
    ready.micro?.dispose();
  }

  let over = false;
  const work = learn().finally(() => { over = true; });
  // Whoever waits hears of a failure; if nobody does, it is nobody's concern.
  work.catch(clear);
  return {
    genome,
    /** Resolves when it can go on. Rejects when it cannot be made, or was sent away. */
    ready: work,
    /** Somebody is waiting for it. `step` hears how far it is, from 0 to 1. */
    hurry(step: (share: number) => void) { urgent = true; tell = step; if (told) step(told); },
    /** It is not needed any more. */
    leave() { if (gone) return; gone = true; if (over) void work.then(clear, () => {}); },
  };
}

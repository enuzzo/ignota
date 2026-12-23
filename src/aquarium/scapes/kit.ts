import { Group, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three/webgpu';
import type { Tier } from '../../render/pacer';
import type { Fresh } from '../catalog';
import { Colony, forms, growAt, polypLayer, settle } from '../coral';
import { skylight } from '../nature/canopy';
import { Relief, max } from '../nature/field';
import { Herbarium } from '../nature/fronds';
import { ground, type Floor } from '../nature/ground';
import { meadow, type Lawn } from '../nature/meadow';
import { bryophytes, type Growth } from '../nature/moss';
import type { Bed } from '../nature/stone';
import { driftwood } from '../nature/wood';
import type { Population } from '../population';
import { Anthozoa, Facade, type Species } from './anthozoa';
import { Blades } from './blades';
import type { Settler, Swimmer } from '../ignota';
import { Neuston } from './neuston';
import { Rock, type Look } from './rock';
import { sward, type Sward } from './sward';
import type { Water } from './water';

/** One tank, written as data and as calls to the shared builders below. */
export interface Scape {
  id: string;
  name: string;
  kind: 'fresh' | 'sea' | 'ignota';
  water: Water;
  bed: Bed;
  floor?: Floor;
  lawn?: Lawn;
  people?: Population;
  /** Planted Ignota tanks glow with the light of one of the first three. */
  night?: Fresh;
  /** What a phone shows first is centred here, for a tank whose middle is open water. The loader has its own copy in `index.html`. */
  look?: number;
  build(kit: Kit): void;
}

export class Kit {
  readonly relief = new Relief();
  readonly group = new Group();
  readonly hard: BufferGeometry[] = [];
  readonly leaves: BufferGeometry[] = [];
  /** Rock with water under it. The ground map cannot hold it, so swimmers get it from the front. */
  private vault?: Facade;
  readonly settlers: Settler[] = [];
  readonly swimmers: Swimmer[] = [];
  private readonly layers: { focus(zoom: number, tier: Tier, eye?: Vector3): void; density?(tier: Tier): void }[] = [];
  readonly sea: boolean;
  constructor(readonly scape: Scape) { this.sea = scape.kind !== 'fresh' && !scape.night; }
  get bed() { return this.scape.bed; }
  /** The highest solid thing at a point of the floor. */
  height: Bed = (x, z) => max(this.scape.bed(x, z), this.relief.top(x, z));

  /** The name says what a tank is made of (tools/wall.mjs reads it). */
  private solid(mesh: Mesh, name: string) {
    mesh.name = name;
    this.group.add(mesh);
    this.hard.push(mesh.geometry);
    return mesh.geometry;
  }
  rock(look: Look, shape: (rock: Rock) => void, overhead = false, key = 4100) {
    const rock = new Rock(this.bed, key);
    shape(rock);
    const mesh = rock.mesh({ sea: this.sea, ...look }, this.relief, overhead);
    if (overhead) (this.vault ??= new Facade()).add(mesh.geometry);
    return this.solid(mesh, 'stone');
  }
  wood(own: NonNullable<Parameters<typeof driftwood>[1]>) {
    return this.solid(driftwood(this.relief, own), 'wood');
  }
  herbs(plant: (flora: Herbarium) => void) {
    const flora = new Herbarium();
    plant(flora);
    const mesh = flora.mesh();
    mesh.name = 'plants';
    this.group.add(mesh);
    this.leaves.push(mesh.geometry);
  }
  blades(plant: (blades: Blades) => void, key = 8800) {
    const blades = new Blades(this.height, key);
    plant(blades);
    const mesh = blades.mesh(this.sea);
    this.group.add(mesh);
    this.leaves.push(mesh.geometry);
  }
  /** Moss and liverwort creep over what was built before. */
  moss(on: { rock?: BufferGeometry; wood?: BufferGeometry }, growth: Growth) {
    const base = on.rock ?? on.wood!, { meshes, layers } = bryophytes(base, this.relief, on.wood, on.rock ? growth : { ...growth, liverwort: 0 });
    this.group.add(...(meshes as Object3D[]));
    this.layers.push(...layers);
  }
  /** The living floor. Ask for it when the stone it grows round stands. */
  sward(spec: Sward) {
    const carpet = sward(spec, this.bed, this.relief);
    if (!carpet.mesh.count) return;
    this.group.add(carpet.mesh, carpet.lens);
    this.layers.push(carpet);
    this.carpets.push(carpet);
  }
  private readonly carpets: { density(tier: Tier): void }[] = [];
  /** Life that rides the surface, half in the air. */
  surface(grow: (neuston: Neuston) => void) {
    const neuston = new Neuston();
    grow(neuston);
    const mesh = neuston.mesh();
    this.group.add(mesh);
    this.leaves.push(mesh.geometry);
  }
  private reef?: Record<'calices' | 'skin' | 'ribs' | 'fan', Colony>;
  /** Corals of the first reef. `at` turns one out of a wall or a ceiling. */
  coral(grow: (beds: { hard: Colony; soft: Colony; maze: Colony; branches: Colony }, form: typeof forms) => void, at?: { x: number; y: number; z: number; up: [number, number, number] }) {
    if (!this.reef) {
      this.group.add(polypLayer());
      this.reef = { calices: new Colony(), skin: new Colony(), ribs: new Colony(), fan: new Colony() };
    }
    settle(this.height);
    const beds = { hard: this.reef.calices, soft: this.reef.skin, maze: this.reef.ribs, branches: this.reef.fan };
    if (!at) return grow(beds, forms);
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...at.up).normalize());
    growAt(new Matrix4().compose(new Vector3(at.x, at.y, at.z), turn, new Vector3(1, 1, 1)), () => grow(beds, forms));
  }

  private seen?: Facade;
  /** The rock as the visitor sees it. Ask for it when all of it stands. */
  get facade() {
    if (!this.seen) for (const geo of ((this.seen = new Facade()), this.hard)) this.seen.add(geo);
    return this.seen;
  }
  /** Gorgonians, cup corals and soft corals of one species. */
  polyps(species: Species, key: number, grow: (colony: Anthozoa, rock: Facade) => void) {
    const colony = new Anthozoa(species, this.facade, key);
    grow(colony, this.facade);
    const flesh = colony.mesh();
    if (flesh) this.leaves.push(flesh);
    colony.group.name = 'coral';
    this.group.add(colony.group);
    this.layers.push(colony);
  }

  /** Light, lawn and floor come last: they read everything above them. The answer has the shape of `garden()`. */
  finish(more: BufferGeometry[] = []) {
    const { scape, relief, group } = this;
    for (const [surface, colony] of Object.entries(this.reef ?? {})) {
      const mesh = colony.mesh(surface as 'calices');
      if (!mesh.geometry.index!.count) continue;
      mesh.name = 'coral';
      group.add(mesh);
      this.leaves.push(mesh.geometry);
    }
    const gap = skylight([...this.hard, ...more], this.leaves);
    const plants = scape.lawn ? meadow('sanzon', scape.bed, relief, scape.lawn) : undefined;
    if (plants) {
      plants.group.name = 'plants';
      group.add(plants.group);
    }
    const sediment = ground('sanzon', scape.bed, relief, scape.floor ?? {});
    group.add(sediment.mesh);
    const low = relief.front(), high = this.vault?.front(), edge = high ? (x: number, y: number) => max(low(x, y), high(x, y)) : low;
    return {
      group, gap, bed: scape.bed, terrain: this.height, floor: sediment.surface, front: edge,
      quality: (tier: Tier) => {
        plants?.quality(tier);
        for (const c of this.carpets) c.density(tier);
      },
      focus: (zoom: number, tier: Tier, eye?: Vector3) => {
        plants?.focus(zoom, tier, eye);
        for (const l of this.layers) l.focus(zoom, tier, eye);
      },
    };
  }
}

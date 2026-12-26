import { cutout, sheetNode } from './cutout';
import {
  BackSide, Color, DirectionalLight, DoubleSide, HemisphereLight, Mesh, MeshBasicNodeMaterial, NeutralToneMapping, PCFShadowMap, PMREMGenerator,
  PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, SpotLight, Vector3, WebGPURenderer,
} from 'three/webgpu';
import { Fn, atan, cameraPosition, clamp, exp, float, max, mix, positionWorld, screenSize, screenUV, sin, smoothstep, sqrt, uniform, vec2, vec3 } from 'three/tsl';
import { sway } from '../motion/sway';
import { sRGBTransferEOTF, sRGBTransferOETF } from 'three/tsl';
import type { Palette } from '../creature/palette';
import { rehearse } from './rehearse';
import { lamps, softShadowFilter } from './softShadow';
import { aimBox, caustics, water } from './water';
import { throughLeaves } from './canopy';
import type { N } from '../tsl';
import { onLeave } from '../ui/travel';

/**
 * The stage: renderer, scene, camera and the studio.
 *
 * The studio is a photographer's macro set laid out for a camera on +Z, fixed in the world:
 * walking round the subject changes how it is lit and shadows stay where they are.
 *  - key: a soft box close above and to the left, a little in front. Close enough that its
 *    light falls off with the square of the distance across the subject: crowns glow, the
 *    lower parts sink into shade. Drawn as one spot light with a physical falloff; the box's
 *    size lives in its soft shadow (softShadow.ts) and in the environment, whose own copy of
 *    the box gives the broad satin highlights.
 *  - back light: behind, above, to the right; it rims the silhouettes and glows through thin
 *    flesh, and casts its own soft shadow (unshadowed it turns into a flat front fill).
 *  - environment: a graded grey cyclorama with the soft box, a cool front card and two rim
 *    strips, rendered once into a PMREM: the only fill in the pale studio.
 *  - dark studio: the key up and swung a little to the side, less environment, a thinner back
 *    light and a warm floor bounce from below.
 *  - pale studio in water: shallow, sunlit water (water.ts). The environment becomes the sea seen
 *    from two metres down: the bright window of sky overhead, a blue-cyan water column round
 *    it, dim blue below; the key carries slow caustic dapples. Land and the dark studio keep the
 *    cyclorama.
 * All distances are in units of the subject: s = reach / 2.2 (the size the rig was set for).
 */
const query = new URLSearchParams(location.search);

export const renderer = new WebGPURenderer({ antialias: false, forceWebGL: query.has('webgl'), powerPreference: 'high-performance' });
export const scene = new Scene();
// Another place takes over in the same page: one graphics context alive at a time.
onLeave(() => {
  const { device, gl } = renderer.backend as unknown as { device?: { destroy(): void }; gl?: WebGL2RenderingContext };
  renderer.onDeviceLost = () => {};
  const close = () => {
    device?.destroy();
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
  renderer.dispose().then(close, close);
});
export const camera = new PerspectiveCamera(10, 1, 1, 400);

/** Rig numbers, in the studio's frame (camera on +Z) and for a subject of radius 2.2. */
export const studio = {
  /** Illuminance of the key at the subject's centre. */
  keyLight: 5.5,
  /** Direction of the soft box from the subject, and its distance. */
  keyFrom: new Vector3(-4.5, 6.2, 3.2),
  keyDistance: 6,
  /** Half-size of the soft box: the width of its penumbrae. */
  keySize: 2.31,
  /** Cone half-angle of the key, radians, with a full penumbra. */
  keyAngle: 0.75,
  backLight: 2.5,
  backFrom: new Vector3(2.5, 3, -6),
  /** Tangent of the back light's angular radius: a large lamp far away. */
  backAngle: 0.3,
  environment: 0.4,
  /** Dark studio: gains of the key, of its side component, of the back light and of the
   * environment, and the floor bounce. */
  dark: { key: 1.25, side: 0.8, back: 1.15, environment: 0.55, floor: 1 },
  /** Widening of the penumbrae beyond the lamps' own size (search and widest), key and back. */
  keySoft: 1,
  backSoft: 1,
};

/** Light variants for the owner to compare live, behind ?luce (temporary: one will stay). */
const LIGHTS = {
  A: { environment: 0.4, keySize: 2.31, keySoft: 1, backSoft: 1, keyDistance: 6, keyLight: 5.5 },
  B: { environment: 0.22, keySize: 4.6, keySoft: 2.1, backSoft: 1.6, keyDistance: 6, keyLight: 5.5 },
  C: { environment: 0.22, keySize: 4.6, keySoft: 2.1, backSoft: 1.6, keyDistance: 3.6, keyLight: 6.2 },
} as const;
type LightName = keyof typeof LIGHTS;

function lightSwitch() {
  const names = Object.keys(LIGHTS) as LightName[];
  let current: LightName = names.includes(query.get('luce') as LightName) ? (query.get('luce') as LightName) : 'A';
  const button = document.createElement('button');
  button.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:50;width:56px;height:56px;border-radius:50%;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.45);color:#fff;font:600 24px system-ui;cursor:pointer;touch-action:manipulation';
  const apply = () => {
    Object.assign(studio, LIGHTS[current]);
    placeRig();
    button.textContent = current;
    const url = new URL(location.href);
    url.searchParams.set('luce', current);
    history.replaceState(null, '', url);
  };
  button.addEventListener('click', (e) => {
    e.stopPropagation();
    current = names[(names.indexOf(current) + 1) % names.length];
    apply();
  });
  button.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.appendChild(button);
  apply();
}

/** The key: the light of the picture. Its cone fades from the axis to its edge (a full
 * penumbra; exactly 1 leaves three's spot dark on this version, 0.98 is the same falloff). */
export const key = new SpotLight(0xfff4ea, 1, 0, studio.keyAngle, 0.98, 2);
/** The back light. */
export const rim = new DirectionalLight(0xffffff, studio.backLight);
/** What the floor gives back in the dark studio: nothing from above, a warm grey from below.
 * One term of the ambient light, not a turn of the light loop: it stays in the scene at 0 in
 * the pale studio. */
export const fill = new HemisphereLight(0x000000, 0xd8d0c4, 0);

/** 1 in the dark studio (the print uses it). */
export const studioDark = uniform(0);

const backdrop = { centre: uniform(new Color()), edge: uniform(new Color()), x: uniform(0.1) };
const subject = { reach: 2.2, night: false, cover: 1.12, turn: 0, manner: 'solid' as Manner };

/**
 * How a subject wants to be lit in water. `solid` flesh takes a large soft key and a rim that parts it
 * from dark water. `glass` (bells, veils, wings, siphons) shows its form by what comes through it: less
 * light on the face, more from behind, and a key further to the side.
 */
export type Manner = 'solid' | 'glass';
const MANNERS: Record<Manner, { key: number; back: number; side: number }> = {
  solid: { key: 1, back: 1.2, side: 1 },
  glass: { key: 0.78, back: 1.35, side: 1.35 },
};

/**
 * Lights a new subject. `turn` is how far round it the photographer went to find its face (radians from the
 * usual place): the lamps stand on the same bracket and go along, then stay where they are.
 */
export function lightSubject(manner: Manner, turn: number) {
  if (subject.manner === manner && subject.turn === turn) return;
  Object.assign(subject, { manner, turn });
  placeRig();
}
const UP = new Vector3(0, 1, 0);

export async function initStage(container: HTMLElement) {
  await renderer.init();
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  container.appendChild(renderer.domElement);

  key.castShadow = true;
  key.shadow.bias = -0.0002;
  // Below 0.1 the key light shades its own surface in fine diagonal bands at macro range.
  key.shadow.normalBias = 0.1;
  (key.shadow as unknown as { filterNode: unknown }).filterNode = softShadowFilter.key;
  rim.castShadow = true;
  rim.shadow.bias = -0.0004;
  rim.shadow.normalBias = 0.04;
  (rim.shadow as unknown as { filterNode: unknown }).filterNode = softShadowFilter.back;
  scene.add(key, key.target, rim, rim.target, fill);

  // One target, re-rendered when the studio turns between cyclorama and water: the texture the
  // materials sample never changes, so the switch compiles nothing.
  pmrem = new PMREMGenerator(renderer);
  envKind = 'studio';
  // It has a target at once. The light arrives in it while the first subject is built.
  lighting = rehearse(light).finally(() => (lighting = undefined));
  scene.environment = envTarget!.texture;
  // The sun's light through a moving surface (a gain of 1 out of pale water), or through leaves on land.
  (key as unknown as { colorNode: N }).colorNode = Fn(() => caustics().mul(throughLeaves()));

  aquaticBackdrop = cutout ? sheetNode(paperNode()) : paperNode();
  scene.backgroundNode = habitat === 'terrestrial' && landBackdrop ? landBackdrop : aquaticBackdrop;
  placeRig();
  if (query.has('luce')) lightSwitch();
  // Tuning by hand behind ?debug.
  if (query.has('debug')) Object.assign(window, { __studio: { key, rim, fill, scene, studio, placeRig, lamps, setHabitat, paperNode } });
}

/**
 * The backdrop: a paper lit from above by the soft box, brightest near the top on the key's
 * side and falling off in a wide, slightly egg-shaped cone. It is the gradient between two
 * circles that a painter would draw: a small bright one just under the top edge and a large
 * one centred lower, whose rim is the edge colour, laid over a square stretched to the frame.
 * Colours are mixed in display values (as on paper), then turned back to linear light.
 * What stands far off in the water fades into it (reefRock.ts).
 */
export function paperNode(): N {
  // In units of the square (512 a side), y down from the top.
  const p = (screenUV as N).mul(512);
  // Small circle (centre, radius) and how both grow out to the large one: (0, 90) and 550.
  const c0 = vec2(backdrop.x.mul(512), 30), r0 = 10, rise = 90, dr = 550;
  const q = p.sub(c0);
  // |q - t (0, rise)| = r0 + t dr: the largest t solves a quadratic.
  const a = float(rise * rise - dr * dr);
  const b = q.y.mul(rise).add(r0 * dr).mul(-2);
  const c = q.dot(q).sub(r0 * r0);
  const disc = max(b.mul(b).sub(a.mul(c).mul(4)), 0);
  const t = clamp(b.negate().sub(sqrt(disc)).div(a.mul(2)), 0, 1);
  const centre = (sRGBTransferOETF as N)((vec3 as N)(backdrop.centre)), edge = (sRGBTransferOETF as N)((vec3 as N)(backdrop.edge));
  // Broad blue water column. The overhead return decays with depth, without
  // baking discs or grain into the water behind the animal.
  const print = (sRGBTransferEOTF as N)(mix(centre, edge, t));
  const depth = float(1).sub((screenUV as N).y);
  const shaft = float(1).sub(smoothstep(0.02, 0.63, q.x.sub(q.y.mul(0.24)).abs().div(512)));
  const glow = vec3(0.0018,0.009,0.022).mul(studioDark).mul(depth.pow(2.4)).mul(shaft.mul(0.7).add(0.3));
  return column(print.add(glow));
}

/**
 * Depth in the water behind the animal, all of it wider than the lens would blur: the surface seen from
 * below, a sheet that runs away overhead and lets the sky through where its swells face it; slanting beams
 * that come down from it, fans of one point above the frame, that wander and swell over many seconds; the
 * pool of light the lamps leave round the animal, which lifts its dark side off the ground; and the
 * blue that comes back from below, so the far corner is deep and not empty. The beams turn with the
 * camera (whole turns only, so nothing jumps behind the animal).
 */
function column(paper: N): N {
  const at = screenUV as N, ratio = (screenSize as N).x.div((screenSize as N).y), t = sway.time as N;
  const x = at.x.sub(0.5).mul(ratio), y = at.y;
  const turn = atan((cameraPosition as N).x, (cameraPosition as N).z) as N;
  const ray = x.add(0.62).div(y.add(0.55)) as N;
  const beams = sin(ray.mul(7.3).add(t.mul(0.05)).add(turn)).mul(0.5)
    .add(sin(ray.mul(12.7).sub(t.mul(0.037)).add(turn.mul(2)).add(1.9)).mul(0.32))
    .add(sin(ray.mul(21.1).add(t.mul(0.061)).sub(turn).add(4.1)).mul(0.18)) as N;
  const breath = sin(t.mul(0.11)).mul(0.5).add(sin(t.mul(0.067).add(2)).mul(0.5)) as N;
  const beam = smoothstep(-0.25, 1, beams).mul(exp(y.mul(-1.35))).mul(breath.mul(0.18).add(1));
  // The surface: `far` is how far away the sheet is at this height, and the swells crowd together with it. A tall
  // window is narrow, so its swells are finer. Of the whole sheet only the part under the open sky is bright.
  const fine = mix(float(2.3), float(1.15), smoothstep(0.6, 1.4, ratio)) as N;
  const far = float(1).div(y.mul(1.5).add(0.13)) as N, u = x.sub(0.1).mul(far).mul(fine) as N, v = far.mul(1.35).mul(fine.mul(0.5).add(0.5)) as N;
  const swell = sin(u.mul(1.5).add(t.mul(0.31)).add(sin(v.mul(1.9).sub(t.mul(0.23))).mul(1.5)))
    .add(sin(v.mul(2.6).add(t.mul(0.27)).add(sin(u.mul(1.2).add(t.mul(0.19))).mul(1.7))))
    .add(sin(u.mul(2.9).sub(v.mul(1.1)).add(t.mul(0.36))).mul(0.55)).add(sin(u.mul(5.3).add(v.mul(2.2)).sub(t.mul(0.4))).mul(0.4)) as N;
  const sky = exp(x.sub(0.08).mul(x.sub(0.08)).mul(-1.5).sub(y.mul(7.5))) as N;
  const sheet = sky.mul(smoothstep(-0.6, 2.2, swell).mul(1.5).add(0.3)) as N;
  // Set to the side away from the key: the shaded flank stands against the lighter water and the lit one
  // against the darker, so the outline reads all the way round without any line drawn on it.
  const px = x.sub(0.17), py = y.sub(0.56);
  const pool = exp(px.mul(px).add(py.mul(py).mul(1.6)).mul(-3.4)) as N;
  const light = (vec3 as N)(backdrop.centre) as N;
  const dark = paper.mul(mix(vec3(1), vec3(0.5, 0.62, 0.78), smoothstep(0.35, 1.1, y)))
    .add(light.mul(beam.mul(0.95).add(pool.mul(0.36)))).add(light.mul(vec3(0.45, 0.8, 1.1)).mul(smoothstep(0.2, 1.1, y).mul(0.05).add(0.045)))
    .add(light.mul(vec3(2.33, 4.19, 4.65)).add(vec3(0.02, 0.055, 0.075)).mul(sheet)) as N;
  // By day the beams take light as much as they give it, and the water deepens and turns bluer below.
  const day = paper.mul(beam.sub(0.2).mul(0.5).add(1)).mul(mix(vec3(0.86, 1.02, 1.08), vec3(0.16, 0.36, 0.5), smoothstep(0.05, 1.05, y)))
    .add(vec3(0.5, 0.69, 0.72).mul(sheet)) as N;
  return mix(day, dark, studioDark);
}

/**
 * The studio as reflections and fill see it: a cyclorama graded from a dark floor to a light
 * grey top, the key's soft box (large and near: one broad, soft highlight that turns with the
 * form), a dim cool card in front and two strips behind for the rims.
 */
function studioScene(): Scene {
  const room = new Scene();
  const walls = new Color(0.85, 0.86, 0.88);
  const dome = new MeshBasicNodeMaterial({ side: BackSide });
  dome.colorNode = vec3(walls.r, walls.g, walls.b).mul(smoothstep(-0.6, 0.8, (positionWorld as N).y.div(20)).mul(0.55).add(0.12));
  room.add(new Mesh(new SphereGeometry(20, 48, 24), dome));
  const panel = (w: number, h: number, level: number, at: [number, number, number], tint: number) => {
    const m = new MeshBasicNodeMaterial({ side: DoubleSide });
    m.color = new Color(tint).multiplyScalar(level);
    const mesh = new Mesh(new PlaneGeometry(w, h), m);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(14, 10, 5, [-4, 11, 6], 0xfff3e6);
  panel(16, 6, 0.9, [2, 1, 14], 0xf4f6ff);
  panel(3, 14, 2, [7, 4, -10], 0xffffff);
  panel(3, 14, 1.2, [-8, 3, -9], 0xffffff);
  return room;
}

/**
 * The sea as reflections and fill see it from about two metres down in clear, sunlit water.
 * Overhead, Snell's window: the whole sky squeezed into a cone of 48.6 degrees half-angle, warm
 * white, with a soft halo of forward-scattered light round its edge. Outside it the water
 * column: blue-cyan at the horizon (the colour of the backdrop), darker and bluer downward (red
 * is lost on the longer, scattered paths), a dim blue-grey floor glow below. No panels, no rim
 * strips: in water nothing else is bright enough to mirror. Linear radiances, chosen so the
 * fill carries about what the cyclorama did, but from above and tinted by the water.
 */
function waterScene(): Scene {
  const room = new Scene();
  const dome = new MeshBasicNodeMaterial({ side: BackSide });
  const y = (positionWorld as N).normalize().y;
  // Sea from deep below to the horizon, linear: oklch(0.56, 0.035, 234) and (0.8, 0.05, 224).
  const deep = vec3(0.022, 0.05, 0.075), horizon = vec3(0.2, 0.33, 0.4);
  const sea = mix(deep, horizon, smoothstep(-0.9, 0.1, y));
  const halo = vec3(0.55, 0.68, 0.72).mul(smoothstep(0.25, 0.64, y));
  const sky = vec3(1.9, 1.85, 1.75).mul(smoothstep(0.6, 0.7, y));
  dome.colorNode = max(max(sea, halo), sky);
  room.add(new Mesh(new SphereGeometry(20, 64, 32), dome));
  return room;
}

let pmrem: PMREMGenerator | null = null;
let envTarget: ReturnType<PMREMGenerator['fromScene']> | null = null;
let envKind: 'studio' | 'water' = 'studio';
// The light cards never change. Reuse their meshes and materials whenever
// the next specimen switches between the two environments.
const studioRoom = studioScene();
let waterRoom: Scene | undefined;

/** Renders the environment the studio needs into the same target, when it changes. */
function setEnvironment(kind: 'studio' | 'water') {
  if (!pmrem || !envTarget || kind === envKind) return;
  envKind = kind;
  if (!lighting) light();
}

let lighting: Promise<void> | undefined;
/** Once the first environment is in place. */
export const stageLit = () => lighting;

function light() {
  envTarget = pmrem!.fromScene(envKind === 'water' ? (waterRoom ??= waterScene()) : studioRoom, 0.02, 0.1, 100, { renderTarget: envTarget });
}

let spareRoom: ReturnType<PMREMGenerator['fromScene']> | null = null;
/** Lights the room that is not in use, for its shaders: from pale water to a dark studio, or to the land, and back. */
export function tryRoom() {
  const other = envKind === 'water' ? studioRoom : (waterRoom ??= waterScene());
  spareRoom = pmrem!.fromScene(other, 0.02, 0.1, 100, { renderTarget: spareRoom });
}
/** The rooms have shaders of their own, and nothing else of a trial is worth keeping. */
export function leaveRoom() { spareRoom?.dispose(); spareRoom = null; }

/** What closes the scene in water. */
export const waterBackdrop = () => aquaticBackdrop;

/** True when the renderer runs on WebGPU, false on the WebGL2 fallback. */
export const isWebGPU = () => (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;

const AIM = new Vector3();
let basePower = 0;

/** A passing shadow over the eye and the surrounding tissue. */
export function setKeyTransmission(transmission: number) {
  key.intensity = basePower * transmission;
}

/** Puts the lights round a subject of the current size, and fits their shadows to it. */
function placeRig() {
  const s = subject.reach / 2.2;
  const dark = subject.night ? studio.dark : null;
  const sea = habitat === 'aquatic', manner = MANNERS[sea ? subject.manner : 'solid'], turn = sea ? subject.turn : 0;
  const from = AIM.copy(studio.keyFrom);
  if (dark) from.x *= dark.side;
  if (sea) from.x *= manner.side;
  from.applyAxisAngle(UP, turn);
  const distance = studio.keyDistance * s;
  key.position.copy(from).setLength(distance);
  key.target.position.set(0, 0, 0);
  // Same illuminance at the centre whatever the distance: the falloff is what changes.
  const shallow = !dark && sea;
  basePower = studio.keyLight * (sea ? manner.key : 1) * (dark ? dark.key : 1) * (shallow ? water.key : 1) * distance * distance;
  setKeyTransmission(1);
  key.angle = studio.keyAngle;
  rim.position.copy(studio.backFrom).applyAxisAngle(UP, turn).setLength(8 * s + subject.reach);
  rim.target.position.set(0, 0, 0);
  rim.intensity = studio.backLight * (sea ? manner.back : 1) * (dark ? dark.back : 1);
  // The soft box in the reflections stands where the key stands, and in the eyes too.
  aimBox(AQUATIC_RIG.keyFrom, turn);
  scene.environmentRotation.set(0, turn, 0);
  fill.intensity = dark ? dark.floor : 0;
  scene.environmentIntensity = studio.environment * (dark ? dark.environment : 1);
  water.shallow.value = shallow ? 1 : 0;
  water.cell.value = subject.reach * 1.6;
  setEnvironment(shallow ? 'water' : 'studio');
  softShadowFilter.setLamps(studio.keySize * 1.2 * s, studio.backAngle, s, studio.keySoft, studio.backSoft);
  fitFrusta();
}

/** Each lamp's shadow camera just holds the subject (a sphere round it, room left for the bob
 * and the sway): no texel is spent outside it. */
function fitFrusta() {
  const r = subject.reach * subject.cover;
  const d = key.position.length();
  const half = r / Math.sqrt(Math.max(d * d - r * r, 1e-3));
  const fov = Math.min(2 * Math.atan(half), (2 * 72 * Math.PI) / 180);
  key.shadow.focus = fov / (2 * key.angle);
  const kc = key.shadow.camera as PerspectiveCamera;
  kc.near = Math.max(0.05, d - r);
  kc.far = d + r;
  kc.updateProjectionMatrix();
  const rc = rim.shadow.camera;
  const dr = rim.position.length();
  rc.left = rc.bottom = -r;
  rc.right = rc.top = r;
  rc.near = Math.max(0.05, dr - r);
  rc.far = dr + r;
  rc.updateProjectionMatrix();
  softShadowFilter.setFrusta(kc.near, kc.far, Math.tan(fov / 2), rc.near, rc.far, r);
}

/** Fits the rig to a subject of radius `reach`; the key's shadow gets `size` texels a side, the
 * back light's half (it is seen only at the rims and through thin parts). */
export function fitShadow(reach: number, size: number) {
  subject.reach = reach;
  for (const [light, texels] of [[key, size], [rim, Math.max(512, size / 2)]] as const) {
    if (light.shadow.mapSize.x !== texels) {
      light.shadow.mapSize.set(texels, texels);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
  }
  softShadowFilter.setSizes(size, Math.max(512, size / 2));
  placeRig();
}

// ----- habitat ----------------------------------------------------------------------------
// Water is the paper studio above. Land brings its own rig numbers and backdrop (render/land.ts,
// passed in so this file never imports it) and a ground under the subject that must catch the
// contact shadow: the shadow frusta then hold a sphere `cover` times the subject's reach.

export type Habitat = 'aquatic' | 'terrestrial';
type Rig = typeof studio;
const AQUATIC_RIG: Rig = { ...studio, keyFrom: studio.keyFrom.clone(), backFrom: studio.backFrom.clone(), dark: { ...studio.dark } };
let habitat: Habitat = 'aquatic';
let aquaticBackdrop: N | null = null;
let landBackdrop: N | null = null;

const applyRig = (rig: Partial<Rig>) => {
  const { keyFrom, backFrom, dark, ...plain } = rig;
  Object.assign(studio, plain);
  if (keyFrom) studio.keyFrom.copy(keyFrom);
  if (backFrom) studio.backFrom.copy(backFrom);
  if (dark) Object.assign(studio.dark, dark);
};

/** Switches the studio between water and land. Call it before or after initStage. `land.rig`
 * holds only the values that differ from water; `cover` (default 2.5) is the radius, in
 * subject reaches, the shadows must hold so the ground under the subject is covered. */
export function setHabitat(kind: Habitat, land?: { rig: Partial<Rig>; backdrop: N; cover?: number }) {
  habitat = kind;
  applyRig(AQUATIC_RIG);
  if (kind === 'terrestrial' && land) {
    applyRig(land.rig);
    landBackdrop = land.backdrop;
    subject.cover = land.cover ?? 2.5;
  } else subject.cover = 1.12;
  if (aquaticBackdrop) scene.backgroundNode = kind === 'terrestrial' && landBackdrop ? landBackdrop : aquaticBackdrop;
  placeRig();
}

/** How much room round a subject in water the shadows must hold, in reaches: more where it stands on something. */
export function coverShadow(cover = 1.12) {
  if (habitat !== 'aquatic' || subject.cover === cover) return;
  subject.cover = cover;
  placeRig();
}

export function setStudio(palette: Palette) {
  backdrop.centre.value.copy(palette.backdrop);
  backdrop.edge.value.copy(palette.backdropEdge);
  subject.night = palette.night;
  studioDark.value = palette.night ? 1 : 0;
  placeRig();
}

import { Color, CustomBlending, InstancedBufferAttribute, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Scene, Vector3, ZeroFactor } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, dot, exp, float, length, max, min, mix, mod, positionGeometry,
  pow, screenSize, screenUV, sin, smoothstep, sqrt, step, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { N } from '../tsl';
import { caustics } from './water';
import { key, rim, studio } from './stage';

/**
 * Marine snow, as a macro lens sees it: a fine haze of dust, some flecks, now and then a
 * flake, all faint. A speck in focus is a tiny oblong fleck that turns as it sinks and catches
 * the light; out of focus it opens into a soft round glow, its light spread over the disc but
 * not all of it lost, so the far ones still give the water depth. None float among the coat or
 * between the lens and the animal, where they would read as dirt on it. On a dark backdrop
 * they add light; on a pale one they are a shade of the backdrop laid over it, a few lighter,
 * one in four darker.
 *
 * Drawn over the finished picture, each working out its own circle of confusion: a gather
 * cannot spread a point smaller than a pixel.
 */
const MAX_MOTES = 1200;

/**
 * The water's own slow stir: five plane shear waves, each moving the water across its own
 * direction of travel (c . k = 0), so the field is divergence-free: neighbours drift together
 * and part slowly, and the motes never bunch up or thin out (Bridson et al. 2007 reach the same
 * property with curl noise; a sum of transverse sines gets it exactly and needs no texture).
 * Wavelengths 1.5 to 4 and speeds 0.02 to 0.055 per second in units of the animal's scale, so
 * each wave stays gentle (A k about 0.1) and the speed, not the cap, sets its size.
 */
const STIR = (() => {
  let state = 9173;
  const next = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
  const waves: { k: Vector3; c: Vector3; w: number; phase: number }[] = [];
  for (let i = 0; i < 5; i++) {
    // Directions on a golden spiral with a little jitter: no two waves alike.
    const y = 1 - (2 * (i + 0.5)) / 5 + (next() - 0.5) * 0.2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y)), turn = i * 2.39996 + next() * 0.4;
    const dir = new Vector3(Math.cos(turn) * ring, y, Math.sin(turn) * ring).normalize();
    const side = new Vector3(next() - 0.5, next() - 0.5, next() - 0.5).cross(dir).normalize();
    const wavelength = 1.5 + next() * 2.5;
    const k = 6.2831853 / wavelength;
    const w = 6.2831853 / (5 + next() * 15);
    // Amplitude from a speed of 0.02 to 0.055 per second, kept gentle: A k < 0.3.
    const amplitude = Math.min((0.02 + next() * 0.035) / w, 0.3 / k);
    waves.push({ k: dir.multiplyScalar(k), c: side.multiplyScalar(amplitude), w, phase: next() * 6.2831853 });
  }
  return waves;
})();

interface MoteInputs {
  sceneDepth: N;
  distanceFromDepth: (depth: N) => N;
  cocRadius: (distance: N) => N;
}

export function buildMotes(inputs: MoteInputs) {
  // Live references follow changes of light rig, including the land stage.
  const source = uniform(key.position);
  const back = uniform(rim.position);
  const uniforms = {
    /** Size of the box of water (full extents), and how far the water has carried it. */
    box: uniform(new Vector3(20, 14, 24)),
    drift: uniform(new Vector3()),
    time: uniform(0),
    /** Radius of the animal: the water parts around it. */
    reach: uniform(2),
    /** Where the animal is, and how fast it moves (world units per second). */
    centre: uniform(new Vector3()),
    surge: uniform(new Vector3()),
    /** Largest disc, pixels. */
    maxBlur: uniform(30),
    /** Backdrop colour, and 1 when it is pale. */
    backdrop: uniform(new Color(0.05, 0.05, 0.05)),
    pale: uniform(0),
    /** Overall strength. */
    level: uniform(1),
    deep: uniform(0),
  };

  // A fixed scatter with its own small generator: same motes every visit.
  let state = 7;
  const next = () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
  const home = new Float32Array(MAX_MOTES * 3), rand = new Float32Array(MAX_MOTES * 4);
  for (let i = 0; i < MAX_MOTES; i++) {
    home.set([next(), next(), next()], i * 3);
    rand.set([next(), next(), next(), next()], i * 4);
  }
  const geometry = new PlaneGeometry(2, 2);
  geometry.setAttribute('home', new InstancedBufferAttribute(home, 3));
  geometry.setAttribute('rand', new InstancedBufferAttribute(rand, 4));

  const homeA = attribute('home', 'vec3') as N;
  const r = attribute('rand', 'vec4') as N;
  const corner = (positionGeometry as N).xy;
  const vPx = varying(vec2(0), 'vPx') as N;
  const vShape = varying(vec4(0), 'vShape') as N; // disc radius, feather, aspect, rotation (px)
  const vLook = varying(vec3(0), 'vLook') as N; // strength, tone, darker one
  const vZ = varying(float(0), 'vZ') as N;

  const material = new MeshBasicNodeMaterial();
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;
  // Premultiplied over: colour adds, and alpha keeps what the motes leave of the picture
  // behind them (cleared to 1, times 1 - a for each). On dark water a is 0 and they only add
  // light; on a pale one a darker fleck really covers it (pipeline: scene * alpha + colour).
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  material.vertexNode = Fn(() => {
    const box = uniforms.box as N;
    const scale = (uniforms.reach as N).div(2.2);
    // A continuous truncated power law, density proportional to radius^-3.
    // Radii in world units at unit scale, smoothly grading from dust to sinking flake.
    const small = 0.0075, large = 0.09;
    const radius = float(small).div(sqrt(float(1).sub(r.x.mul(1 - (small / large) ** 2))));
    const flake = smoothstep(0.023, 0.045, radius);
    // Sparse luminous aggregates behind the animal. They share the water
    // velocity and lens focus of the fine particles.
    const aggregate = smoothstep(.89,1,r.w).mul(uniforms.deep.mul(.5).add(.5));
    const size = radius.mul(scale).mul(aggregate.mul(1.5).add(1));
    const t = uniforms.time as N;
    const ph = r.y.mul(6.2831853);
    // Carried by the stream, sinking by size (a flake falls, dust hangs: about the square root
    // of its size, between Stokes and the aggregate laws), then stirred by the water's slow waves.
    const start = homeA.mul(box);
    const fall = sqrt(size.div(scale.mul(0.06))).mul(0.045).mul(scale);
    const carried = (mod as N)(start.add(uniforms.drift as N).add((vec3 as N)(0, fall.mul(t).negate(), 0)), box).sub(box.mul(0.5));
    // Each wave is a shear (c . k = 0, unit Jacobian); applied one after another on the
    // position the last left, the whole stir keeps volume exactly, not only to first order.
    let stirred = carried;
    for (const wave of STIR) {
      const k = vec3(wave.k.x, wave.k.y, wave.k.z).div(scale);
      stirred = stirred.add(vec3(wave.c.x, wave.c.y, wave.c.z).mul(scale).mul(sin(dot(k, stirred).sub(t.mul(wave.w)).add(wave.phase))));
    }
    // A flake rocks like a falling leaf, a small circle of its own.
    const rock = t.mul(r.z.mul(1.6).add(1.5)).add(ph);
    const flutter = (vec3 as N)(cos(rock), 0, sin(rock)).mul(size.mul(1.2)).mul(flake);
    const p0 = stirred.add(flutter);
    // Fade at the faces of the box instead of popping when they wrap (measured where the wrap is).
    const edge = box.mul(0.5).sub(abs(carried)).div(scale.mul(0.8));
    let keep = clamp(min(edge.x, min(edge.y, edge.z)), 0, 1) as N;
    // The animal displaces the water: every mote moves out so the volume it fills is kept
    // (r' cubed = r cubed + R cubed), and a surge pushes the near ones ahead of it as a
    // sphere pushes a still fluid (the dipole of potential flow, over about 0.7 s), fading as
    // 1 / r cubed. None is ever let back inside.
    const centre = uniforms.centre as N;
    const R = uniforms.reach.mul(1.2);
    const q = p0.sub(centre);
    const r0 = max(length(q), 0.0001);
    const n = q.div(r0);
    const r1 = pow(r0.mul(r0).mul(r0).add(R.mul(R).mul(R)), 1 / 3);
    const surge = uniforms.surge as N;
    const dipole = n.mul(dot(surge, n).mul(3)).sub(surge).mul(R.mul(R).mul(R).div(r1.mul(r1).mul(r1).mul(2))).mul(0.7);
    const q2 = n.mul(r1).add(dipole);
    const r2 = max(length(q2), 0.0001);
    const p = centre.add(q2.mul(max(r2, R).div(r2)));
    // A thin fade at the wall hides its rim.
    keep = keep.mul(smoothstep(R, R.mul(1.1), r2));
    const view = (cameraViewMatrix as N).mul(vec4(p, 1));
    const z = view.z.negate();
    // None in the cone between the lens and the animal: they would sit on it like dust.
    const towards = (cameraViewMatrix as N).mul(vec4(centre, 1)).xyz;
    const range = max(towards.z.negate(), 0.001);
    const lateral = length(view.xy.sub(towards.xy.mul(max(z, 0).div(range))));
    const inFront = smoothstep(0, scale.mul(0.7), lateral.sub(uniforms.reach.mul(1.2).mul(max(z, 0)).div(range)));
    keep = keep.mul(mix(float(1), inFront, step(z, range))).mul(smoothstep(scale.mul(0.3), scale.mul(1.2), z));

    const pxPerUnit = (cameraProjectionMatrix as N)[1][1].mul((screenSize as N).y.mul(0.5)).div(max(z, 0.001));
    const own = size.mul(pxPerUnit);
    const drawn = max(own, 0.7);
    // Each has its own widest disc, so out of focus they still differ in size.
    const distant = smoothstep(range,range.add(scale.mul(3)),z).mul(uniforms.deep.mul(.3).add(.7));
    const coc = clamp(abs(inputs.cocRadius(max(z, 0.05))).mul(distant.mul(2.6).add(1)),
      0, uniforms.maxBlur.mul(r.z.mul(0.4).add(0.12).add(distant.mul(.24))));
    const disc = sqrt(drawn.mul(drawn).add(coc.mul(coc)));
    const sharp = drawn.mul(drawn).div(disc.mul(disc));
    // Light shared over the disc, but not strictly, or every defocused one would vanish.
    let strength = own.mul(own).div(drawn.mul(drawn)).mul(pow(sharp, 0.75)) as N;
    // A flake tumbles as it sinks and catches the light now and then.
    const turn = t.mul(r.y.mul(0.9).add(0.25)).add(r.x.mul(6.2831853));
    const sight = (cameraPosition as N).sub(p).normalize();
    const light = (source as N).sub(p).normalize();
    const cone = smoothstep(Math.cos(studio.keyAngle), 1, dot(light, (source as N).normalize()));
    // Henyey-Greenstein relative to side scattering. Compress the forward peak for display.
    const hg = (toward: N) => pow(float(1.3025).div(dot(toward, sight).mul(1.1).add(1.3025)), 1.5);
    const scatter = hg(light).mul(caustics(p)).mul(cone).mul(0.62)
      .add(hg((back as N).normalize()).mul(0.135)).add(0.22);
    const normal = vec3(sin(rock).mul(cos(turn)), cos(rock), sin(rock).mul(sin(turn)));
    const half = light.add(sight);
    const spec = abs(dot(normal, half)).div(max(length(half), 1e-4));
    const glint = pow(spec, 72).mul(flake).mul(cone).mul(3.5);
    strength = strength.mul(min(scatter, 2.4).add(glint)).mul(r.z.mul(0.6).add(0.4))
      .mul(mix(float(1), float(0.6), flake));

    const feather = max(float(1.1), drawn.mul(0.6).add(coc.mul(0.22)));
    const pad = disc.add(feather).add(1);
    // Sharp: an oblong fleck; defocused: round as the lens's disc.
    const aspect = mix(mix(float(0.4), float(1), r.w.mul(r.w)), float(1), float(1).sub(sharp));
    vShape.assign((vec4 as N)(disc, feather, aspect, turn.mul(0.35).add(ph)));
    vLook.assign(vec3(strength.mul(keep).mul(uniforms.level), r.y, step(0.74, r.x.mul(7.31).add(r.z).fract())));
    vPx.assign(corner.mul(pad));
    vZ.assign(z);
    const clip = (cameraProjectionMatrix as N).mul(view);
    const shift = corner.mul(pad).mul(2).div(screenSize as N).mul(clip.w);
    // Hidden ones are pushed out of the frame.
    return mix(vec4(2, 2, 2, 1), vec4(clip.xy.add(shift), clip.zw), step(0.002, keep));
  })();

  const alpha = Fn(() => {
    const c = cos(vShape.w), s = sin(vShape.w);
    const q = (vec2 as N)(c.mul(vPx.x).add(s.mul(vPx.y)), c.mul(vPx.y).sub(s.mul(vPx.x)).div(vShape.z));
    const d = length(q);
    let a = float(1).sub(smoothstep(vShape.x.sub(vShape.y), vShape.x.add(vShape.y), d)) as N;
    // Denser at the heart: a soft glow, not a cut-out.
    a = a.mul(exp(d.mul(d).mul(-2.5).div(vShape.x.mul(vShape.x))).mul(0.28).add(0.72));
    const surface = inputs.distanceFromDepth(inputs.sceneDepth.sample(screenUV).r);
    return min(a.mul(smoothstep(0, 0.25, surface.sub(vZ))).mul(vLook.x), 1);
  })();

  // Slightly warm to slightly cool, never coloured.
  const tone = mix(vec3(1, 0.95, 0.86), vec3(0.9, 0.96, 1), vLook.y);
  const bg = uniforms.backdrop as N, pale = uniforms.pale as N;
  const tint = mix(tone, vec3(.24,.62,1), uniforms.deep.mul(.77));
  const lit = (mix as N)(tint.mul(0.62), mix(bg, vec3(1.3), 0.8).mul(tone), pale);
  const colour = (mix as N)(lit, bg.mul(0.84), pale.mul(vLook.z));
  const a = alpha.mul(mix(float(1), float(0.9), pale));
  material.colorNode = colour.mul(a);
  // Lit motes scatter light towards the lens: they only add. Dark detritus on pale water hides
  // what is behind it: it covers.
  material.opacityNode = a.mul(pale).mul(vLook.z);

  const mesh = new Mesh(geometry, material);
  mesh.count = MAX_MOTES;
  mesh.frustumCulled = false;
  const scene = new Scene();
  // Cleared to opaque black whatever the renderer's own clear alpha: alpha starts at 1 (all of
  // the picture shows) and each mote takes its share.
  scene.background = new Color(0, 0, 0);
  scene.add(mesh);

  return {
    scene,
    uniforms,
    /** Draws the first `count` motes. */
    setCount(count: number) {
      mesh.count = Math.max(0, Math.min(MAX_MOTES, Math.round(count)));
      mesh.visible = mesh.count > 0;
    },
    /** Motes read against the backdrop: light on a dark one, a shade of it on a pale one. */
    tint(backdrop: Color) {
      uniforms.backdrop.value.copy(backdrop);
      uniforms.pale.value = backdrop.r + backdrop.g + backdrop.b < 0.6 ? 0 : 1;
    },
  };
}

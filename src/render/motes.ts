import { Color, CustomBlending, InstancedBufferAttribute, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Scene, Vector3, ZeroFactor } from 'three/webgpu';
import {
  Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, exp, float, length, max, min, mix, mod, positionGeometry,
  pow, screenSize, screenUV, sin, smoothstep, sqrt, step, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { N } from '../tsl';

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

interface MoteInputs {
  sceneDepth: N;
  distanceFromDepth: (depth: N) => N;
  cocRadius: (distance: N) => N;
}

export function buildMotes(inputs: MoteInputs) {
  const uniforms = {
    /** Size of the box of water (full extents), and how far the water has carried it. */
    box: uniform(new Vector3(20, 14, 24)),
    drift: uniform(new Vector3()),
    time: uniform(0),
    /** Radius of the animal: none float inside it. */
    reach: uniform(2),
    /** Largest disc, pixels. */
    maxBlur: uniform(30),
    /** Backdrop colour, and 1 when it is pale. */
    backdrop: uniform(new Color(0.05, 0.05, 0.05)),
    pale: uniform(0),
    /** Overall strength. */
    level: uniform(1),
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
  // Premultiplied: dark water adds light, a pale one is covered.
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneFactor;

  material.vertexNode = Fn(() => {
    const box = uniforms.box as N;
    const scale = (uniforms.reach as N).div(2.2);
    // Sizes: dust by the hundred, flecks, and one flake in twenty.
    const flake = step(0.955, r.w);
    const size = mix(pow(r.x, 4).mul(0.034).add(0.008), r.x.mul(0.045).add(0.035), flake).mul(scale);
    // Slow eddies, each mote on its own loop, the small ones livelier.
    const t = uniforms.time as N;
    const ph = r.y.mul(6.2831853), sp = r.z.mul(0.32).add(0.18);
    const eddy = (vec3 as N)(
      sin(t.mul(sp).add(ph)).add(sin(t.mul(sp).mul(2.3).add(ph.mul(3.1))).mul(0.5)),
      sin(t.mul(sp).mul(0.8).add(ph.mul(1.7))).add(cos(t.mul(sp).mul(1.9).add(ph)).mul(0.5)),
      cos(t.mul(sp).mul(1.1).add(ph.mul(2.3))).add(sin(t.mul(sp).mul(2.7).add(ph.mul(0.7))).mul(0.5)),
    ).mul(r.w.mul(0.07).add(0.05)).mul(scale);
    // Each mote goes its own way: it sinks at its own pace, wanders along its own heading,
    // and rides a slow flow that differs from place to place, so neighbours part and cross.
    const start = homeA.mul(box);
    const wander = (vec3 as N)(r.z.sub(0.5), r.x.sub(0.5).mul(0.5), r.y.sub(0.5)).mul(0.05).mul(scale).mul(t);
    const sink = (vec3 as N)(0, r.w.mul(0.035).add(0.008).mul(scale).mul(t).negate(), 0);
    const flow = (vec3 as N)(
      sin(start.y.div(scale).mul(0.7).add(t.mul(0.07)).add(ph)),
      sin(start.z.div(scale).mul(0.6).add(t.mul(0.05))).mul(0.5),
      sin(start.x.div(scale).mul(0.8).add(t.mul(0.06)).add(ph.mul(0.5))),
    ).mul(scale.mul(0.5));
    const p = (mod as N)(start.add(uniforms.drift).add(wander).add(sink).add(flow).add(eddy), box).sub(box.mul(0.5));
    // Fade at the faces of the box instead of popping when they wrap, and none inside the animal.
    const edge = box.mul(0.5).sub(abs(p)).div(scale.mul(0.8));
    let keep = clamp(min(edge.x, min(edge.y, edge.z)), 0, 1) as N;
    keep = keep.mul(smoothstep(uniforms.reach.mul(1.3), uniforms.reach.mul(1.75), length(p)));
    const view = (cameraViewMatrix as N).mul(vec4(p, 1));
    const z = view.z.negate();
    // None in the cone between the lens and the animal: they would sit on it like dust.
    const range = length((cameraViewMatrix as N).mul(vec4(0, 0, 0, 1)).xyz);
    const lateral = length(view.xy);
    const inFront = smoothstep(0, scale.mul(0.7), lateral.sub(uniforms.reach.mul(1.2).mul(max(z, 0)).div(range)));
    keep = keep.mul(mix(float(1), inFront, step(z, range))).mul(smoothstep(scale.mul(0.3), scale.mul(1.2), z));

    const pxPerUnit = (cameraProjectionMatrix as N)[1][1].mul((screenSize as N).y.mul(0.5)).div(max(z, 0.001));
    const own = size.mul(pxPerUnit);
    const drawn = max(own, 0.7);
    // Each has its own widest disc, so out of focus they still differ in size.
    const coc = clamp(abs(inputs.cocRadius(max(z, 0.05))), 0, uniforms.maxBlur.mul(r.z.mul(0.4).add(0.12)));
    const disc = sqrt(drawn.mul(drawn).add(coc.mul(coc)));
    const sharp = drawn.mul(drawn).div(disc.mul(disc));
    // Light shared over the disc, but not strictly, or every defocused one would vanish.
    let strength = own.mul(own).div(drawn.mul(drawn)).mul(pow(sharp, 0.75)) as N;
    // A flake tumbles as it sinks and catches the light now and then.
    const turn = t.mul(r.y.mul(0.9).add(0.25)).add(r.x.mul(6.2831853));
    const glint = pow(abs(sin(turn)), 3).mul(0.38).add(0.62);
    strength = strength.mul(glint).mul(r.z.mul(0.6).add(0.4)).mul(mix(float(1), float(0.6), flake));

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
  const lit = (mix as N)(tone.mul(0.62), mix(bg, vec3(1.3), 0.8).mul(tone), pale);
  const colour = (mix as N)(lit, bg.mul(0.84), pale.mul(vLook.z));
  const a = alpha.mul(mix(float(1), float(0.9), pale));
  material.colorNode = colour.mul(a);
  material.opacityNode = a.mul(pale);

  const mesh = new Mesh(geometry, material);
  mesh.count = MAX_MOTES;
  mesh.frustumCulled = false;
  const scene = new Scene();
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

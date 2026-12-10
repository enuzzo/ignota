import { AdditiveBlending, Color, InstancedBufferAttribute, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Scene, Vector3 } from 'three/webgpu';
import {
  Fn, abs, atan, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, float, length, max, mix, mod, positionGeometry,
  screenSize, screenUV, sin, smoothstep, uniform, varying, vec3, vec4,
} from 'three/tsl';
import { lensUniforms } from './lens';
import type { N } from '../tsl';

/**
 * Suspended matter, as marine snow really is: most specks are tiny, a few are flocs many
 * times larger (sizes follow a steep power law), they gather in loose layers rather than
 * filling the water evenly, and they shine by forward scattering, brightest with the light
 * behind them. Each is a speck drifting in the water, each drawn as the disc the lens would make
 * of it. In focus a speck is a point; out of focus it opens into a wide, faint disc with the
 * shape of the diaphragm. They are drawn over the picture rather than blurred by the depth
 * of field, because a gather cannot spread a point smaller than a pixel.
 */
const MAX_MOTES = 520;

interface MoteInputs {
  sceneDepth: N;
  distanceFromDepth: (depth: N) => N;
  cocRadius: (distance: N) => N;
}

export function buildMotes(inputs: MoteInputs) {
  const uniforms = {
    /** Size of the box the motes live in, and how far the water has carried them. */
    box: uniform(new Vector3(20, 14, 24)),
    drift: uniform(new Vector3()),
    time: uniform(0),
    tint: uniform(new Color(1, 0.96, 0.9)),
    /** Overall brightness. */
    level: uniform(1),
    /** Direction towards the key light, world space. */
    light: uniform(new Vector3(-0.4, 0.6, 0.45)),
  };

  const seeds = new Float32Array(MAX_MOTES * 4);
  const sizes = new Float32Array(MAX_MOTES);
  for (let i = 0; i < MAX_MOTES; i++) {
    // A fixed scatter: Halton-like, so any first part of the list fills the box evenly.
    seeds[i * 4] = (i * 0.7548776662 + 0.13) % 1;
    seeds[i * 4 + 1] = (i * 0.5698402909 + 0.57) % 1;
    seeds[i * 4 + 2] = (i * 0.4301597090 + 0.31) % 1;
    seeds[i * 4 + 3] = (i * 0.6180339887 + 0.71) % 1;
    // The last field picks the size: a steep power law, tiny specks by the hundred, a floc now and then.
    sizes[i] = 0.004 + 0.06 * ((i * 0.2955977425 + 0.19) % 1) ** 7;
  }
  const geometry = new PlaneGeometry(2, 2);
  geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('size', new InstancedBufferAttribute(sizes, 1));

  const seed = attribute('seed', 'vec4') as N;
  const size = attribute('size', 'float') as N;
  const corner = (positionGeometry as N).xy;
  const vRadius = varying(float(0), 'vRadius') as N;
  const vDistance = varying(float(0), 'vDistance') as N;
  const vGlow = varying(float(0), 'vGlow') as N;

  const material = new MeshBasicNodeMaterial();
  material.transparent = true;
  material.blending = AdditiveBlending;
  material.depthTest = false;
  material.depthWrite = false;

  material.vertexNode = Fn(() => {
    const box = uniforms.box as N;
    // Each mote wanders a little on its own, and all are carried by the water.
    const wander = (vec3 as N)(sin(uniforms.time.mul(0.23).add(seed.w.mul(40))), cos(uniforms.time.mul(0.17).add(seed.w.mul(23))), sin(uniforms.time.mul(0.19).add(seed.w.mul(57)))).mul(0.35);
    const place = (mod as N)(seed.xyz.mul(box).add(uniforms.drift).add(wander), box).sub(box.mul(0.5));
    const view = (cameraViewMatrix as N).mul(vec4(place, 1));
    const distance = view.z.negate();
    const clip = (cameraProjectionMatrix as N).mul(view);
    // Its own size on the picture (world size over distance), then the lens's circle of
    // confusion round it; never under a pixel.
    const speck = max(size.mul((cameraProjectionMatrix as N)[1][1]).mul((screenSize as N).y.mul(0.5)).div(max(distance, 0.5)), 0.9);
    const limit = (screenSize as N).y.mul(0.075);
    const radius = clamp(abs(inputs.cocRadius(max(distance, 0.5))).add(speck), speck, limit);
    vRadius.assign(radius);
    vDistance.assign(distance);
    // The same light over a wider disc is fainter. Loose layers: a slow wave through the
    // water thins whole sheets of specks.
    const layer = smoothstep(-0.7, 0.8, sin(place.y.mul(0.9).add(place.x.mul(0.25)).add(seed.w.mul(1.5))));
    // Forward scattering: specks between the camera and the light shine, the rest barely.
    const toLight = (cameraViewMatrix as N).mul(vec4(uniforms.light, 0)).xyz.normalize();
    const scatter = float(0.45).add(smoothstep(-0.4, 0.9, toLight.z.negate()).mul(0.55));
    vGlow.assign(speck.mul(speck).div(radius.mul(radius)).mul(seed.w.mul(0.7).add(0.3)).mul(layer).mul(scatter));
    const shift = corner.mul(radius).mul(2).div(screenSize as N).mul(clip.w);
    return vec4(clip.xy.add(shift), clip.zw);
  })();

  const disc = Fn(() => {
    // The opening of the diaphragm: a polygon, rounder when the lens is wide open.
    const sector = float(Math.PI * 2).div(lensUniforms.blades);
    const angle = mod(atan(corner.y, corner.x).add(0.4), sector);
    const edge = cos(sector.mul(0.5)).div(cos(angle.sub(sector.mul(0.5))));
    const rim = mix(edge, float(1), lensUniforms.roundness);
    const r = length(corner).div(rim);
    const feather = float(1.5).div(vRadius);
    const inside = float(1).sub(smoothstep(float(1).sub(feather), 1, r));
    // A real lens leaves the rim of the disc a little brighter than its centre.
    const profile = r.mul(r).mul(0.35).add(0.75);
    // Hidden where the subject stands in front of it.
    const surface = inputs.distanceFromDepth(inputs.sceneDepth.sample(screenUV).r);
    const clear = smoothstep(-0.4, 0.1, surface.sub(vDistance));
    return inside.mul(profile).mul(clear).mul(vGlow);
  })();

  material.colorNode = (uniforms.tint as N).mul(uniforms.level);
  material.opacityNode = disc;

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
  };
}

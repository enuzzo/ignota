import {
  Color,
  DoubleSide,
  HalfFloatType,
  Mesh,
  MeshBasicNodeMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RenderTarget,
} from 'three/webgpu';
import { float, mix, positionGeometry, positionWorld, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { camera, renderer, scene } from '../render/stage';
import { settled } from '../render/rehearse';
import type { N } from '../tsl';
import { lamp, ripples, sea, seconds } from './light';
import type { Animal } from './view';
import { interior, column } from './inside';
import { rimless } from './rimless';
import { level, slopeField, undulation } from './interface';
import { currentScreen, wall, showcase, surfaceLight, waterTint } from './backdrop';
import { planted, type Layout } from './catalog';

const p = positionWorld as N,
  t = seconds as N;
function pane(width: number, height: number, x: number, y: number, z: number, colour: N, rows = 1, cols = 1) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.colorNode = colour;
  const mesh = new Mesh(new PlaneGeometry(width, height, cols, rows), material);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}

export function waterColumn(layout: Layout) {
  column(layout);
  function rearGlass(light: N) {
    const sheet = pane(12.004, level * 2, 0, 0, -2.5, light, 1, 192);
    const q: N = positionGeometry;
    sheet.material.positionNode = q.add(
      vec3(
        0,
        undulation(vec2(q.x, -2.5))
          .add(0.002)
          .mul(q.y.add(level).div(2 * level)),
        0
      )
    );
    return sheet;
  }
  scene.background = new Color('#090b0f');
  return rearGlass(wall(layout));
}

// Only the moving water surface reflects the aquascape.
const moving = uniform(0);
function reflection(x: number, y: number, w: number, h: number, distance = 15) {
  const target = new RenderTarget(Math.ceil(w * 135), Math.ceil(h * 135), { type: HalfFloatType });
  const eye = new PerspectiveCamera((2 * Math.atan(h / (2 * distance - 5)) * 180) / Math.PI, w / h, distance - 5, distance + 6);
  eye.position.set(2 * x, 2 * y, distance);
  eye.setViewOffset(w, h, -x + (Math.sign(x) * w) / 2, y - (Math.sign(y) * h) / 2, w, h);
  function bake() {
    const old = renderer.getRenderTarget();
    eye.layers.set(0);
    renderer.setRenderTarget(target);
    renderer.render(scene, eye);
    renderer.setRenderTarget(old);
    eye.layers.set(3);
  }
  const plate = texture(target.texture) as N;
  const live = new RenderTarget(Math.ceil(w * 94), Math.ceil(h * 94), { type: HalfFloatType });
  const animal = texture(live.texture) as N;
  return {
    bake,
    sample(uv: N) {
      const fish = animal.sample(uv).mul(moving);
      const colour = plate.sample(uv).rgb;
      const filter = distance === 15 ? lamp : mix(lamp, sea, smoothstep(0.16, 0.57, colour.g));
      return colour.mul(filter).mul(float(1).sub(fish.a)).add(fish.rgb);
    },
    render() {
      renderer.setRenderTarget(live);
      renderer.render(scene, eye);
    },
  };
}

export function glass(animals: Animal[], distance: number, layout: Layout, rear: Mesh) {
  const fresh = planted(layout);
  const dark = layout === 'sanzon';
  for (const a of animals) a.group.traverse((o) => o.layers.enable(3));
  const height = (2.7 * 5) / (distance + 2.5);
  const top = reflection(0, 2.7, 12, height, distance);
  let baked: typeof currentScreen | undefined;
  const daylight = lamp.value.clone(),
    water = sea.value.clone();
  const start = scene.children.length;
  const film = p.xy.mul(float(distance - 2.5).div(float(distance).sub(p.z)));
  for (const sign of [-1, 1]) {
    const sides = wall(layout).mul(.91);
    const side = pane(5.003, 5.4, 5.999 * sign, 0, 0, sides, 1, 84);
    side.rotation.y = Math.PI / 2;
    const sheet: N = positionGeometry;
    side.material.positionNode = sheet.add(
      vec3(
        0,
        undulation(vec2(6 * sign, sheet.x.negate()))
          .add(0.003)
          .mul(sheet.y.add(level).div(2 * level)),
        0
      )
    );
  }
  const swell = ripples
    .sample(p.xz.mul(0.32).add(t.mul(vec2(0.016, -0.03))))
    .gb.sub(0.5)
    .add(ripples.sample(p.zx.mul(0.47).add(t.mul(vec2(-0.04, 0.021)))).gb.sub(0.5));
  const slope = slopeField(p.xz);
  const mirror = top.sample(
    vec2(film.x.div(12).add(0.5), float(2.7).sub(film.y).div(height))
      .add(swell.mul(vec2(0.021, 0.198)))
      .add(slope.mul(vec2(0.152, 1.698)))
  );
  const crest = smoothstep(2.45, 2.501, p.z).mul(0.24);
  const eddy = ripples.sample(
    p.xz
      .mul(vec2(0.26, 0.44))
      .add(swell.mul(0.09))
      .add(t.mul(vec2(-0.008, 0.016)))
  );
  const reflectionLight = sea
    .mul(vec3(0.49, 0.73, 0.76))
    .mul(eddy.r.mul(0.85).add(0.57))
    .mul(eddy.b.mul(0.84).add(0.61));
  const sky = dark
    ? reflectionLight.mul(0.115).add(mirror.mul(0.34)).add(crest.mul(lamp).mul(0.705))
    : fresh
      ? mix(mirror, reflectionLight, smoothstep(4.88, 5.49, film.x.abs()).mul(0.286).add(0.296)).add(
          sea.mul(slope.y.mul(0.87).add(0.033).add(crest.mul(0.884)))
        )
      : sea.mul(swell.y.mul(0.53).add(0.46).add(crest)).add(mirror.mul(0.58));
  const chop = eddy.r.mul(0.54).add(eddy.g.mul(0.67)).add(swell.y.mul(0.79));
  const raking = lamp.mul(vec3(0.29, 0.39, 0.49)).mul(chop.max(0.02).pow(2));
  const daylightSky = mirror
    .mul(0.42)
    .add(waterTint(sea).mul(0.32).mul(lamp))
    .add(raking.mul(0.54))
    .add(lamp.mul(crest.mul(1.11)));
  const glimmer = slope.x.add(slope.y).abs().mul(2.86).pow(3).min(0.61);
  const surface = pane(
    12.004,
    5.003,
    0,
    level,
    0,
    surfaceLight(sky, daylightSky).mul(slope.y.mul(2.71).add(0.957).max(0.2)).add(glimmer.mul(lamp)).add(crest.mul(0.16)),
    84,
    192
  );
  const q = positionGeometry as N;
  surface.material.positionNode = q.add(vec3(0, 0, undulation(vec2(q.x, q.y.negate()))));
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = level;
  surface.name = 'Wet mirror';
  const exterior = scene.children.slice(start);
  const frame = rimless();
  scene.add(frame);
  const clear = new Color();
  let inside: ReturnType<typeof interior> | undefined;
  let previous = 'front';
  let surround: ReturnType<typeof showcase> | undefined;
  return (high: boolean, submerged = false, orbit = false, warm = false) => {
    const next = submerged ? 'inside' : orbit ? 'orbit' : 'front';
    if (previous !== next) {
      previous = next;
      for (const obj of exterior) obj.visible = next === 'front';
      if (orbit && !surround) {
        surround = showcase(layout);
        scene.add(surround.group);
      }
      if (surround) surround.group.visible = next === 'orbit';
      frame.visible = !submerged;
      rear.visible = next !== 'orbit';
      if (submerged && !inside) inside = interior(layout);
      if (!submerged) inside?.(false, high);
    }
    if (submerged) {
      inside?.(true, high);
      return;
    }
    if (orbit && surround) {
      surround.open.visible = warm || camera.position.y > level - 0.046;
      surround.under.visible = warm || camera.position.y < level + 0.046;
      if (surround.under.visible) {
        frame.visible = false;
        try {
          surround.capture(high);
        } finally {
          frame.visible = true;
        }
      }
      return;
    }
    if (baked !== currentScreen) {
      // The water surface keeps one picture of the aquascape: taken at the
      // start, and again when the wall changes. Exclude moving
      // specimens, the frame and the other mirrors from this exposure.
      const hidden = scene.children.slice(start).filter((o) => o.visible);
      const l = lamp.value.clone(),
        s = sea.value.clone();
      for (const o of hidden) o.visible = false;
      lamp.value.copy(daylight);
      sea.value.copy(water);
      try {
        top.bake();
        if (settled()) baked = currentScreen;
      } finally {
        for (const o of hidden) o.visible = true;
        lamp.value.copy(l);
        sea.value.copy(s);
      }
    }
    moving.value = high && animals.length ? 1 : 0;
    if (!moving.value) return;
    const background = scene.background,
      old = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    scene.background = null;
    renderer.setClearColor(0, 0);
    top.render();
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    scene.background = background;
  };
}

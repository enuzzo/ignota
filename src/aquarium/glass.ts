import {
  Color,
  DoubleSide,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshBasicNodeMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  RenderTarget,
} from 'three/webgpu';
import { float, mix, positionGeometry, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { renderer, scene } from '../render/stage';
import type { N } from '../tsl';
import { lamp, ripples, sea, seconds } from './light';
import type { Animal } from './view';
import { interior, column } from './inside';
import { currentScreen, paper, showcase, surfaceLight, waterTint } from './backdrop';
import type { Layout } from './catalog';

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
  scene.background = new Color('#090b0f');
  if (layout === 'sanzon') {
    scene.background = new Color('#060708');
    const edge = p.x.mul(0.181).pow2().mul(-0.849).exp();
    const gradient = p.y.sub(2.74).mul(0.879).exp().mul(edge);
    const flicker = ripples.sample(vec2(p.x.mul(0.153).add(t.mul(0.011)), p.y.mul(0.04))).r;
    const colour = vec3(0.002, 0.005, 0.005).add(vec3(0.021, 0.061, 0.081).mul(gradient).mul(flicker.mul(0.31).add(0.94)));
    return pane(12.03, 5.52, 0, 0, -2.505, paper(colour.mul(sea)));
  }
  if (layout !== 'reef') {
    scene.background = new Color('#070808');
    // A frosted rear pane with a broad daylight diffuser. A little of the
    // planted bank's light returns through the lower edge of the glass.
    const dome = p.x.sub(0.84).mul(0.127).pow2().add(p.y.add(0.89).mul(0.45).pow2());
    const wash = dome.mul(-0.96).exp();
    const low = smoothstep(-2.2, 0.9, p.y);
    const tint =
      layout === 'ryuboku'
        ? mix(vec3(0.63, 0.689, 0.411), vec3(0.275, 0.461, 0.442), low)
        : mix(vec3(0.76, 0.83, 0.61), vec3(0.31, 0.649, 0.834), low);
    const falloff = p.x.mul(0.097).pow2().mul(-0.44).exp();
    const gradient = smoothstep(-0.96, 2.57, p.y);
    const panel = tint
      .mul(0.83)
      .add(wash.mul(layout === 'ryuboku' ? vec3(0.88, 0.896, 0.734) : vec3(1.16, 1.14, 1.23)))
      .mul(falloff);
    const edge = ripples.sample(vec2(p.x.mul(0.074).add(t.mul(0.007)), p.y.mul(0.02))).g;
    const colour = panel.mul(gradient.mul(edge.sub(0.54)).mul(0.096).add(1));
    return pane(12.03, 5.52, 0, 0, -2.505, paper(colour.mul(sea)));
  }
  // Moving shafts spread towards the bottom, where fine bands disappear.
  const depth = float(2.72).sub(p.y),
    x = p.x.mul(float(1).sub(depth.mul(0.052)));
  const field = x.abs().sub(2.17).mul(0.64).abs().pow(2).mul(-1).exp();
  const shaft = (scale: number, speed: number) =>
    ripples.sample(vec2(x.mul(scale).add(t.mul(speed)), depth.mul(0.027).add(t.mul(0.013)))).g;
  const ray = shaft(0.135, 0.021).mul(0.8).add(shaft(0.32, -0.016).mul(0.37)).add(shaft(0.71, 0.025).mul(0.23));
  const flux = ray.mul(1.32).add(0.14).mul(field.mul(0.48).add(0.52));
  const light = depth.mul(-0.53).exp().mul(flux).mul(1.22).add(0.065);
  return pane(12.02, 5.6, 0, 0, -2.505, paper(sea.mul(light).add(vec3(0.002, 0.004, 0.012))));
}

// The eye stays in front of the pane. Capture the narrow strips of reef
// once. At high quality a separate transparent layer carries moving
// reflections of the individual specimens, from the same virtual eyes.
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
  bake();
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
  const fresh = layout !== 'reef';
  const dark = layout === 'sanzon';
  for (const a of animals) a.group.traverse((o) => o.layers.enable(3));
  const width = (6 * 5) / (distance + 2.5),
    height = (2.7 * 5) / (distance + 2.5);
  const left = reflection(-6, 0, width, 5.4, distance),
    right = reflection(6, 0, width, 5.4, distance);
  const top = reflection(0, 2.7, 12, height, distance);
  let baked = currentScreen;
  const daylight = lamp.value.clone(),
    water = sea.value.clone();
  const start = scene.children.length;
  const film = p.xy.mul(float(distance - 2.5).div(float(distance).sub(p.z)));
  for (const sign of [-1, 1]) {
    const u = float(6).sub(film.x.abs()).div(width);
    const ref = (sign < 0 ? left : right).sample(vec2(sign < 0 ? float(1).sub(u) : u, float(0.5).sub(film.y.div(5.4))));
    const tint = vec3(0.44, 0.49, 0.55).mul(u.mul(0.34).add(0.73));
    // Beyond the top edge of the reflected back pane the side catches
    // the blue scattering of the surface. Feather the corner with depth.
    const topWash = smoothstep(1.52, 2.33, film.y).mul(0.16);
    const slip = dark
      ? mix(ref.mul(0.81), sea.mul(vec3(0.011, 0.029, 0.034)), smoothstep(1.89, 2.356, film.y))
      : fresh
        ? mix(
            ref.mul(vec3(0.78, 0.9, 0.85)).add(sea.mul(0.014)),
            sea.mul(vec3(0.41, 0.67, 0.73)),
            smoothstep(1.84, 2.365, film.y)
          )
        : ref.mul(tint).add(sea.mul(topWash.add(0.078)));
    const wash = waterTint(sea).mul(0.38).add(lamp.mul(0.027));
    const reflected = mix(ref.mul(vec3(0.762, 0.87, 0.853)).add(wash.mul(0.065)), wash, smoothstep(1.83, 2.356, film.y));
    pane(5, 5.47, 6 * sign, 0, 0, surfaceLight(slip, reflected)).rotation.y = Math.PI / 2;
  }
  const swell = ripples
    .sample(p.xz.mul(0.32).add(t.mul(vec2(0.016, -0.03))))
    .gb.sub(0.5)
    .add(ripples.sample(p.zx.mul(0.47).add(t.mul(vec2(-0.04, 0.021)))).gb.sub(0.5));
  const mirror = top.sample(
    vec2(film.x.div(12).add(0.5), float(2.7).sub(film.y).div(height)).add(swell.mul(vec2(0.033, 0.48)))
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
      ? mix(mirror, reflectionLight, smoothstep(4.88, 5.49, film.x.abs()).mul(0.39).add(0.61)).add(
          sea.mul(swell.y.mul(0.81).add(0.065).add(crest.mul(1.89)))
        )
      : sea.mul(swell.y.mul(0.53).add(0.46).add(crest)).add(mirror.mul(0.58));
  const chop = eddy.r.mul(0.54).add(eddy.g.mul(0.67)).add(swell.y.mul(0.79));
  const raking = lamp.mul(vec3(0.29, 0.39, 0.49)).mul(chop.max(0.02).pow(2));
  const daylightSky = mirror
    .mul(0.42)
    .add(waterTint(sea).mul(0.32).mul(lamp))
    .add(raking.mul(0.54))
    .add(lamp.mul(crest.mul(1.11)));
  const surface = pane(12, 5, 0, 2.7, 0, surfaceLight(sky, daylightSky).add(crest.mul(0.24)), 44, 112);
  const q = positionGeometry as N;
  const lift = sin(q.x.mul(3).add(q.y.mul(4)).add(t.mul(1.43)))
    .mul(0.019)
    .add(sin(q.x.mul(5).sub(q.y.mul(2)).sub(t.mul(1.93))).mul(0.009));
  surface.material.positionNode = q.add(vec3(0, 0, fresh ? lift.mul(0.42) : lift));
  surface.rotation.x = -Math.PI / 2;

  // Blackened metal lip, edge of the low-iron glass and walnut jambs.
  function edge(w: number, h: number, x: number, y: number, colour: number) {
    const trim = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: colour }));
    trim.position.set(x, y, 2.511);
    scene.add(trim);
  }
  for (const sign of [-1, 1]) {
    if (fresh) {
      edge(0.04, 5.55, 6.019 * sign, 0.026, 0x275451);
      edge(0.009, 5.52, 5.997 * sign, 0.037, 0xa4ddd0);
      edge(0.008, 5.5, 6.042 * sign, 0.04, 0x658780);
      if (sign < 0) {
        edge(12.08, 0.019, 0, -2.709, 0x789e90);
        edge(12.08, 0.034, 0, -2.735, 0x11241d);
        edge(12.08, 0.008, 0, 2.792, 0x8baea0);
        edge(12.08, 0.007, 0, 2.705, 0x45655e);
      }
      continue;
    }
    edge(0.041, 5.57, 6.017 * sign, 0.04, 0x47878b);
    edge(0.014, 5.61, 6.044 * sign, 0.04, 0x082128);
    edge(0.006, 5.59, 5.996 * sign, 0.04, 0x94c1c1);
    const a = p.x.abs().sub(6.055);
    const whorl = sin(p.y.mul(1.7).add(p.x.mul(8.6))).mul(0.003);
    const fibres = sin(a.add(whorl).mul(194))
      .mul(0.09)
      .add(sin(a.add(whorl.mul(0.65)).mul(490)).mul(0.06));
    const edgeLight = float(1)
      .sub(smoothstep(0.002, 0.025, a))
      .mul(0.92)
      .add(
        float(1)
          .sub(smoothstep(0.09, 0.24, a))
          .mul(0.65)
      )
      .add(0.24);
    pane(0.26, 6.3, sign * 6.185, 0, 2.5, vec3(0.214, 0.094, 0.048).mul(fibres.add(0.95)).mul(edgeLight));
    if (sign < 0) {
      edge(12.13, 0.037, 0, -2.714, 0x39606a);
      edge(12.13, 0.079, 0, -2.77, 0x070910);
      edge(12.13, 0.018, 0, -2.81, 0x796449);
      edge(12.13, 0.27, 0, -2.954, 0x0a0e14);
    } else {
      edge(12.1, 0.011, 0, 2.88, 0x44606a);
    }
    const x = p.x.abs().sub(2.14);
    const led = float(1).sub(smoothstep(1.13, 1.15, x.abs()));
    const bloom = x.mul(0.65).abs().pow(2).negate().exp().mul(p.y.sub(2.965).abs().mul(-22).exp());
    if (sign > 0)
      pane(
        12,
        0.19,
        0,
        3,
        2.514,
        mix(
          vec3(0.004, 0.006, 0.01),
          lamp.mul(vec3(0.7, 1.1, 1.3)),
          led.mul(float(1).sub(smoothstep(0.021, 0.028, p.y.sub(2.965).abs()))).add(bloom.mul(0.09))
        )
      );
  }
  const clear = new Color();
  const exterior = scene.children.slice(start);
  let inside: ReturnType<typeof interior> | undefined;
  let previous = 'front';
  let surround: ReturnType<typeof showcase> | undefined;
  return (high: boolean, submerged = false, orbit = false) => {
    const next = submerged ? 'inside' : orbit ? 'orbit' : 'front';
    if (previous !== next) {
      previous = next;
      for (const obj of exterior) obj.visible = next === 'front';
      if (orbit && !surround) {
        surround = showcase(layout);
        scene.add(surround);
      }
      if (surround) surround.visible = next === 'orbit';
      rear.visible = next !== 'orbit';
      if (submerged && !inside) inside = interior(layout);
      if (!submerged) inside?.(false, high);
    }
    if (submerged) {
      inside?.(true, high);
      return;
    }
    if (orbit) return;
    if (baked !== currentScreen) {
      // A new screen changes all three reflected plates. Exclude moving
      // specimens, the frame and the other mirrors from this exposure.
      const hidden = scene.children.slice(start).filter((o) => o.visible);
      const l = lamp.value.clone(),
        s = sea.value.clone();
      for (const o of hidden) o.visible = false;
      lamp.value.copy(daylight);
      sea.value.copy(water);
      try {
        left.bake();
        right.bake();
        top.bake();
        baked = currentScreen;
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
    left.render();
    right.render();
    top.render();
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear, alpha);
    scene.background = background;
  };
}

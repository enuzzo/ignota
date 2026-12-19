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

export function waterColumn(layout:Layout) {
  column(layout);
  scene.background = new Color('#090b0f');
  if(layout === 'sanzon') {
    scene.background = new Color('#060708');
    const edge=p.x.mul(.181).pow2().mul(-.849).exp();
    const gradient=p.y.sub(2.74).mul(.879).exp().mul(edge);
    const flicker=ripples.sample(vec2(p.x.mul(.153).add(t.mul(.011)),p.y.mul(.04))).r;
    const colour = vec3(.002,.005,.005).add(vec3(.021,.061,.081).mul(gradient).mul(flicker.mul(.31).add(.94)));
    pane(12.03,5.52,0,0,-2.505,colour.mul(sea));
    return;
  }
  if (layout !== 'reef') {
    scene.background = new Color('#070808');
    // A frosted rear pane with a broad daylight diffuser. A little of the
    // planted bank's light returns through the lower edge of the glass.
    const dome = p.x.sub(.84).mul(.127).pow2().add(p.y.add(.89).mul(.45).pow2());
    const wash = dome.mul(-.96).exp();
    const low = smoothstep(-2.2, .9, p.y);
    const tint = layout === 'ryuboku' ? mix(vec3(.63,.689,.411),vec3(.275,.461,.442),low)
      : mix(vec3(.76,.83,.61),vec3(.31,.649,.834),low);
    const falloff = p.x.mul(.097).pow2().mul(-.44).exp();
    const gradient = smoothstep(-.96,2.57,p.y);
    const panel = tint.mul(.83).add(wash.mul(layout === 'ryuboku' ? vec3(.88,.896,.734) : vec3(1.16,1.14,1.23))).mul(falloff);
    const edge = ripples.sample(vec2(p.x.mul(.074).add(t.mul(.007)),p.y.mul(.02))).g;
    const colour = panel.mul(gradient.mul(edge.sub(.54)).mul(.096).add(1));
    pane(12.03, 5.52, 0, 0, -2.505, colour.mul(sea));
    return;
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
  pane(12.02, 5.6, 0, 0, -2.505, sea.mul(light).add(vec3(0.002, 0.004, 0.012)));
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
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, eye);
  renderer.setRenderTarget(old);
  const plate = texture(target.texture) as N;
  const live = new RenderTarget(Math.ceil(w * 94), Math.ceil(h * 94), { type: HalfFloatType });
  const animal = texture(live.texture) as N;
  eye.layers.set(3);
  return {
    sample(uv: N) {
      const fish = animal.sample(uv).mul(moving);
      const colour = plate.sample(uv).rgb;
      const filter = distance === 15 ? lamp : mix(lamp,sea,smoothstep(.16,.57,colour.g));
      return colour.mul(filter).mul(float(1).sub(fish.a)).add(fish.rgb);
    },
    render() {
      renderer.setRenderTarget(live);
      renderer.render(scene, eye);
    },
  };
}

export function glass(animals: Animal[], distance = 15, layout:Layout='reef') {
  const fresh = layout !== 'reef';
  const dark = layout === 'sanzon';
  for (const a of animals) a.group.traverse((o) => o.layers.enable(3));
  const width = (6 * 5) / (distance + 2.5),
    height = (2.7 * 5) / (distance + 2.5);
  const left = reflection(-6, 0, width, 5.4, distance),
    right = reflection(6, 0, width, 5.4, distance);
  const top = reflection(0, 2.7, 12, height, distance);
  const start=scene.children.length;
  const film = p.xy.mul(float(distance - 2.5).div(float(distance).sub(p.z)));
  for (const sign of [-1, 1]) {
    const u = float(6).sub(film.x.abs()).div(width);
    const ref = (sign < 0 ? left : right).sample(vec2(sign < 0 ? float(1).sub(u) : u, float(0.5).sub(film.y.div(5.4))));
    const tint = vec3(0.44, 0.49, 0.55).mul(u.mul(0.34).add(0.73));
    // Beyond the top edge of the reflected back pane the side catches
    // the blue scattering of the surface. Feather the corner with depth.
    const topWash = smoothstep(1.52, 2.33, film.y).mul(0.16);
    const slip = dark ? mix(ref.mul(.81),sea.mul(vec3(.011,.029,.034)),smoothstep(1.89,2.356,film.y))
      : fresh
      ? mix(ref.mul(vec3(.78,.9,.85)).add(sea.mul(.014)),sea.mul(vec3(.41,.67,.73)),smoothstep(1.84,2.365,film.y))
      : ref.mul(tint).add(sea.mul(topWash.add(0.078)));
    pane(5, 5.47, 6 * sign, 0, 0, slip).rotation.y = Math.PI / 2;
  }
  const swell = ripples
    .sample(p.xz.mul(0.32).add(t.mul(vec2(0.016, -0.03))))
    .gb.sub(0.5)
    .add(ripples.sample(p.zx.mul(0.47).add(t.mul(vec2(-0.04, 0.021)))).gb.sub(0.5));
  const mirror = top.sample(vec2(film.x.div(12).add(0.5), float(2.7).sub(film.y).div(height)).add(swell.mul(vec2(0.033, 0.48))));
  const crest = smoothstep(2.45, 2.501, p.z).mul(0.24);
  const eddy = ripples.sample(p.xz.mul(vec2(.26,.44)).add(swell.mul(.09)).add(t.mul(vec2(-.008,.016))));
  const reflectionLight = sea.mul(vec3(.49,.73,.76)).mul(eddy.r.mul(.85).add(.57)).mul(eddy.b.mul(.84).add(.61));
  const sky = dark
    ? reflectionLight.mul(.115).add(mirror.mul(.34)).add(crest.mul(lamp).mul(.705))
    : fresh
    ? mix(mirror,reflectionLight,smoothstep(4.88,5.49,film.x.abs()).mul(.39).add(.61))
      .add(sea.mul(swell.y.mul(.81).add(.065).add(crest.mul(1.89))))
    : sea.mul(swell.y.mul(0.53).add(0.46).add(crest)).add(mirror.mul(0.58));
  const surface = pane(12, 5, 0, 2.7, 0, sky, 44, 112);
  const q = positionGeometry as N;
  const lift = sin(q.x.mul(3).add(q.y.mul(4)).add(t.mul(1.43)))
    .mul(0.019)
    .add(sin(q.x.mul(5).sub(q.y.mul(2)).sub(t.mul(1.93))).mul(0.009));
  surface.material.positionNode = q.add(vec3(0, 0, fresh ? lift.mul(.42) : lift));
  surface.rotation.x = -Math.PI / 2;

  // Blackened metal lip, edge of the low-iron glass and walnut jambs.
  function edge(w: number, h: number, x: number, y: number, colour: number) {
    const trim = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: colour }));
    trim.position.set(x, y, 2.511);
    scene.add(trim);
  }
  for (const sign of [-1, 1]) {
    if (fresh) {
      edge(.04, 5.55, 6.019 * sign, .026, 0x275451);
      edge(.009, 5.52, 5.997 * sign, .037, 0xa4ddd0);
      edge(.008, 5.5, 6.042 * sign, .04, 0x658780);
      if (sign < 0) {
        edge(12.08, .019, 0, -2.709, 0x789e90);
        edge(12.08, .034, 0, -2.735, 0x11241d);
        edge(12.08, .008, 0, 2.792, 0x8baea0);
        edge(12.08, .007, 0, 2.705, 0x45655e);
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
  const exterior=scene.children.slice(start);
  let inside:ReturnType<typeof interior> | undefined;
  let previous=false;
  return (high: boolean, submerged=false) => {
    if(previous!==submerged){
      previous=submerged;
      for(const obj of exterior)obj.visible=!submerged;
      if(submerged && !inside)inside=interior(layout);
      if(!submerged)inside?.(false,high);
    }
    if(submerged){inside?.(true,high);return;}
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

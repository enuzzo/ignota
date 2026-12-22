import { BoxGeometry, DoubleSide, Group, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  fwidth,
  mix,
  normalWorld,
  normalize,
  positionWorld,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import type { N } from '../tsl';
import { lamp, sea } from './light';
import { pool } from './lamp';
import { waterTint } from './backdrop';
import { grain } from './nature/daylight';
import { Surface } from './nature/field';
import { base, gauge, level, reflectedRoom, rim, undulation } from './interface';

const p: N = positionWorld;
const n: N = normalWorld;
const view: N = normalize((cameraPosition as N).sub(p));
const cosine = n.dot(view).abs().min(1);
const glancing = cosine.oneMinus().pow(5);
const bright = vec3(0.889, 1, 1.027);
const jade = vec3(0.022, 0.126, 0.113);
const colour = vec3(0.069, 0.28, 0.248);
const polish = (d: N, r: number) => {
  const aa = (fwidth(d) as N).mul(0.59).max(0.00038);
  return smoothstep(float(r).sub(aa), aa.add(r), d.abs()).oneMinus().mul(float(r).div(aa).min(1));
};

// The top has separate ground and polished facets. The pane ends stay
// visible edge-on. Clear silicone fills the vertical joints between them.
function walls() {
  const face = new Surface(),
    ends = new Surface();
  const bevel = 0.009;
  for (const side of [-1, 1])
    for (const along of [true, false]) {
      const half = along ? 6 : 2.5;
      const plane = along ? 2.5 : 6;
      function strip(sheet: Surface, y0: number, y1: number, inside: number, outside: number, facet: number) {
        sheet.grid(
          1,
          1,
          (s, t) => {
            const height = y0 + (y1 - y0) * t;
            const cross = inside + (outside - inside) * t;
            const u = (2 * s - 1) * (half + cross);
            const w = side * (plane + cross);
            if (along) sheet.position.push(u, height, w);
            else sheet.position.push(w, height, u);
            sheet.traits.push(cross / gauge, facet, along ? 1 : 0, side);
          },
          along ? side < 0 : side > 0
        );
      }
      strip(face, base, rim - bevel, gauge, gauge, 0);
      // The strip above the water is the exposed inner face of the pane.
      strip(face, rim - bevel, level, 0, 0, 1);
      strip(ends, rim - bevel, rim, gauge, gauge - bevel, 1);
      strip(ends, rim, rim, gauge - bevel, bevel, 0);
      strip(ends, rim, rim - bevel, bevel, 0, 1);
    }
  return { face, ends };
}

function endGlass(sheet: Surface) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const attr: N = attribute('traits', 'vec4');
  const at = attr.x;
  const distance = at.min(at.oneMinus());
  const through = cosine.mul(0.38).add(0.45);
  const bevel = attr.y.mul(0.28).add(polish(distance.sub(0.101), 0.035));
  const glass = mix(jade, colour, through.mul(0.9)).mul(lamp);
  const backing = mix(glass, vec3(0.014, 0.046, 0.039).mul(lamp), smoothstep(0.077, 0.369, distance).mul(0.596));
  const image = reflectedRoom(n);
  const width = mix(float(6).sub(p.x.abs()), float(2.5).sub(p.z.abs()), attr.z.oneMinus());
  const joint = polish(width, 0.0049);
  const stripe = polish(at.sub(0.84), 0.047)
    .mul(0.36)
    .add(polish(at.sub(0.249), 0.03).mul(0.14));
  material.colorNode = backing
    .add(bright.mul(stripe.add(bevel.mul(0.496)).mul(lamp)))
    .add(image.mul(glancing.mul(0.5).add(0.24)))
    .mul(joint.mul(-0.69).add(1));
  const cut = new Mesh(sheet.geometry(), material);
  cut.name = 'Polished rim and arris';
  return cut;
}

function clearGlass(sheet: Surface) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide });
  material.forceSinglePass = true;
  const attr: N = attribute('traits', 'vec4');
  const outside = attr.y.oneMinus();
  const pane = mix(float(2.5).sub(p.z.abs()), float(6).sub(p.x.abs()), attr.z);
  const inward = p.xz.clamp(vec2(-6, -2.5), vec2(6, 2.5));
  const y = p.y.sub(level).sub(undulation(inward));
  const dry = smoothstep(-0.003, 0.007, y);
  const foot = p.y.sub(base);
  const end = smoothstep(-0.009, 0.004, pane).oneMinus().mul(outside);
  const bottom = polish(foot, 0.014);
  const top = polish(float(rim).sub(p.y).sub(0.012), 0.006);
  const seam = polish(pane, 0.0066)
    .add(polish(pane.add(gauge - 0.008), 0.0059))
    .mul(outside);
  const backing = polish(pane.add(0.045), 0.024).mul(0.131);
  const glint = polish(y, 0.0069);
  const dark = polish(y.add(0.018), 0.0105);
  const meniscus = glint.add(dark).mul(end.oneMinus());
  const fade = smoothstep(0.087, 0.307, y);
  const room = reflectedRoom(n);
  const far = mix(vec3(0.027, 0.102, 0.103), vec3(0.158, 0.23, 0.252), fade).mul(lamp);
  const fresnel = glancing.mul(0.43).add(0.027).add(dry.mul(0.057));
  const face = room.mul(0.85).add(far.mul(dry.mul(0.41)));
  // The thickness of a pane carries the lamp down its length and mixes in the
  // water beside it: bright at the rim, broken by streaks, nearly dark at the foot.
  const piped = pool(p).pow(1.6).mul(0.85).add(0.08);
  const across = p.x.abs().sub(6).add(p.z.abs().sub(2.5)).mul(5.2);
  const streak = grain(vec2(across, p.y.mul(0.045))).r.sub(0.36).max(0).mul(2.6);
  const water = waterTint(sea).mul(vec3(0.3, 0.34, 0.34)).mul(across.mul(2.4).clamp(0, 1).oneMinus());
  const bond = mix(jade, colour, cosine).mul(streak.mul(1.35).add(0.34)).add(water).add(bright.mul(backing)).mul(piped).mul(lamp);
  const join = mix(face, bond, end.mul(0.86));
  const line = glint.mul(0.789).add(seam.mul(piped.mul(0.62).add(0.05))).add(bottom.mul(0.3)).add(top.mul(0.91));
  material.colorNode = join.mul(dark.mul(-0.85).add(1)).add(bright.mul(line).mul(lamp));
  material.opacityNode = fresnel
    .add(dry.mul(0.073))
    .add(end.mul(0.632))
    .add(seam.mul(0.84))
    .add(top.mul(0.872))
    .add(bottom.mul(0.673))
    .add(meniscus.mul(0.738))
    .clamp(0.009, 0.986);
  const glass = new Mesh(sheet.geometry(), material);
  glass.renderOrder = 27;
  glass.name = 'Low-iron glass and clear silicone';
  return glass;
}

function plinth() {
  const group = new Group();
  const side = (y: number, w: number, h: number, d: number, c: N, name: string) => {
    const material = new MeshBasicNodeMaterial();
    material.colorNode = c.mul(lamp);
    const box = new Mesh(new BoxGeometry(w, h, d), material);
    box.name = name;
    box.position.y = y;
    group.add(box);
  };
  const depth = p.y.sub(base).abs().div(gauge);
  const shine = polish(depth.sub(0.104), 0.062)
    .mul(0.205)
    .add(polish(depth.sub(0.908), 0.04).mul(0.092));
  const run = grain(vec2(p.x.add(p.z).mul(0.11), p.y.mul(0.7))).r.mul(1.5).add(0.12).mul(pool(p).mul(1.5));
  const glass = vec3(0.066, 0.13, 0.112)
    .mul(run)
    .mul(depth.mul(-0.39).add(0.56))
    .add(shine)
    .add(reflectedRoom(n, 0.13).mul(0.086))
    .mul(n.y.abs().mul(-0.96).add(1));
  side(base - gauge * 0.5, 12 + 2 * gauge, gauge, 5 + 2 * gauge, glass, 'Bottom pane');
  side(base - gauge - 0.028, 12.227, 0.056, 5.228, vec3(0.011, 0.013, 0.013), 'Levelling mat');
  const stone = vec3(0.038, 0.044, 0.046)
    .mul(n.y.max(0).mul(0.92).add(0.32))
    .add(polish(p.y.sub(base - gauge - 0.067), 0.0062).mul(0.079));
  side(base - gauge - 0.101, 12.321, 0.09, 5.319, stone, 'Slate');
  return group;
}

export function rimless() {
  const group = new Group();
  group.name = 'Open low-iron tank';
  const { face, ends } = walls();
  group.add(plinth(), endGlass(ends), clearGlass(face));
  return group;
}

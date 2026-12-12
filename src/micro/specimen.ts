import { DoubleSide, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, cos, float, fwidth, length, mix, mx_noise_float, mx_worley_noise_float, normalView,
  positionGeometry, sin, smoothstep, texture, uniform, vec3 } from 'three/tsl';
import { oklch } from '../creature/palette';
import type { NewMicroForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import type { N } from '../tsl';
import { colony } from './colonies';
import { imprint, shadeFolds } from './relief';
import { Tissue } from './tissue';
import { virion } from './virions';

// Scale of a two-unit field, in micrometres. These are fictional specimens.
const spans: Record<NewMicroForm, [number, number]> = {
  phage: [.19, .34], capsid: [.085, .18], spindle: [.24, .53],
  chain: [4, 9], rod: [2, 5], helix: [4, 12],
};

function preparation(g: Genome, kind: NewMicroForm) {
  const s = new Tissue();
  if (kind === 'chain' || kind === 'rod' || kind === 'helix') colony(s, g, kind);
  else virion(s, g, kind);
  const geometry = s.geometry();
  const attached = kind === 'phage' || kind === 'rod' || kind === 'chain';
  geometry.computeBoundingBox();
  const center = geometry.boundingBox!.getCenter(new Vector3());
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.computeBoundingSphere();
  const factor = 1.19 / geometry.boundingSphere!.radius;
  geometry.scale(factor, factor, factor);
  const floor = -center.z * factor;
  shadeFolds(geometry);
  const [min, max] = spans[kind];
  return { geometry, floor, attached, focus: s.focus.sub(center).multiplyScalar(factor), diameter: min + g.plan.size * (max - min) };
}

function stains(g: Genome) {
  const hue = g.palette.hue;
  const paint = (l: number, c: number, h: number) => vec3(...oklch(l, c, h).toArray());
  const turn = (g.plan.lean < .5 ? -1 : 1) * (75 + 88 * g.pattern.warp);
  return {
    base: paint(.48 + .19 * g.palette.light, .13 + .12 * g.palette.chroma, hue),
    edge: paint(.84, .14, hue + 38 * (g.plan.whorl - .5)),
    accent: paint(.71 + .09 * g.palette.glow, .24, hue + turn),
    pearl: paint(.95, .085, hue + turn + 19),
    bed: paint(.335, .051, hue - turn * .5),
  };
}

export function specimen(g: Genome, kind: NewMicroForm, gain: N) {
  const { geometry, diameter, attached, floor, focus } = preparation(g, kind);
  const shadow = attached ? imprint(geometry, floor) : null;
  const root = new Group();
  const time = uniform(0);
  const body = new MeshBasicNodeMaterial({ side: DoubleSide, toneMapped: false });
  const p = positionGeometry as N;
  const stain = attribute('stain', 'vec3') as N;
  const phase = p.x.mul(5.2).add(p.y.mul(3.1)).add(p.z.mul(2.9)).sub(time.mul(1.12));
  const drift = vec3(sin(phase), cos(phase.mul(.81)), attached ? float(0) : sin(phase.add(p.z.mul(4))));
  body.positionNode = p.add(drift.mul(stain.z.mul(.032)));

  // Pigment follows the source surface even on a flexing filament.
  const ink = stains(g);
  const atScale = (scale: number): N => (mx_noise_float as N)(p.mul(scale));
  const coarse = atScale(5.1);
  const nm = normalView as N;
  const radius = length(fwidth(p));
  const fine = float(1).sub(smoothstep(.003, .012, radius));
  const field = (mx_worley_noise_float as N)(p.mul(36 + 45 * g.plan.gap).add(coarse.mul(.31)), 1);
  const pores = float(1).sub(smoothstep(.09, .26, field)).mul(fine);
  const detail = atScale(138).mul(fine).mul(.4).add(atScale(45).mul(.35)).add(1);
  const tag = stain.x.add(coarse.mul(.22)).add(atScale(14).mul(.14)).clamp(0, 3);
  const base = mix(ink.base, ink.edge, tag.min(1));
  const accent = mix(ink.accent, ink.pearl, tag.sub(2).max(0));
  const pigment = mix(base, accent, smoothstep(1, 2, tag));
  const edge = float(1).sub(nm.z.abs()).pow(1.8);
  const facing = nm.dot(vec3(-.59, .63, .49)).max(0);
  const signal = facing.mul(.87).add(.36).add(edge.mul(.72)).mul(stain.y)
    .mul(coarse.mul(.32).add(.97)).mul(detail);
  const glint = facing.pow(17).mul(.26).add(edge.pow(3).mul(.3)).mul(stain.y);
  const staining = mix(pigment, ink.pearl, pores.mul(.42));
  body.colorNode = staining.mul(signal).add(glint).mul(gain);
  root.add(new Mesh(geometry, body));

  function bedColour(point: N) {
    if (!shadow) return undefined;
    const warp = (mx_noise_float as N)(point.mul(4.7));
    const q = point.xy.mul(6 + 7 * g.plan.fringe).add(warp.mul(.66));
    const cell = (mx_worley_noise_float as N)(q, 1);
    const ring = smoothstep(.12, .225, cell).sub(smoothstep(.225, .31, cell));
    const grain = (mx_noise_float as N)(point.mul(36)).mul(.46)
      .add((mx_noise_float as N)(point.mul(123)).mul(.4));
    const foam = smoothstep(.12, .22, cell).mul(.7).add(ring.mul(1.1)).add(.13);
    const shade = texture(shadow.map, point.xy.div(shadow.span).add(.5)).r;
    const light = float(1).sub(shade.mul(.98)).mul(float(1).sub(point.xy.length().smoothstep(.9, 2.6).mul(.61)));
    return ink.bed.mul(foam).mul(warp.mul(.56).add(grain).add(1).max(.08)).mul(light).mul(gain);
  }

  const phase0 = 6.28 * g.move.rate;
  function animate(t: number) {
    time.value = t;
    if (attached) return;
    // The helix rolls as it progresses. Unattached particles drift passively.
    const helix = kind === 'helix';
    const pass = t * (helix ? .32 : .19);
    const yaw = Math.sin(pass + phase0) * .18 + Math.sin(pass * .49) * .11;
    root.rotation.set(helix ? .29 * t : .15 * Math.sin(.22 * t),
      .16 * Math.sin(pass * .86), yaw);
    root.position.set(.063 * Math.sin(pass), .046 * Math.cos(pass * .74 + phase0), .03 * Math.cos(pass));
  }

  return { root, animate, diameter, focus, bedColour, floor: attached ? floor : undefined,
    dispose() {
      shadow?.map.dispose();
      geometry.dispose();
      body.dispose();
    },
  };
}

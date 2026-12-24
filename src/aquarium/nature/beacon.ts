import { DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, cameraPosition, cos as cosine, mix, normalWorld, normalize, positionGeometry, positionWorld, sin as wave, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import type { Fresh } from '../catalog';
import { current, vibration } from '../current';
import { lamp, seconds } from '../light';
import { grain } from './daylight';
import { PI, Surface, cos, max, min, sin, step } from './field';
import { ember, evening } from './nightfall';
import { withinPanes } from './planting';

type Point = [number, number, number];
const STALK = 0, SKIN = 1, THREAD = 2, HEART = 3;

/** The one great animal of a planted Ignota tank: a lantern of thin flesh on a stalk that stands in the ground.
 * In the whorl it is a closed fruit of light. Over the clearing it is a bell that hangs from its own bow. */
export function beacon(layout: Fresh, terrain: (x: number, z: number) => number) {
  const { at: [cx, cy, cz], colour } = evening()!.hearth!, bell = layout === 'ryuboku', lobes = 13;
  const s = new Surface(), give: number[] = [];
  const put = (p: Point, a: number, t: number, kind: number, sway: number) => { s.position.push(...p); s.traits.push(a, t, kind, 0); give.push(sway); };
  const foot: Point = bell ? [1.86, 0, -0.95] : [2.42, 0, -0.42];
  foot[1] = terrain(foot[0], foot[2]) - 0.07;
  const top = bell ? cy + 0.62 : cy - 0.36, big = bell ? 0.44 : 0.37;
  // A curve of the third degree from the ground to the neck.
  const [b, c]: Point[] = bell ? [[2.35, cy + 0.55, -0.95], [1.2, cy + 1.75, -0.5]] : [[2.7, foot[1] + 0.34, -0.45], [2.06, top - 0.3, cz]], neck: Point = [cx, top, cz];
  const line = (t: number) => foot.map((v, i) => (1 - t) ** 3 * v + 3 * t * (1 - t) ** 2 * b[i] + 3 * t * t * (1 - t) * c[i] + t ** 3 * neck[i]) as Point;
  const tube = (path: (t: number) => Point, girth: (t: number) => number, kind: number, cols: number, rows: number, sway: (t: number) => number) => s.grid(cols, rows, (u, t) => {
    const p = path(t), q = path(t + 1e-3), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]) || 1, a = 2 * PI * u;
    // One side vector is level with the picture, the other stands across both.
    const flat = Math.hypot(d[0], d[1]) || 1, nx = -d[1] / flat, ny = d[0] / flat, bx = -(ny * d[2]) / l, by = (nx * d[2]) / l, bz = (d[0] * ny - d[1] * nx) / l, r = girth(t);
    put([p[0] + r * (nx * cos(a) + bx * sin(a)), p[1] + r * (ny * cos(a) + by * sin(a)), p[2] + r * bz * sin(a)], a, t, kind, sway(t));
  });
  const loose = bell ? 0.42 : 0.1;
  tube(line, (t) => big * (bell ? 0.115 - 0.06 * t + 0.09 * (1 - t) ** 7 + 0.05 * t ** 14 : 0.17 - 0.07 * t + 0.12 * (1 - t) ** 6 + 0.1 * t ** 10), STALK, 14, 54, (t) => loose * t * t);
  if (bell) {
    // It hangs a little askew, no two of its lobes alike. Down the outside to the lip, over it, and up again inside.
    const askew = 0.2;
    const hang = (x: number, y: number, z: number): Point => [cx + x * cos(askew) - y * sin(askew), top + x * sin(askew) + y * cos(askew), cz + z];
    s.grid(150, 64, (u, t) => {
      const a = 2 * PI * u, down = min(1, t / 0.66), back = max(0, (t - 0.66) / 0.34), w = down - 0.94 * back;
      const petal = cos(lobes * a + 0.7 * sin(2 * a + 1)), own = 0.6 + 0.4 * sin(3 * a + 0.6), edge = w ** 7;
      const swell = 0.12 * (1 - w) + sin((PI / 2) * min(1, 1.12 * w) ** 0.95) * (1 - 0.13 * step(0.72, 0.93, w)) + 0.24 * edge, rib = 1 + (0.045 * step(0.15, 0.6, w) + 0.1 * own * edge) * petal + 0.05 * sin(2 * a + 5 * w);
      const long = 0.82 * (w + 0.09 * own * petal * edge) * (1 + 0.1 * sin(a + 2) + 0.07 * sin(2 * a)), r = big * swell * rib * (1 - 0.05 * back);
      put(hang(r * cos(a), -long - 0.01 * back, r * sin(a)), a, t, SKIN, loose);
    });
    s.grid(30, 24, (u, t) => { const a = 2 * PI * u, r = 0.13 * sin(PI * t) ** 0.7 * (1 + 0.12 * cos(5 * a + 4 * t)); put(hang(r * cos(a), -0.3 - 0.46 * t, r * sin(a)), a, t, HEART, loose); });
    for (let i = 0; i < 17; i++) {
      const a = (2 * PI * (i + 0.35 * sin(i * 5.1))) / 17, long = 0.3 + 0.75 * sin(i * 2.4) ** 2, ring = big * (0.98 + 0.1 * sin(i));
      tube((t) => { const [x, y, z] = hang(cos(a) * ring, -0.79, sin(a) * ring); return [x - 0.07 * cos(a) * t + 0.035 * sin(4 * t + i) * t, y - long * t, z - 0.07 * sin(a) * t + 0.03 * sin(5 * t + 2 * i) * t]; }, (t) => 0.0055 * (1 - 0.5 * t) * (1 + 1.4 * max(0, cos(t * long * 60)) ** 6) + 0.011 * step(0.95, 1, t) * (1 - step(0.985, 1, t)), THREAD, 5, 72, (t) => loose + 0.5 * t * t * long);
    }
  } else {
    // A net of flesh round its light. The skin is cut where the shader finds a cell.
    s.grid(120, 84, (u, t) => {
      const a = 2 * PI * u, w = sin(PI * t) ** 0.78, r = max(big * w * (1 + 0.06 * sin(2 * a + 1) * w + 0.05 * sin(3 * a + 4 * t)) * (0.94 + 0.16 * t), 0.062 * step(0.22, 0.02, t));
      put([cx + r * cos(a) - 0.05 * t * t, top + 2.12 * big * t, cz + r * sin(a)], a, t, SKIN, loose);
    });
    s.grid(40, 30, (u, t) => { const a = 2 * PI * u, r = 0.155 * sin(PI * t) ** 0.75 * (1 + 0.14 * cos(4 * a + 5 * t)); put([cx + r * cos(a), cy - 0.2 + 0.42 * t, cz + r * sin(a)], a, t, HEART, loose); });
  }
  const geometry = s.geometry();
  geometry.setAttribute('give', new Float32BufferAttribute(give, 1));
  const p = positionGeometry as N, q = attribute('traits', 'vec4') as N, sway = attribute('give', 'float') as N;
  const flow = current(vec3(cx, cy, cz) as N), tremor = vibration(flow, sway.mul(3), q.y, 0.7, 1.6);
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.positionNode = withinPanes(p.add(flow.add(vec3(tremor.mul(0.3), 0, tremor.mul(0.22))).mul(sway) as N));
  const face = normalWorld as N, view = normalize((cameraPosition as N).sub(positionWorld)) as N, facing = face.dot(view).abs() as N;
  const is = (kind: number): N => smoothstep(0.4, 0.6, q.z.sub(kind).abs()).oneMinus() as N;
  const sky = face.y.mul(0.5).add(0.5) as N, cell = grain(vec2(q.x.mul(0.19), q.y.mul(0.62))) as N, fine = grain(vec2(q.x.mul(0.8), q.y.mul(2.3))) as N;
  // Wet flesh in the blue of the evening.
  const flesh = mix(vec3(0.1, 0.035, 0.1), vec3(0.3, 0.15, 0.2), fine.r).mul(sky.mul(1.5).add(0.25)).add(facing.oneMinus().pow(3).mul(vec3(0.12, 0.2, 0.42))).mul(lamp as N) as N;
  const warm = vec3(...colour) as N, rose = vec3(0.62, 0.075, 0.1) as N;
  let skin: N, lit = is(HEART).mul(-0.9).add(1) as N;
  if (bell) {
    // Dark where it hangs from its stalk, more and more light towards the mouth, with fine muscle along it and pores near the lip.
    const down = q.y.div(0.66).min(1) as N, inner = smoothstep(0.66, 0.72, q.y) as N;
    const muscle = cosine(q.x.mul(lobes * 4).add(cell.g.mul(9))).mul(0.5).add(0.5) as N, seam = smoothstep(0.8, 1, cosine(q.x.mul(lobes).add(q.x.mul(2).add(1).sin().mul(0.7))).mul(-0.5).add(0.5)) as N;
    const deep = down.pow(2.4).mul(facing.mul(0.75).add(0.2)).mul(muscle.mul(0.34).add(0.74)).mul(seam.mul(-0.5).add(1)) as N;
    const spots = smoothstep(0.62, 0.74, fine.b).mul(smoothstep(0.3, 0.8, down)) as N;
    skin = mix(rose, warm, deep.mul(1.2).min(1)).mul(deep.mul(0.8).add(0.035).add(spots.mul(0.3)).add(inner.mul(0.3))).mul(cell.r.mul(0.7).add(0.62)) as N;
  } else {
    const row = q.y.mul(9.5).add(cell.g.sub(0.5).mul(1.5)) as N, wide = q.y.mul(PI).sin() as N;
    const d = vec2(q.x.mul(13 / (2 * PI)).add(row.floor().mul(0.5)).add(cell.r.sub(0.5).mul(0.7)).fract().sub(0.5).mul(wide.mul(0.35).add(0.75)), row.fract().sub(0.5)).length() as N;
    const cut = smoothstep(0.12, 0.3, q.y).mul(smoothstep(1, 0.86, q.y)).mul(0.36).add(0.02) as N, net = is(SKIN);
    material.opacityNode = mix(1, smoothstep(cut.sub(0.02), cut.add(0.02), d), net) as N;
    material.alphaTest = 0.5;
    // Far wall or near one: the far one is lit in full, the near one only along the edges of its cells.
    const away = smoothstep(-0.05, 0.05, positionWorld.sub(vec3(cx, cy, cz)).dot(view)) as N, lip = smoothstep(cut.add(0.13), cut, d) as N;
    skin = mix(warm.mul(facing.mul(0.3).add(0.22)), mix(rose, warm, lip).mul(lip.pow(1.5).mul(0.85).add(0.07).add(facing.oneMinus().pow(2).mul(0.12))), away).mul(fine.r.mul(0.5).add(0.72)) as N;
    lit = lit.mul(mix(1, away.mul(0.8).add(0.2), net)) as N;
  }
  const drop = cosine(q.y.mul(60)).max(0).pow(6) as N, run = wave(q.y.mul(9).add((seconds as N).mul(0.8)).add(q.x)).mul(0.35).add(0.65) as N;
  const glow = skin.mul(is(SKIN))
    .add(warm.mul(is(STALK)).mul(smoothstep(0.6, 1, q.y).pow(2).mul(0.09).add(smoothstep(0.6, 0.72, fine.b).mul(0.3))))
    .add(warm.mul(is(THREAD)).mul(drop.mul(run).mul(0.95).add(0.07)))
    .add(warm.mul(1.1).mul(is(HEART)).mul(facing.mul(0.6).add(0.5)).mul(cell.r.mul(0.6).add(0.7)));
  material.colorNode = flesh.mul(lit).add(glow.mul(ember()));
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Lumina magna';
  return mesh;
}

import { BufferAttribute, Vector3, type BufferGeometry } from 'three/webgpu';
import { fishForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import { Body, smooth, type Part } from './parts';
import type { Plan, Ring } from './plans';
import { oklch, type Palette } from './palette';

const { abs, cos, sin, PI, sqrt } = Math;
const tau = 2 * PI;
const bell = (x: number) => Math.exp(-x * x);

// A fold rises quickly at its leading edge and trails off more slowly.
// At both ends its height and its first derivative are zero.
function fan(u: number, start: number, peak: number, end: number) {
  return smooth(start, peak, u) * (1 - smooth(peak, end, u));
}

export function pisces(g: Genome): Plan {
  const form = fishForm(g), p = g.plan;
  const sail = form === 'sail', wing = form === 'wing', ribbon = form === 'ribbon', moon = form === 'moon';
  const L = 3.65 + .68 * p.size;
  const depth = (moon ? .263 : sail ? .133 : wing ? .101 : .062) * (.87 + .25 * p.tall);
  const breadth = (moon ? .082 : sail ? .071 : wing ? .089 : .049) * (.87 + .25 * p.flare);
  const eye = moon ? .135 : ribbon ? .102 : wing ? .11 : .14;
  const eyeAngle = moon ? .235 : wing ? .47 : .34;
  const diameter = (ribbon ? .044 : moon ? .082 : .061) * (.87 + .2 * p.count);
  const tailDepth = ribbon ? .082 : moon ? .095 : .13 + .057 * p.skirt;
  const fork = (moon ? -.025 : ribbon ? .178 : wing ? .131 : .079) * (.72 + .46 * p.lean);
  const rays = 12 + Math.floor(9 * p.ribs);
  const rows = 240, sides = 128;

  // Cross sections run up the near flank, over the back, under the belly
  // and back to the same place. One section supplies both faces of every fin.
  function section(u: number) {
    const fanTail = smooth(.765, 1, u);
    const lip = (moon ? .009 : .015) * bell((u - .014) / .021);
    const forehead = smooth(.035, moon ? .144 : .21, u);
    const torso = sqrt(1 - Math.max(0, 1 - u / (moon ? .308 : ribbon ? .193 : .245)) ** 2)
      * (1 - smooth(moon ? .381 : ribbon ? .21 : .304, .79, u));
    const head = (lip + .018 * (1 - forehead)) * sqrt(smooth(0, .012, u));
    const neck = (.024 + .014 * p.gap) * smooth(.36, .71, u);
    const width = (breadth * torso + .42 * neck + .52 * head) * sqrt(1 - fanTail * fanTail);
    // The head of a moonfish is one round line from lip to back, as a discus has it: a step at the forehead cut it into straight sides.
    const brim = moon ? .72 + .28 * sin(Math.min(u / .3, 1) * PI / 2) : .53 + .47 * forehead;
    const height = depth * torso * brim + neck + .62 * head;
    const axis = (moon ? -.018 : .014) * sin(u * PI) + (wing ? .009 : sail ? -.037 : .002) * bell(u / .119)
      + (ribbon ? .043 * sin(u * 7) : 0);
    const dorsal = sail ? (.245 + .115 * p.reach) * fan(u, .18, .299, .754) * (.91 + .09 * cos(34*u + 1.9))
      : wing ? .086 * fan(u, .39, .61, .76)
      : ribbon ? (.054 + .039 * p.reach) * fan(u, .135, .18, .91) * (.75 + .25 * cos(48 * u)) + .105 * fan(u, .115, .151, .327)
      : (.07 + .046 * p.reach) * fan(u, .287, .515, .755);
    const ventral = moon ? .09 * fan(u, .28, .50, .76)
      : sail ? .121 * fan(u, .36, .61, .77)
      : ribbon ? .046 * fan(u, .22, .31, .81) : .05 * fan(u, .44, .63, .79);
    const span = wing ? (.29 + .10 * p.fringe) * fan(u, .183, .348, .72) * (.925 + .075 * cos(37*u))
      : moon ? .115 * fan(u, .214, .351, .6)
      : ribbon ? .11 * fan(u, .153, .24, .41) : .133 * fan(u, .215, .359, .536);
    return { fanTail, axis, height, width, dorsal, ventral, span };
  }
  let last = -1, profile: ReturnType<typeof section>;
  // Values cached for the aux and longitude calls immediately after each sample.
  let film = 0, rib = 0, flap = 0, ripple = 0, latitude = 0;
  const part: Part = {
    role: 'body', rows, sides, ownG: true,
    bound: { x: 0, y: 0, z: 0, r: .84 * L },
    // The fish has no scattered coat or neighbours to make room for.
    sd: () => Infinity,
    longitude: () => latitude,
    aux(_u, _angle, out) {
      out[0] = film; out[1] = rib; out[2] = flap; out[3] = ripple;
    },
    sample(u, a, s) {
      if (last !== u) { profile = section(u); last = u; }
      const { height, width, axis, dorsal, ventral, span, fanTail } = profile;
      const y = sin(a), z = cos(a), side = Math.sign(z);
      const back = y >= 0;
      const web = back ? dorsal : ventral;
      const fold = abs(y) ** 38, blade = abs(z) ** 25;
      const flank = span * blade;
      const tail = fanTail * tailDepth;
      const high = web * fold;
      const hand = back ? 1 : -1;
      const phase = tau * (rays * (u + .012 * sin(8 * u)) + .32 * fold);
      const mantle = high * (1 + .024 * cos(phase) + .073 * cos(phase * .25 + .3));
      const pinion = flank * (1 + .045 * sin(u * 84 + blade) + .008 * cos(phase));

      // Shear the fan by height. The trailing edge is a single curved line
      // shared by the two faces, including at the fork.
      const seal = smooth(.745, .865, u);
      const relative = (axis - (ribbon ? .022 : 0) + y * (height + tail)) / (.024 + .014 * p.gap + tailDepth);
      const forkX = fork * seal * (relative * relative + .08 * relative);
      const tailRay = (7 + 3 * p.ribs) * y + .21 * sin(4 * y) + .25 * fanTail;
      const tailFlute = .0028 * sin(tau * tailRay) * fanTail;
      const orbit = sqrt((u - eye) ** 2 + ((y - sin(eyeAngle)) * height) ** 2) / diameter;
      const brow = .12 * bell((orbit - .546) / .151) - .053 * bell(orbit / .56);
      const d = u - eye - .078 - .019 * y + .05 * y * y;
      const gill = (bell(d / .009) + .54 * bell((d + .022) / .006)) * (1 - y*y);
      const jaw = bell((y + .14 + 2.7 * u - 39 * u*u) / .088) * (1 - smooth(.018,.085,u));
      const tip = smooth(.015, 1, fanTail);
      // The fold itself is thick at the root. Only the thin outer web flutes.
      const arch = .0032 * sin(phase) * high / (.042 + high);
      const pz = z * width * (1 + brow - .089 * gill - .117 * jaw)
        + side * pinion + arch + tailFlute;
      const py = axis + height * y * (1 - .19 * jaw - .54 * blade * smooth(.015,.118,span)) + hand * mantle
        + y * tail - pinion * (wing ? .27 : .59) + .18 * pinion * sin(9 * pinion);
      const sweep = wing ? .72 : .93;
      const px = .5 - u - sweep * pinion - .37 * mantle - forkX
        - .004 * jaw * smooth(0,.025,u);
      s.px = L * px; s.py = L * py; s.pz = L * pz;
      s.cx = L * (.5 - u); s.cy = L * axis; s.cz = 0;
      s.g = u; s.f = 1;
      const crest = fold * smooth(0,.045,web), fluke = blade * smooth(.004,.122,span);
      film = Math.max(crest, fluke, tip);
      rib = u > .786 ? tailRay : (phase / tau) * (1.15 + .41 * g.pattern.speck)
        + .17 * sin(17*u) + .63 * fluke;
      flap = L * pinion * fluke * (wing ? .37 : .3);
      ripple = L * (mantle * crest * .136 + fanTail * (.018 + .021 * y * y));
      latitude = y;
      s.r = L * Math.max(.0015, width * (1 - .96 * film));
      // Only the eyes sample this frame. The skin normals come from the welded mesh.
      s.nx = .23; s.ny = .16; s.nz = side * sqrt(1 - .23 ** 2 - .16 ** 2);
      s.tx = -1; s.ty = s.tz = 0; s.ax = 0; s.ay = z; s.az = -y;
      s.lu = L; s.la = L * Math.max(height, width);
      return s;
    },
  };
  const body = new Body([part], { origin: new Vector3(.5 * L,0,0), dir: new Vector3(-1,0,0), length: L });
  const eyeSize = L * diameter;
  const rings: Ring[] = [-1, 1].map(side => ({
    part: 0, u: eye, count: 1, phase: side > 0 ? eyeAngle : PI - eyeAngle,
    kind: 'bead', slot: 1, tone: 4, width: eyeSize, length: eyeSize, ragged: 0,
    axis(s, out) { out[0] = s.nx; out[1] = s.ny; out[2] = s.nz; },
  }));
  return {
    kind: 'swimmer', mode: 'swim', body, zones: [{ kind: null, slot: 0, carpet: false }],
    zoneAt: (_s, _u, _a, out) => { out[0] = 1; }, rings, frills: [],
    budget: 20, room: false, family: 'pisces', oddity: form, clear: .31,
  };
}

// Close the nose, pair the caudal lips and weld the periodic longitude.
// No separate fin meshes or hidden intersections at the shoulders.
export function closeFish(geometry: BufferGeometry, part: Part) {
  const n = part.sides, stride = n + 1, last = part.rows * stride;
  function weld(i: number) {
    if (i < stride) return 0;
    const j = i % stride;
    if (i >= last && j > n / 4 && j <= 3 * n / 4) return last + (n * 1.5 - j) % n;
    return j === n ? i - n : i;
  }
  const ids = geometry.index!.array;
  let count = 0;
  for (let i = 0; i < ids.length; i += 3) {
    const a = weld(ids[i]), b = weld(ids[i+1]), c = weld(ids[i+2]);
    if (a === b || b === c || c === a) continue;
    ids[count++] = a; ids[count++] = b; ids[count++] = c;
  }
  geometry.setIndex(new BufferAttribute(ids.slice(0, count), 1));
  geometry.computeVertexNormals();
}

export function fishPalette(palette: Palette, g: Genome) {
  const h = g.palette.hue;
  const accent = h + (g.plan.lean < .5 ? 1 : -1) * (87 + 89 * g.pattern.warp);
  palette.skin.copy(oklch(.47 + .118 * g.palette.light, .19, h));
  palette.mark.copy(oklch(.79, .18, h + 40));
  palette.tip.copy(oklch(.8, .214, accent));
  palette.pale.copy(oklch(.952, .065, accent + 28));
  palette.inner.copy(oklch(.59, .176, accent - 11));
}

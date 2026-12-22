import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three/webgpu';

/**
 * The fused corolla in docs/flora-specs/maw.txt. Model in units of one mouth
 * diameter. The outside and the throat share their rim vertices with the lobes:
 * there is no separate ring under the hooks, even when viewed from inside.
 */
type Rand = (i: number, slot: number) => number;
const tau = 2 * Math.PI;
const sector = 6;
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Uniform Catmull-Rom interpolation, endpoints clamped. */
function sample(points: number[][], t: number): number[] {
  const x = t * (points.length - 1), i = Math.floor(x), f = x - i;
  const a = points[Math.max(i - 1, 0)], b = points[i];
  const c = points[Math.min(i + 1, points.length - 1)], d = points[Math.min(i + 2, points.length - 1)];
  return b.map((v, j) => v + f * 0.5 * (c[j] - a[j] + f * (2 * a[j] - 5 * v + 4 * c[j] - d[j]
    + f * (3 * (v - c[j]) + d[j] - a[j]))));
}

const outside = [[.095,-1.64],[.115,-1.43],[.148,-1.15],[.185,-.84],[.227,-.54],[.269,-.29],[.32,-.1],[.344,-.025],[.344,0]];
const inside = [[0,-.56],[.055,-.54],[.105,-.47],[.145,-.33],[.196,-.19],[.248,-.075],[.285,0]];
const curl = [[.315,0,.114,.058],[.34,.055,.112,.078],[.382,.09,.106,.081],[.43,.095,.094,.077],
  [.48,.067,.084,.068],[.509,.022,.074,.061],[.514,-.028,.056,.049],[.507,-.064,.036,.035],[.497,-.077,0,0]];

/** How the lobes stand round the mouth: hooked over the lip, upright spikes, folded inwards, long and drooping. */
const curls: Record<Corolla['lobe'], number[][]> = {
  hooks: curl,
  spikes: [[.315,0,.114,.058],[.336,.06,.112,.074],[.362,.13,.1,.076],[.387,.2,.086,.07],[.405,.27,.07,.06],[.413,.34,.054,.048],[.408,.4,.038,.036],[.4,.45,.022,.022],[.394,.47,0,0]],
  teeth: [[.315,0,.114,.058],[.334,.05,.106,.07],[.334,.1,.09,.068],[.314,.145,.074,.06],[.28,.178,.06,.05],[.24,.194,.046,.04],[.2,.192,.034,.03],[.165,.178,.02,.02],[.15,.17,0,0]],
  straps: [[.315,0,.114,.05],[.355,.07,.12,.05],[.44,.12,.13,.045],[.54,.13,.132,.042],[.64,.1,.122,.038],[.72,.03,.1,.034],[.77,-.07,.072,.03],[.79,-.17,.04,.024],[.79,-.21,0,0]],
};

/** One plant's build: every flower and leaf of it shares these. */
export interface Corolla {
  lobe: 'hooks' | 'spikes' | 'teeth' | 'straps';
  lobes: number;
  /** Swelling of the tube below the lip, as a share of its radius: a trumpet at 0, a pitcher at 0.6. */
  belly: number;
  /** Stripes down the tube, 0 to 1. */
  stripe: number;
  foot: string; mid: string; lip: string; throat: string; inner: string; shoulder: string; tip: string;
}

/** The rosette under it. */
export interface Rosette { outer: number; inner: number; length: number; width: number; lift: number; dark: string; pale: string; hair: string }

class Surface {
  xyz: number[] = [];
  tint: number[] = [];
  uv: number[] = [];
  index: number[] = [];
  vertex(p: Vector3, c: Color, u: number, v: number) {
    const i = this.xyz.length / 3;
    this.xyz.push(p.x, p.y, p.z);
    this.tint.push(c.r, c.g, c.b);
    this.uv.push(u, v);
    return i;
  }
  connect(low: number[], high: number[]) {
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length;
      this.index.push(low[i], high[i], low[j], low[j], high[i], high[j]);
    }
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('pigment', new Float32BufferAttribute(this.tint, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

export function corolla(rand: Rand, flower: number, height: number, diameter: number, lean: number, form: Corolla) {
  const lobes = form.lobes, around = lobes * sector, curl = curls[form.lobe], narrow = Math.min(1.35, 16 / lobes);
  const surface = new Surface();
  const radius = Math.tan(lean);
  const phase = rand(flower, 135) * tau;
  const foot = new Color(form.foot), mid = new Color(form.mid), lip = new Color(form.lip);
  const throat = new Color(form.throat), inner = new Color(form.inner);
  const shoulder = new Color(form.shoulder), ivory = new Color(form.tip);
  // In a vertical plane the normal of the centreline is its rotation-minimizing
  // frame. The entire funnel follows the same bend, including the hidden floor.
  function bend(x: number, y: number, z: number) {
    const t = Math.max(0, y / height);
    const theta = Math.atan(radius * t ** 1.25);
    return new Vector3(x, y - z * Math.sin(theta), height * radius * t ** 2.25 / 2.25 + z * Math.cos(theta));
  }
  function wall(profile: number[][], rows: number, cavity: boolean) {
    let prev: number[] = [];
    for (let row = 0; row <= rows; row++) {
      const [r, h] = sample(profile, row / rows);
      const y = cavity ? height + h * diameter : height + h * (height + .065 * diameter) / 1.64;
      const t = Math.max(0, y / height);
      const colour = cavity ? throat.clone().lerp(inner, ease((h + .54) / .4)).lerp(lip, ease((h + .1) / .12))
        : foot.clone().lerp(mid, ease(t * 1.6)).lerp(lip, ease((t - .48) * 1.9));
      const swell = cavity ? 1 : 1 + form.belly * Math.sin(Math.PI * ease(t * 1.02)) ** 2;
      const ring: number[] = [];
      for (let i = 0; i < around; i++) {
        const a = (i - sector / 2) * tau / around;
        const rib = Math.cos(lobes * a + h * .65);
        const lilt = Math.sin(3 * a + phase) * .016 + .008 * rib;
        const width = r * swell * (.88 + .12 * ease((t - .62) * 3)) + (cavity ? -.008 : .003 + .003 * t) * rib * ease(r / .1);
        const p = bend(1.025 * Math.cos(a) * width * diameter, y + diameter * lilt * ease(t) * ease(r / .1),
          Math.sin(a) * width * diameter);
        const c = colour.clone().multiplyScalar((.94 + .06 * rib) * (cavity ? .2 + .8 * ease((h + .27) / .27) : .72 + .28 * ease(t * 3)));
        if (!cavity) c.lerp(inner, form.stripe * .75 * ease((Math.cos(lobes * a) - .2) * 2) * ease(t * 2.5));
        ring.push(surface.vertex(p, c, 0, cavity ? h * 3 : 1 - t));
      }
      if (row) {
        if (cavity) surface.connect(ring, prev);
        else surface.connect(prev, ring);
      }
      prev = ring;
    }
    return prev;
  }
  const outer = wall(outside, 28, false), innerRim = wall(inside, 22, true);
  for (let i = 0; i < lobes; i++) {
    const id = flower * lobes + i;
    const a = i * tau / lobes, ca = Math.cos(a), sa = Math.sin(a);
    const stretch = .89 + .20 * rand(id, 136), rise = .77 + .53 * rand(id, 137);
    const breadth = narrow * 1.02 + .13 * rand(id, 138), leanSide = (rand(id, 139) - .5) * .05;
    const twist = (rand(id, 140) - .5) * .28;
    // Six outer edges and six inner edges, with a common radial edge at each
    // cleft, turn into a single closed elliptical cross section above the lip.
    let prev: number[] = [];
    for (let j = 0; j <= sector; j++) prev.push(outer[(i * sector + j) % around]);
    for (let j = sector; j >= 0; j--) prev.push(innerRim[(i * sector + j) % around]);
    for (let k = 1; k <= 18; k++) {
      const t = k / 18;
      const [r, y, w, d] = sample(curl, t);
      const [r0, y0] = sample(curl, t - .001), [r1, y1] = sample(curl, Math.min(1, t + .001));
      const turn = Math.atan2(stretch * (r1 - r0), rise * (y1 - y0));
      const ring: number[] = [];
      for (let j = 0; j < prev.length; j++) {
        const angle = (j - sector / 2) * tau / prev.length + t * twist;
        const normal = .5 * d * Math.cos(angle);
        const side = .5 * breadth * w * Math.sin(angle) + leanSide * t;
        const radial = .315 + stretch * (r - .315) + normal * Math.cos(turn);
        const h = rise * y - normal * Math.sin(turn) + Math.sin(3 * a + phase) * .016;
        const p = bend((ca * radial - sa * side) * diameter * 1.025, height + h * diameter, (sa * radial + ca * side) * diameter);
        const c = lip.clone().lerp(shoulder, ease(t * 1.7)).lerp(ivory, ease((t - .23) * 1.5));
        ring.push(surface.vertex(p, c, t, a + phase));
      }
      surface.connect(prev, ring);
      prev = ring;
    }
  }
  return surface.geometry();
}

/** Two staggered ranks of channelled, felted leaves. Each hair grows on the
 * upper face of its own leaf, so the silhouette breaks up even in profile. */
export function rosetteGeometry(rand: Rand, diameter: number, form: Rosette) {
  const surface = new Surface();
  const silver = new Color(form.hair);
  const widths = [[.25],[.55],[.9],[1],[.88],[.55],[.06]];
  for (let i = 0; i < form.outer + form.inner; i++) {
    const inner = i >= form.outer;
    const a = tau * (inner ? (i - form.outer + .5) / form.inner : i / form.outer) + (rand(i, 142) - .5) * .082;
    const ca = Math.cos(a), sa = Math.sin(a);
    const length = ((inner ? .35 : .63) + rand(i, 143) * .16) * form.length;
    const width = ((inner ? .182 : .225) + rand(i, 144) * .036) * form.width;
    const lift = (inner ? .417 : .059) + rand(i, 145) * .12 + form.lift;
    function blade(t: number, angle: number) {
      const w = sample(widths, t)[0];
      const r = inner ? .27 + length * t * (.52 + t * .41) : .24 + length * t;
      const x = .5 * width * w * Math.sin(angle) + .019 * Math.sin(a * 7) * t;
      const h = -.038 + t * lift + ((.116 + .081 * rand(i, 151)) * Math.sin(t * Math.PI) - .04 * t) * (inner ? .77 : 1);
      const y = h + w * (.051 * Math.cos(angle) + .006 * Math.sin(angle) ** 2) + .15 * x * t;
      return new Vector3(r * ca - x * sa, y, r * sa + x * ca).multiplyScalar(diameter);
    }
    let prev: number[] = [];
    for (let row = 0; row <= 16; row++) {
      const t = row / 16;
      const c = new Color(form.dark).lerp(new Color(form.pale), t);
      const ring: number[] = [];
      for (let j = 0; j < 10; j++) ring.push(surface.vertex(blade(t, j * tau / 10), c, 0, t));
      if (row) surface.connect(ring, prev);
      prev = ring;
    }
    for (let n = 0; n < 113; n++) {
      const id = i * 113 + n;
      const t = rand(id, 146), angle = (rand(id, 147) - .5) * 3.7;
      const p = blade(t, angle);
      const l = diameter * (.011 + .013 * rand(id, 148));
      const tip = p.clone().addScaledVector(new Vector3(.4 * ca - Math.sin(angle) * sa, Math.cos(angle), .4 * sa + Math.sin(angle) * ca), l);
      const w = diameter * .003;
      surface.index.push(surface.vertex(p.clone().add(new Vector3(-w * ca, 0, -w * sa)), silver, 1, t),
        surface.vertex(p.clone().add(new Vector3(w * ca, 0, w * sa)), silver, 1, t), surface.vertex(tip, silver, 1, t));
    }
  }
  return surface.geometry();
}

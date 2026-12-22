import type { Species } from './species';
import { night } from './nature/nocturne';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three/webgpu';
import { fishForm } from '../genome/collection';
import type { Genome } from '../genome/genome';
import { measure, plateOf } from './specimen';
import { cast } from './cast';

const { sin, cos, abs, sqrt, PI, min, max } = Math;
const TAU = PI * 2;
const bell = (q: number) => Math.exp(-q * q);
const step = (a: number, b: number, x: number) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Snout, supraorbital ridge, shoulder, viscera, lateral muscle and caudal peduncle.
// The three lofts below are independent. Coordinates run aft in body lengths.
const at = [0, 0.012, 0.04, 0.09, 0.15, 0.22, 0.32, 0.43, 0.55, 0.66, 0.73, 0.785, 0.817];
const forms = {
  ember: {
    upper: [-9, 7, 32, 65, 89, 109, 122, 119, 92, 67, 48, 41, 34],
    lower: [-9, -35, -61, -91, -108, -115, -115, -107, -87, -54, -39, -32, -27],
    girth: [0, 12, 24, 39, 51, 62, 68, 58, 47, 29, 19, 11, 4],
    eye: [.088,.003,.036],
    hinge: .201,
  },
  rummy: {
    upper: [-6, 16, 36, 59, 77, 89, 93, 92, 75, 56, 44, 39, 35],
    lower: [-6, -24, -42, -57, -67, -79, -86, -78, -65, -43, -31, -29, -27],
    girth: [0, 14, 24, 33, 38, 43, 46, 44, 36, 24, 14, 9, 3],
    eye: [.089,.014,.029],
    hinge: .177,
  },
  cardinal: {
    upper: [-9, 7, 35, 59, 76, 92, 103, 105, 82, 62, 46, 41, 37],
    lower: [-9, -23, -44, -66, -81, -94, -109, -105, -87, -58, -40, -35, -31],
    girth: [0, 13, 23, 35, 45, 51, 56, 51, 39, 26, 15, 11, 4],
    eye: [.094,.01,.033],
    hinge: .194,
  },
  moon: {
    upper: [-35, -18, 21, 81, 133, 165, 181, 179, 151, 105, 69, 58, 51],
    lower: [-35, -61, -95, -132, -157, -175, -182, -171, -132, -79, -46, -42, -37],
    girth: [0, 20, 31, 45, 58, 65, 68, 65, 52, 32, 21, 14, 3],
    eye: [0.142, 0.062, 0.028],
    hinge: 0.251,
  },
  sail: {
    upper: [-33, -6, 31, 79, 118, 144, 157, 153, 136, 103, 76, 71, 64],
    lower: [-33, -65, -99, -129, -151, -165, -167, -151, -114, -74, -53, -49, -45],
    girth: [0, 19, 36, 59, 78, 90, 91, 81, 58, 37, 27, 17, 4],
    eye: [0.111, 0.032, 0.031],
    hinge: 0.236,
  },
  wing: {
    upper: [4, 16, 35, 68, 92, 112, 125, 124, 102, 71, 47, 39, 34],
    lower: [4, -19, -49, -84, -116, -136, -141, -127, -97, -59, -39, -36, -30],
    girth: [0, 16, 30, 49, 61, 71, 74, 65, 51, 32, 20, 12, 3],
    eye: [0.107, 0.032, 0.026],
    hinge: 0.216,
  },
  ribbon: {
    upper: [8, 18, 27, 51, 71, 86, 92, 90, 78, 53, 33, 29, 28],
    lower: [8, -8, -28, -57, -81, -95, -99, -88, -64, -42, -31, -27, -24],
    girth: [0, 11, 22, 32, 42, 49, 52, 46, 37, 24, 15, 10, 3],
    eye: [0.106, 0.023, 0.021],
    hinge: 0.199,
  },
};

// Interpolate monotone intervals without bulges at the peduncle or crown.
function loft(values: number[], u: number) {
  const n = at.length - 1;
  let i = 0;
  while (i < n - 1 && u > at[i + 1]) i++;
  const slope = (k: number) => (values[k + 1] - values[k]) / (at[k + 1] - at[k]);
  const tangent = (k: number) => {
    if (!k || k === n) return slope(k ? n - 1 : 0);
    const a = slope(k - 1),
      b = slope(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const d = at[i + 1] - at[i],
    t = min(1, max(0, (u - at[i]) / d));
  const f = t * t * (3 - 2 * t);
  return 0.001 * (values[i] * (1 - f) + values[i + 1] * f + d * t * (1 - t) * ((1 - t) * tangent(i) - t * tangent(i + 1)));
}

export type Tetra = 'cardinal' | 'rummy' | 'ember';
// Keep the snout, operculum, and vertebral landmarks. Redistribute
// muscle and viscera around them for the three nocturnal descendants.
const nocturnal = {
  cardinal: {
    upper: [-18,8,39,74,122,161,186,159,96,54,35,29,24],
    lower: [-18,-34,-57,-88,-122,-161,-188,-160,-91,-47,-29,-23,-18],
    girth: [0,12,26,39,54,62,67,52,34,19,13,8,3],
    eye: [.106,.019,.041], hinge:.211,
  },
  rummy: {
    upper: [5,16,27,41,58,72,77,74,61,41,30,24,18],
    lower: [5,-8,-21,-35,-51,-69,-74,-59,-39,-26,-19,-17,-13],
    girth: [0,9,17,26,37,47,49,42,28,19,12,8,3],
    eye: [.124,.012,.028], hinge:.203,
  },
  ember: {
    upper: [-23,3,47,96,133,149,146,119,78,47,31,26,22],
    lower: [-23,-54,-86,-114,-134,-141,-128,-99,-61,-33,-22,-18,-13],
    girth: [0,21,41,65,77,87,83,61,39,23,16,9,4],
    eye: [.114,.016,.058], hinge:.238,
  },
};
// Fish with a specimen plate are cast from it. The others keep their loft for now.
export const plateId = (tetra?: Tetra, specimen?: Species) =>
  specimen?.id ?? (tetra ? (night ? 'alien-' + tetra : tetra) : '');

export function proportions(g: Genome, tetra?: Tetra, specimen?: Species) {
  const plate = plateOf(plateId(tetra, specimen));
  if (plate) {
    const [eyeX, eyeY, radius] = plate.eye;
    const form = specimen?.form ?? measure(plate, (night ? nocturnal : forms)[tetra!].girth);
    return { form, height: 1, width: 1, eyeX, eyeY, radius, lip: plate.upper[0] };
  }
  const form = specimen?.form ?? (night && tetra ? nocturnal[tetra] : forms[tetra ?? fishForm(g)]),
    plan = g.plan;
  const height = 0.93 + 0.16 * plan.tall,
    width = 0.89 + 0.23 * plan.flare;
  const [x, y, r] = form.eye;
  return {
    form,
    height,
    width,
    eyeX: x + 0.013 * (plan.curve - 0.5),
    eyeY: y * height,
    radius: r * (0.89 + 0.18 * plan.count),
    lip: 0.001 * form.upper[0] * height,
  };
}

export function silhouette(g: Genome, level: 'macro' | 'near' | 'mid' | 'far' = 'macro', tetra?: Tetra, specimen?: Species) {
  const kind = tetra ?? fishForm(g),
    plan = g.plan;
  const moon = kind === 'moon',
    sail = kind === 'sail',
    wing = kind === 'wing',
    ribbon = kind === 'ribbon';
  const { form, height, width, eyeX, eyeY, radius, lip } = proportions(g, tetra, specimen);
  const plate = plateOf(plateId(tetra, specimen));
  if (plate) return cast(plate, form.girth, level, specimen?.id === 'betta' ? 2.6 : specimen?.id === 'guppy' ? 1.8 : 1,
    specimen?.id === 'angel' || specimen?.id === 'honey' ? 3.4 : 1);
  const macro = level === 'macro',
    near = level === 'near',
    far = level === 'far',
    detail = macro || near;
  const res = (a: number, b: number, c: number, d: number) => (macro ? a : near ? b : far ? d : c);
  const position: number[] = [],
    along: number[] = [],
    sockets: number[] = [],
    aux: number[] = [],
    organ: number[] = [],
    index: number[] = [];
  const seams: number[] = [];
  // Each patch shares a skeleton. Webs have two faces and zero thickness.
  function grid(m: number, n: number, sample: (s: number, t: number) => void, web = true) {
    const base = position.length / 3;
    for (let i = 0; i <= m; i++) {
      if (!web) seams.push(base + i * (n + 1), base + i * (n + 1) + n);
      for (let j = 0; j <= n; j++) {
        sample(i / m, j / n);
        // All samples of a ray share the same three-dimensional hinge.
        const root=3*(base+i*(n+1));
        sockets.push(position[root],position[root+1],position[root+2]);
        if (!i || !j) continue;
        const d = base + i * (n + 1) + j,
          a = d - n - 2,
          b = a + 1,
          c = d - 1;
        index.push(a, b, c, b, d, c);
      }
    }
  }
  function vertex(
    u: number,
    y: number,
    z: number,
    h: number,
    x: number,
    b: number,
    region: number,
    film = 0,
    ray = 0,
    flap = 0,
    flutter = 0
  ) {
    position.push(0.5 - u, y, z);
    along.push(max(0,min(1, u)), h);
    aux.push(film, ray, flap, flutter);
    organ.push(x, b, region);
  }
  function section(u: number) {
    const high = loft(form.upper, u) * height,
      low = loft(form.lower, u) * height;
    return { high, low, axis: (high + low) / 2, depth: (high - low) / 2, breadth: loft(form.girth, u) * width };
  }
  const gillEdge = (h: number) => form.hinge + 0.023 * h - 0.093 * h * h + 0.004 * sin(7 * h);
  const jawLine = (u: number) => lip - u * (wing || ribbon || tetra ? 0.27 : 0.06) + u * u * 1.67;
  const widthAt = (u: number, y: number, h: number, breadth: number) => {
    const orbit = Math.hypot(u - eyeX, y - eyeY) / radius;
    const brow = radius * (0.056 * bell((orbit - 1.05) / 0.19) - 0.24 * bell(orbit / 0.88));
    const jaw = bell((y - jawLine(u)) / 0.004) * (1 - step(0.023, 0.068, u));
    const plate = bell((u - gillEdge(h)) / 0.007) * (1 - h * h);
    return max(0.0002, breadth * (1 - 0.148 * jaw - 0.064 * plate) + brow);
  };
  const rows = res(126, 72, 28, 15),
    sides = res(56, 32, 16, 10);
  grid(
    rows,
    sides,
    (s, t) => {
      const u = 0.817 * (0.42 * s + 0.58 * (0.5 - 0.5 * cos(PI * s)));
      const { axis, depth, breadth } = section(u);
      const h = sin(t * TAU),
        y = axis + h * depth;
      const z = cos(t * TAU) * widthAt(u, y, h, breadth);
      const mouth = y - jawLine(u);
      const gape = bell(mouth / 0.0044) * (1 - step(0.006, 0.032, u));
      // Taper the overlap with the caudal membrane along the lateral line.
      const tip = step(.761, .817, u) * h * h * .023;
      vertex(u + 0.0048 * gape - tip, y, z, h, u - gillEdge(h), mouth, 0);
    },
    false
  );
  // A shallow corneal cap conforms to the cheek at each radial sample.
  // Sink the limbus into the orbital rim even on a strongly tapered snout.
  const orbit = section(eyeX), eyeH = (eyeY - orbit.axis) / orbit.depth;
  for (const side of [-1, 1]) {
    grid(
      res(11, 8, 5, 3),
      res(32, 20, 10, 6),
      (s, t) => {
        const b = t * TAU * side, r = s * 1.035;
        const x = r * cos(b), y = r * sin(b);
        const u = eyeX - radius * x, v = eyeY + radius * y;
        const cheek = section(u);
        const h = (v - cheek.axis) / cheek.depth;
        const skin = cheek.breadth * sqrt(max(0, 1 - h * h));
        const dome = radius * (.187 - .158 * r * r - .102 * step(.86, 1.04, r));
        vertex(u, v, side * max(.0001, skin + dome), eyeH, x, y, 1);
      },
      false
    );
    if (detail) {
      // The operculum overlaps a recessed seam. Its free edge breathes
      // independently of the cranium, tapering into the throat.
      grid(res(12, 7, 0, 0), res(34, 16, 0, 0), (s, t) => {
        const h = (2 * t - 1) * 0.79,
          u = gillEdge(h) - 0.059 * (1 - s);
        const { axis, depth, breadth } = section(u);
        const y = axis + h * depth;
        const mask = sin(PI * t) * s * s;
        const z = sqrt(1 - h * h) * widthAt(u, y, h, breadth) + mask * 0.0075 - 0.0017 * (1 - s);
        vertex(u, y, side * z, h, u - gillEdge(h), y - jawLine(u), 0, 0, 0, 0, mask);
      });
    }
  }

  // Each ray starts slightly inside its attachment. The distal margin is
  // scalloped and can trail beyond the last muscle segment.
  function web(u: number, y: number, z: number, h: number, s: number, t: number, region: number, rays: number, flap = 0) {
    const ray = s * rays + 0.067 * sin(s * TAU * 2 + t * 1.4)
      + (tetra ? .147 * sin(PI*t) * sin(4.7*s + .91*region) : 0);
    const flute = detail ? 0.0011 * cos(TAU * ray) * t : 0;
    const fringe = night && tetra ? max(0,u-.87)*.119 + (region===6?.039*t:0) : 0;
    const flexibility = specimen?.id==='betta' ? 2.6 : specimen?.id==='guppy' ? 1.8
      : region===6 && (specimen?.id==='angel'||specimen?.id==='honey') ? 3.4 : 1;
    const wave = flexibility * t * t * ((region === 4 ? 0.034 : region > 4 ? 0.01 : 0.018)+fringe);
    vertex(u, y, z + flute, h, s, t, region, t, ray, flap, wave);
  }
  const opaque = index.length;
  const rays = (moon ? 28 : sail ? 24 : wing ? 25 : 20) + Math.floor((moon ? 2 : sail ? 4 : 3) * plan.ribs);
  if (specimen) {
    const { id, fins, zone } = specimen;
    const [start, end, height, anal, lower, spread, fork, wing] = fins.map(v=>v/1000);
    const paired = ['fire','banggai','mandarin','boesemani'].includes(id);
    const streamer = id==='angel' || id==='honey';
    const long = id==='betta' || id==='guppy';
    const cat = id==='cory' || id==='loach';
    const sucker = zone==='graze';
    // A ray is anchored to the actual outline, including the very deep
    // breast of Carnegiella and the compressed flanks of Pterophyllum.
    function median(a:number,b:number,span:number,top:boolean,first=false) {
      const short = b-a < .19;
      const sign = top ? 1 : -1;
      const rays = short ? 9 : id==='angel' ? 28 : 19;
      grid(res(58,32,16,8),res(14,8,4,2),(s,t)=>{
        const u=a+(b-a)*s;
        const base=top ? section(u).high : section(u).low;
        let crest=short ? (.31+.69*step(0,.14,s))*(1-.92*s**1.52)
          : (.34+.66*step(0,.24,s))*(1-.84*step(.67,1,s));
        let sweep=short ? .107-.06*s : .04+.075*s;
        if (id==='angel') {
          crest=(.08+.92*step(0,.51,s))*(1-.94*step(.48,1,s));
          sweep=.19*step(0,.5,s)-.094*step(.51,1,s);
        } else if (id==='fire' && first) {
          crest=.14+3.9*bell((s-.095)/.129);
          sweep=.042+.09*(1-s);
        } else if (id==='banggai' || id==='mandarin') {
          crest=(.24+.76*step(0,.15,s))*(1-.9*step(.16,1,s));
          sweep=(first?.087:.176)*(1-.43*s);
        } else if(id==='ram' && top) {
          crest+=.69*bell((s-.166)/.036)+.33*bell((s-.08)/.023);
        } else if(long) {
          crest=(.36+.64*step(0,.36,s))*(1-.27*s);
          sweep=.06+.172*s;
        }
        const edge=span*crest*(1+.023*cos(TAU*rays*s));
        web(u+sweep*t,base+sign*(edge*t-.012*(1-t)),.006*t*t*sin(6*s),sign,s,t,top?2:3,rays);
      });
    }
    if(paired){
      const split=start+(end-start)*(id==='fire'?.18:.39);
      median(start,split,height,true,true);
      median(split+.022,end,height*(id==='banggai'?.88:.66),true);
    } else median(start,end,height,true);
    median(anal,anal+Math.min(.722-anal,['sword','guppy','molly','platy','cory','loach','oto','bristle'].includes(id)?.094:.41),lower,false);
    if ((id==='cory'||id==='bristle')&&!far) grid(7,3,(s,t)=>{
      const u=.647+.055*s;
      web(u+.022*t,section(u).high+.041*t*(1-s)-.006*(1-t),0,1,s,t,7,3);
    });
    grid(res(76,41,18,10),res(17,9,5,3),(s,t)=>{
      const v=2*s-1, q=abs(v), peduncle=section(.781);
      const extension=id==='sword' ? .32*step(.79,.95,-v) : 0;
      const tailEnd=1-(fork>0 ? fork*(1-q**1.38)+.023*q**9 : -fork*q*q)
        + extension + (long?.011*sin(37*v):.002)*t*cos(s*TAU*18);
      const lift=spread*(long ? 1.28 : 1)*(.61*v+.39*sin(1.39*v))-.17*extension;
      web(.765+(tailEnd-.765)*t,(peduncle.axis+v*peduncle.depth*.86)*(1-t)+lift*t,
        (long?.019:.002)*sin(v*12+t*2)*t*t,v,s,t,4,long?25:17);
    });
    for (const side of [-1,1]) {
      grid(res(24,16,9,5),res(12,7,4,2),(s,t)=>{
        const u=form.hinge-.006+.033*s, root=section(u);
        const h=id==='hatchet'?.54 : cat||sucker||id==='mandarin'?-.52:-.15;
        const origin=root.axis+h*root.depth;
        const reach=wing*t*(id==='hatchet'?.55+.45*s:.54+.46*sin(PI*(.13+.79*s))**.69);
        const breadth=id==='hatchet' ? .74 : cat||sucker ? .62 : .38;
        const angle=(s-.48)*(id==='hatchet'?.35:1.29);
        web(u+reach*(.86*cos(angle)-.07*s),origin+.029*(s-.5)+reach*(sin(angle)*.78+(id==='hatchet'?.11:-.08)),
          side*(root.breadth*sqrt(1-h*h)-.005+reach*(breadth+.092*sin(PI*t))),h,s,t,5,13,reach*.17);
      });
      if(!far || streamer) grid(res(13,9,5,3),res(21,12,6,4),(s,t)=>{
        const base=(streamer?.265:zone==='open'?.398:.337)+s*(streamer?.012:.048);
        const length=streamer ? (id==='angel'?.414:.313) : id==='hatchet'?.034:.092*(1-.68*s);
        const u=base+length*t*(streamer?.44+.51*t:.82);
        web(u,section(base).low+.012-length*t*(streamer?1:.76),side*(.014+t*(streamer?.076:.046)),-1,s,t,6,streamer?2:7);
      });
      if(detail && (cat||sucker||id==='danio')) {
        const n=id==='bristle'?6:cat?3:id==='danio'?2:1;
        for(let j=0;j<n;j++) grid(5,12,(s,t)=>{
          const base=.014+j*.009, root=section(base), a=s*TAU;
          const r=(id==='bristle'?.005:.0028)*(1-.85*t);
          const tuft=id==='bristle', pivot=tuft?root.high:root.low;
          const length=(.048+.016*j)*(tuft?.63:1);
          // Whiskers and rostral cirri follow the head, not a fin ray.
          vertex(base+length*t*(j===0?-.49:.39+j*.14)+r*cos(a),
            pivot+(tuft?1:-1)*(length*t*(1-.41*t)-.006)+r*sin(a),
            side*(root.breadth*.25+length*t*(tuft?.41:.79)),0,.12,.1,0);
        });
      }
    }
    if(sucker && !far) grid(26,8,(s,t)=>{
      const a=TAU*s, b=TAU*t, u=.063+cos(a)*(.044+.011*cos(b));
      vertex(u,section(u).low+.01*sin(b),.043*sin(a)*(1+.24*cos(b)),-1,.11,.06,0);
    });
  } else {
    for (const d of [1, -1]) {
      const dorsal = d > 0;
      if (tetra) {
        const ember = tetra === 'ember';
        if (night) {
          // A tall sickle, paired pennants or a continuous swept keel.
          // The leading rays of the keel rise behind the gill cover.
          const disc=tetra==='cardinal';
          const count=tetra==='rummy' && dorsal ? 2 : 1;
          const first=disc ? .235 : ember ? (dorsal?.19:.37) : dorsal ? .262 : .47;
          const chord=(.699-first)/count;
          for(let i=0;i<count;i++) {
            const seed=first+i*chord;
            const span=disc ? (dorsal?.294:.235) : ember ? (dorsal?.176:.119)
              : dorsal ? (i===0?.2:.122) : .086;
            grid(res(48,27,14,8),res(14,9,5,3),(s,t)=>{
              const u=seed+s*chord;
              const edge=dorsal?section(u).high:section(u).low;
              const crown=disc ? (.16+.84*(1-s)**2.64)*(1-.76*step(.73,1,s))
                : ember ? (.12+.88*step(0,.26,s))*(1-.81*step(.27,1,s))
                  : (.94-.89*s**1.23)*(.62+.38*step(0,.148,s));
              const tip=t*span*crown;
              const sweep=disc ? (.041*t+.178*t*t)*(1-.78*s**2)
                : ember ? (.063*t+.117*t*t)*(.71+.29*s) : t*(.122+.106*t)*(dorsal?1:.57);
              const y=edge+d*(tip-.014*(1-t)+.009*sin(t*PI));
              web(u+sweep,y,.011*t*t*sin(s*PI+i),d,s,t,dorsal?2:3,ember?19:disc?23:13);
            });
          }
        } else {
          const start = dorsal ? (tetra === 'rummy' ? .393 : .422) : ember ? .475 : .502, end = dorsal ? .52 : ember ? .705 : .686;
          grid(res(42, 26, 12, 6), res(7, 5, 3, 2), (s, t) => {
            const u = start + (end - start) * s;
            const edge = dorsal ? section(u).high : section(u).low;
            const span=dorsal?(ember?.118:.102)*(1-.94*s**1.51):
              (ember?.107:.071)*(.94-.79*step(.059,.57,s)+.11*sin(PI*s));
            const peak = span * (.73+.27*step(0,.133,s)) * (1-step(.94,1,s));
            const turn = dorsal ? (ember?.103:.114)*(1 - s**2.04) + .03*sin(PI*s)
              : (.061+.025 * (1-s))*(1-s**2.21)+.014*sin(PI*s);
            const y = edge + d * ((peak - s*.01)*t - (1-t)*.013);
            web(u + t*turn + .007 * sin(t * PI), y, .001 * sin(s*9), d, s, t, dorsal ? 2 : 3, dorsal ? 10 : ember ? 17 : 16);
          });
        }
        if (dorsal && !far) {
          // A small, rayless adipose fin behind the dorsal.
          grid(res(13,9,5,0), 3, (s,t) => {
            const u = .688 + .044 * s;
            const edge = section(u).high;
            vertex(u + .019*t, edge + .024 * sin(PI*s)**.62 * t - .006*(1-t),0,1,s,t,7,t);
          });
        }
        continue;
      }
      const start = dorsal ? (ribbon ? 0.25 : 0.19) : sail ? 0.456 : moon ? 0.34 : 0.412;
      const end = moon ? 0.757 : 0.737;
      grid(res(92, 47, 16, 7), res(8, 5, 3, 1), (s, t) => {
        const base = start + (end - start) * s;
        const { high, low } = section(base);
        const edge = dorsal ? high : low;
        const blade = step(0, dorsal ? 0.22 : 0.3, s) * (1 - step(0.624, 1, s));
        const first = bell((s - 0.252) / 0.181),
          second = bell((s - 0.702) / 0.206);
        const spine = bell((s - 0.16) / 0.029) * (0.051 + plan.reach * 0.082);
        const plume =
          (0.51 * bell((s - 0.45) / 0.012) + 0.74 * bell((s - 0.545) / 0.014) + bell((s - 0.636) / 0.018)) *
          (0.043 + 0.041 * plan.reach);
        const growth = moon
          ? 0.056 + 0.007 * second
          : sail && dorsal
            ? 0.012 + 0.065 * first + 0.086 * second
            : sail
              ? 0.074
              : wing
                ? 0.021 + 0.023 * second
                : dorsal
                  ? 0.031 + 0.018 * first
                  : 0.038;
        const crest = dorsal ? (wing ? spine : ribbon ? plume : 0) : 0;
        const peak = growth * blade * (0.91 + plan.skirt * 0.19) + crest;
        const rayCount = dorsal ? rays : moon ? 25 : sail ? 14 : wing ? 10 : 15;
        const serration = detail ? (0.0016 * cos(TAU * s * rayCount) - 0.0008) * blade : 0;
        // The outermost rays curve back over the narrow stalk, then round
        // into the trailing edge. A longer first ray carries the membrane.
        const sweep = (dorsal ? 0.101 : 0.078) * step(0, 0.56, s) * (1 - step(0.81, 1, s));
        const u = base + t * (sweep + crest * (wing ? 1.24 : 1.65)) + 0.011 * sin(t * PI) * blade;
        const y = edge + d * ((peak + serration) * t - (1 - t) * 0.014);
        web(u, y, 0.003 * sin(5 * s) * t, d, s, t, dorsal ? 2 : 3, rayCount);
      });
    }

    // The opposing lobes share a mobile base on the narrow peduncle.
    const scythe = wing || ribbon || !!tetra;
    grid(res(70, 36, 14, 8), res(12, 7, 4, 2), (s, t) => {
      const v = 2 * s - 1,
        av = abs(v),
        spread = sin(1.43 * v);
      const shape = tetra ? (tetra === 'rummy' ? .877 + .147 * av ** 1.24 - .034 * av ** 10
        : tetra==='ember' ? .871 + .181 * av ** 1.64 - .082 * av ** 9
        : .917 + .101 * av ** 1.86 - .034 * av ** 8) : moon
        ? 0.985 + 0.024 * av ** 4
        : sail
          ? 0.91 + 0.092 * sqrt(max(0, 1 - v * v)) - 0.061 * av ** 6
          : 0.929 + (0.082 + 0.03 * plan.lean) * av ** 2.45 + 0.008 * v;
      const filament = !night || !tetra ? 0 : tetra==='rummy' ? av**5*(v>0?.292:.089)
        : tetra==='cardinal' ? .186*av**2.6-.041*(1-av)
        : .305*(1-av*av)**6+.174*av**4;
      const length = shape + filament + (detail ? 0.0018 * cos(TAU * 17 * s) : 0);
      const u = 0.769 + (length - 0.769) * t;
      const root = section(0.79);
      const lobe = (tetra === 'ember' ? .117 : tetra === 'rummy' ? .106 : tetra ? .106 : moon ? 0.122 : sail ? 0.117 : wing ? 0.145 : 0.109) * (0.91 + 0.17 * plan.fringe);
      const y =
        root.axis * (1 - 0.55 * t) + v * root.depth * 0.76 * (1 - t) + spread * t * lobe * (night && tetra ? (tetra==='cardinal'?1.86:tetra==='ember'?1.51:1.33):1) * (scythe ? 0.75 + 0.32 * av : sail ? 1.09 : 1);
      web(u, y, 0, v, s, t, 4, tetra ? 18 : moon ? 16 : 17);
    });

    for (const side of [-1, 1]) {
      // A crescent of leading rays opens into a fan behind each gill cover.
      grid(res(44, 23, 10, 5), res(10, 6, 3, 2), (s, t) => {
        const a = (s - 0.55) * (sail ? 1.86 : 1.17),
          edge = 0.92 + 0.14 * sin(PI * s) - 0.14 * (1 - s) ** 2;
        const base = form.hinge + 0.019 + 0.017 * (1 - s);
        const root = section(base);
        const span = (sail ? 0.166 : wing ? 0.163 : moon ? 0.13 : 0.126) * (0.94 + 0.13 * plan.fringe);
        const reach = span * t * edge * (night && tetra ? (tetra==='cardinal'?1.79:1.36) : 1);
        const u = base + reach * (0.95 * cos(a) + 0.035 * sin(t * PI));
        const y = root.axis - (tetra ? .034 : .014) + 0.038 * (s - 0.5) + reach * (0.73 * sin(a) - 0.136 + 0.085 * sin(t * PI));
        const z = root.breadth - 0.005 + reach * ((night && tetra ? .62 : .344) + 0.138 * sin(PI * t) + 0.053 * sin(4 * s));
        web(u, y, z * side, -0.14, s, t, 5, tetra ? 11 : sail ? 17 : 16, reach * 0.236);
      });
      if (night && tetra==='rummy') {
        // Paired threadfins are rooted in the ventral girdle.
        grid(res(12,8,4,2),res(35,24,13,8),(s,t)=>{
          const u=.317+.03*s;
          const w=(s-.5)*(.035*(1-t)+.004+.014*bell((t-.91)/.057));
          const y=section(u).low+.009-.157*(1-(1-t)**3)+.037*sin(t*5.7)+w;
          web(u+t*(.602+.103*t),y,side*(.018+.13*t+.041*sin(t*4)), -1,s,t,6,4,t*.014);
        });
      } else if (!far)
        grid(res(19, 10, 6, 0), res(6, 4, 2, 0), (s, t) => {
            const base = tetra ? .386 + .043 * s : 0.304 + 0.066 * s,
            { low, depth, axis } = section(base);
          const length = (tetra ? .091 : 0.087 + plan.reach * 0.048) * (1 - 0.58 * s);
          const u = base + t * (length + 0.015 * sin(PI * s));
          const y = low + 0.014 - t * length * (moon ? 0.44 : 0.79) * (0.75 + 0.24 * sin(PI * s));
          web(u, y, side * (0.018 + 0.034 * t), max(-1, (y - axis) / depth), s, t, 6, 8, t * 0.009);
        });
    }

  }
  const geometry = new BufferGeometry();
  geometry.setIndex(index);
  if (tetra) {
    geometry.addGroup(0,opaque,0);
    geometry.addGroup(opaque,index.length - opaque,1);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('socket', new Float32BufferAttribute(sockets, 3));
  geometry.setAttribute('along', new Float32BufferAttribute(along, 2));
  geometry.setAttribute('aux', new Float32BufferAttribute(aux, 4));
  geometry.setAttribute('organ', new Float32BufferAttribute(organ, 3));
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal,
    v = new Vector3(),
    w = new Vector3();
  for (let i = 0; i < seams.length; i += 2) {
    const a = seams[i],
      b = seams[i + 1];
    v.fromBufferAttribute(normal, a).add(w.fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, v.x, v.y, v.z);
    normal.setXYZ(b, v.x, v.y, v.z);
  }
  return geometry;
}

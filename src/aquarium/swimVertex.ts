import type { Species } from './species';
import type { Tetra } from './anatomy';
import type { N } from '../tsl';
import { Vector4 } from 'three/webgpu';
import { HEAD_SWING, mannerOf, WAVE_END } from './gaits';
import { night } from './nature/nocturne';
import { ventilation } from './breath';
import { Fn, abs, attribute, cos, cross, float, mix, normalLocal, normalize, positionGeometry, sin, smoothstep, uniform, vec3, vec4 } from 'three/tsl';

// How a fish moves: fin joints, gill ventilation and the travelling wave.
// How it looks lives in cast.ts (shape) and pelt.ts (skin).
const below = (hi: N, lo: N, x: N): N => float(1).sub(smoothstep(lo, hi, x));

// Lateral translation, pivot, travelling wave and axial twist.
// The motion study can isolate each contribution on the actual mesh.
export const swimWeights = uniform(new Vector4(1, 1, 1, 1));

// Distances are in body lengths. Lag and roll are in radians.
export const cruisingWave = { onset: .205, lag: 1.83, displacement: .183, roll: .167 };
export const petitellaWave = { onset: .16, lag: 2.18, displacement: .205, roll: .182 };
export type WaveShape = typeof cruisingWave;
// The fan of the tail is softer than the stalk that drives it, so its free
// edge arrives late by this many radians.
const caudalDelay = .4;

interface Swimmer {
  phase: N;
  breath: N;
  swim: N;
  batch: boolean;
  tetra?: Tetra;
  waveShape: WaveShape;
  specimen?: Species;
}

export function swimVertex({ phase, breath, swim, batch, tetra, waveShape, specimen }: Swimmer) {
  const along: N = attribute('along', 'vec2'),
    aux: N = attribute('aux', 'vec4'),
    organ: N = attribute('organ', 'vec3');
  const u = along.x,
    h = along.y,
    film = aux.x;
  const region = (i: number) =>
    float(1)
      .sub(abs(organ.z.sub(i)))
      .clamp(0, 1);
  const body = region(0),
    web = smoothstep(1, 2, organ.z);
  const tail = region(4),
    paddle = region(5),
    ventral = region(6);

  const mode = tetra ? mannerOf(specimen?.id ?? tetra, false).mode : 'tail';
  // Wrasses and tangs pull both oars together. Angelfish row left and right
  // in turn, and so do damselfishes and clownfish at tank speeds.
  const alternate = mode==='disc' || mode==='waddle' || specimen?.id==='chromis' || specimen?.id==='damsel';
  const stagger = alternate ? 1.45 : mode==='row' ? .12 : mode==='crawl' ? .9 : mode==='hang' ? 0 : .38;
  // How far the head swings with the tail.
  const swing = mode==='waddle' ? .104 : mode==='disc' ? .062 : mode==='row' ? .064 : HEAD_SWING;

  // Local fin motion precedes the shared swimming transform.
  return Fn(() => {
    const p: N = positionGeometry;
    const socket:N = attribute('socket','vec3');
    const side = p.z.sign();
    const bank = side.mul(phase.z);
    const reach = phase.y;
    // The pose each fin holds on its own: left and right pectoral open,
    // median fins raised, tail fanned. The six large fish keep one
    // braking pose in the spare channel of their breath.
    const pose:N = tetra ? attribute('fishFins','vec4')
      : batch ? vec4(0,0,.5,.5) : vec4(breath.w,breath.w,breath.w.mul(.6).add(.35),breath.w.mul(.4).add(.45));
    const hold:N = mix(pose.y,pose.x,smoothstep(-.001,.001,p.z));
    // The leading rays rise first and pull the membrane up after them.
    const raise = pose.z.mul(1.25).sub(organ.x.mul(.25)).clamp(0,1);
    const sweep = cos(phase.x).mul(swim.x).mul(.48);
    // The margins start to open before the middle. A phase gradient
    // along each ray cups the web and feathers it on the return stroke.
    const chord = organ.x.sub(.5).mul(2);
    const cycle = phase.w.add(bank.mul(.83))
      .add(side.mul(stagger)).sub(film.mul(.98))
      .add(chord.pow2().mul(.67)).add(chord.mul(.38));
    const outward = sin(cycle).mul(.5).add(.5);
    const recoil = specimen?.id==='hatchet' ? sweep.abs().mul(.21) : 0;
    const spread = outward.mul(reach).mul(bank.mul(.34).add(1)).add(recoil);
    const row = specimen?.rowing ?? 1;
    const open = spread.mul(hold.mul(-.55).add(1)).mul(specimen?.id==='hatchet' ? .41 : .98*row).add(hold.mul(specimen?.id==='hatchet' ? .5 : .92))
      .sub(specimen?.id==='hatchet' ? .08 : tetra ? .21*row : .16);
    const trailing = specimen?.id==='betta' || specimen?.id==='guppy';
    const finAngle = phase.w.mul(trailing ? .46 : .63).sub(u.mul(trailing ? 13 : 9.5)).sub(film.mul(trailing ? 3.5 : 1.2));
    const sway = sin(finAngle);
    const median = region(2).sub(region(3));
    // Long veils and tall sails fold less than a short spiny dorsal.
    const foldable = trailing || specimen?.id==='angel' || night ? .3 : .52;
    // A long ray turns by less towards its tip, so it bows in one curve
    // where a short one swings whole.
    const stiff = float(.13).div(p.distance(socket).max(.13));
    const thread = specimen?.id==='angel'||specimen?.id==='honey'||specimen?.id==='pearl';
    const yaw = paddle.mul(open).add(ventral.mul(sway.mul(thread ? .085 : .21).add(hold.mul(thread ? .16 : .45)))).mul(side);
    const pitch = paddle.mul(cos(cycle).mul(reach).mul(specimen?.id==='hatchet' ? .216 : .47)
      .add(chord.mul(spread.sub(.5)).mul(.31)))
      .add(median.mul(sway.mul(specimen?.zone==='hover' ? .184 : .11).add(raise.oneMinus().mul(foldable)).sub(foldable*.12)).mul(stiff))
      .add(tail.mul(h).mul(pose.w.oneMinus().mul(.3).sub(.12)))
      .add(ventral.mul(cos(finAngle).mul(.19)).mul(thread && specimen?.id!=='pearl' ? 1 : stiff));
    const cy=cos(yaw), sy=sin(yaw), cp=cos(pitch), sp=sin(pitch);
    const rotateRay=(v:N)=>{
      const x=v.x.mul(cp).sub(v.y.mul(sp));
      return vec3(x.mul(cy).add(v.z.mul(sy)),v.x.mul(sp).add(v.y.mul(cp)),v.z.mul(cy).sub(x.mul(sy)));
    };
    // No two fan tails grow alike: one lobe outgrows the other, some rays stop short,
    // and the web hangs in soft folds instead of lying in a plane.
    const own:N = tetra && specimen?.id==='guppy' ? attribute('individual','vec4') : vec4(.5,.5,.5,.5);
    const veiled:N = specimen?.id==='guppy' ? tail : float(0);
    const cut:N = own.x.mul(.3).add(own.y.sub(.5).mul(h).mul(.3)).sub(.17)
      .add(sin(h.mul(5.3).add(own.z.mul(19))).mul(film).mul(.055)).mul(veiled);
    const grown:N = p.sub(socket).mul(vec3(cut.add(1),cut.add(1).mul(own.z.sub(.5).mul(.26).mul(veiled).add(1)),1));
    const folds:N = h.mul(4.1).add(own.x.mul(23)), hang:N = film.pow2().mul(veiled).mul(.034);
    const fold:N = sin(folds).add(sin(folds.mul(1.9).add(own.y.mul(9))).mul(.45)).mul(hang);
    const crease:N = cos(folds).add(cos(folds.mul(1.9).add(own.y.mul(9))).mul(.86)).mul(hang).mul(13);
    // The paired fins pivot at the shoulder. Along the back the base
    // follows the spine, while the distal edge yields to the water.
    const bind=mix(u,float(.5).sub(socket.x),paddle);
    const localPoint=socket.add(rotateRay(specimen?.id==='guppy' ? grown.add(vec3(0,0,fold)) : p.sub(socket)));
    const face:N=attribute('normal','vec3');
    const n:N=rotateRay(specimen?.id==='guppy' ? normalize(face.sub(vec3(0,crease.mul(face.z),0))) : face);
    const flutter=sway.mul(.7).sub(sweep.mul(1.2)).add(phase.z.mul(.37))
      .mul(aux.w).mul(web).mul(tail.mul(-.68).add(1));
    const pumps = ventilation({ phase, breath, batch, tetra: !!tetra }), mouth = pumps.x, gill = pumps.y;
    const jaw = below(0.068, 0.009, u)
      .mul(mouth)
      .mul(0.0043)
      .mul(below(0.002, -0.003, organ.y))
      .mul(body);
    const lift = jaw.negate().sub(tail.mul(film).mul(p.y).mul(sweep.pow2()).mul(.38));
    const trail = flutter.add(side.mul(aux.w).mul(body).mul(gill).mul(.008));
    const lean = n.y.mul(flutter).mul(3.8);
    const lip = below(0.039, 0.005, u).mul(body).mul(mouth).mul(0.28);
    const adult:N = tetra ? attribute('individual','vec4').x.sub(.5) : float(0);
    const abdomen = smoothstep(.135,.309,u).mul(below(.759,.435,u)).mul(adult);
    const shape = vec3(lip.mul(-.009),p.y.mul(abdomen).mul(h.mul(-.21).add(.245)).add(lift),
      p.z.mul(abdomen).mul(.29).add(trail));
    const local=localPoint.add(shape);

    // Godot's four motions in our local axes (+X nose, Y up, Z lateral).
    // Use the resting longitudinal coordinate so the mask cannot slide
    // over the scales. Beyond the fork the same phase continues into streamers.
    const station=bind.add(float(-.5).sub(p.x).max(0).mul(tail));
    const bodyAxis=station.oneMinus();
    const strength=swim.x;
    const beat=cos(phase.x).mul(strength);
    const pivot=beat.mul(swing).mul(swimWeights.y);
    const ca=cos(pivot),sa=sin(pivot);
    const offset=local.z.sub(beat.mul(.02).mul(swimWeights.x));
    const axial=local.x.mul(ca).sub(offset.mul(sa));
    const lateral=offset.mul(ca).add(local.x.mul(sa));
    // A short delay from shoulder to tail stalk keeps the rear half in one
    // soft curve. Only the tail fin trails, more so towards its free edge.
    const { onset, lag, displacement, roll } = waveShape;
    const angle=phase.x.add(bodyAxis.mul(lag)).sub(tail.mul(film.pow2()).mul(caudalDelay));
    const wave=cos(angle).mul(strength);
    const end = WAVE_END;
    const mask=smoothstep(onset,end,station);
    const height=local.y;
    const amplitude=swimWeights.z.mul(displacement);
    // Carry the specular frame through pivot, longitudinal shear, twist
    // and steering. Use the derivative of the same smoothstep as the mask.
    const width=end-onset;
    const ramp=station.sub(onset).div(width).clamp(0,1);
    const slope=ramp.mul(ramp.oneMinus()).mul(6/width).mul(wave)
      .add(sin(angle).mul(tail.mul(film).mul(caudalDelay*10).add(lag)).mul(strength).mul(mask)).mul(amplitude);
    // Project the two half-interval chords onto X to compensate for
    // lateral travel. The tail follows the last bend through the fork.
    const half = station.add(onset).mul(.5);
    const rise = wave.mul(mask).mul(amplitude);
    const mid = cos(phase.x.add(half.oneMinus().mul(lag))).mul(strength)
      .mul(smoothstep(onset,end,half)).mul(amplitude);
    const shortening = mid.pow2().add(rise.sub(mid).pow2())
      .div(station.sub(onset).max(.05)).mul(1.13);
    const twist=wave.mul(roll).mul(swimWeights.w);
    const ct=mix(float(1),cos(twist),mask), st=sin(twist).mul(mask);
    const z=lateral.mul(ct).add(height.mul(st)).add(rise);
    const y=height.mul(ct).sub(lateral.mul(st));

    // Superimpose a steering arc, independent of tail timing. The
    // shoulder initiates the turn, the distal part follows with lag.
    const arc=station.sub(.38);
    const turn=arc.mul(mix(phase.z,swim.y,mask)).mul(.98);
    const c=cos(turn),s=sin(turn);
    const dx=axial.add(shortening).sub(.12);
    const pos=vec3(dx.mul(c).add(z.mul(s)).add(.12),y,z.mul(c).sub(dx.mul(s)));

    const nz=n.z.mul(ca).add(n.x.mul(sa)).sub(lean);
    const nx=n.x.mul(ca).sub(n.z.mul(sa)).add(nz.mul(slope));
    const tz=nz.mul(ct).add(n.y.mul(st));
    const normal=normalize(vec3(nx.mul(c).add(tz.mul(s)),n.y.mul(ct).sub(nz.mul(st)),tz.mul(c).sub(nx.mul(s))));
    if (!batch) {
      normalLocal.assign(normal);
      return pos;
    }
    const root: N = attribute('fishCentre', 'vec4');
    const q: N = attribute('fishRotation', 'vec4');
    const rotate = (v: N): N => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
    normalLocal.assign(rotate(normal));
    return rotate(pos).mul(root.w).add(root.xyz);
  })();
}

import { livery } from '../livery';
import type { Species } from '../species';
import { night } from './nocturne';
import type { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, dot, float, fract, fwidth, length, mix, normalView, normalWorld,
  positionGeometry, positionViewDirection, positionWorld, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import type { N } from '../../tsl';
import type { Tetra } from '../anatomy';
import { lamp, shimmer } from '../light';
import { circuli, irisFibres } from '../integument';
import { canopy } from './canopy';

const below = (lo: N, hi: N, x: N): N => float(1).sub(smoothstep(lo,hi,x));

// Separate the reflecting iridophore layer, the underlying red pigment
// and the exposed, almost colourless, fin membranes.
export function characin(material: MeshBasicNodeMaterial, kind: Tetra, orbit: N, flecks: N, specimen?: Species) {
  const cardinal = kind === 'cardinal', ember = kind === 'ember';
  const organ: N = attribute('organ', 'vec3'), aux: N = attribute('aux', 'vec4'), along: N = attribute('along','vec2');
  const u = along.x, h = along.y, t = aux.x;
  const p: N = positionGeometry;
  const traits:N = attribute('individual','vec4');
  const field = flecks.sample(vec2(u.mul(1.89), p.y.mul(1.97).add(h.mul(.073))).add(traits.yz));
  const region = (i:number) => float(1).sub(abs(organ.z.sub(i))).clamp(0,1);
  const eye = region(1), web = smoothstep(1,2,organ.z), tail = region(4);
  // Each ray divides distally. Resolve it only while the projected
  // spacing is larger than a pixel to avoid flickering comb patterns.
  const split = smoothstep(.357,.823,t.add(sin(aux.y.mul(1.41)).mul(.08))).mul(.166);
  const ray = abs(fract(aux.y.add(.5)).sub(.5));
  const ridge = below(.016,.183,abs(ray.sub(split))).mul(below(.099,.53,fwidth(aux.y))).mul(float(1).sub(region(7)));
  const irregular = field.r.mul(.43).add(field.b.mul(.26)).add(.631);
  const caudal = organ.x.sub(.5).abs().mul(2);
  const middle = below(.124,.244,caudal).mul(below(.672,.901,t));
  const bar = length(vec2(caudal.sub(.735).add(t.sub(.62).mul(.35)).mul(4.026),t.sub(.621).mul(3.36)));
  const band = middle.max(below(.719,1.122,bar.add(field.g.sub(.5).mul(.168))));
  const paint = tail.mul(cardinal ? below(.021,.749,t) : below(.721,.946,t));
  const rim = smoothstep(.896,.973,t);
  const finOpacity = float(.278).add(ridge.mul(.249)).add(rim.mul(.146)).add(region(2).mul(.133)).add(tail.mul(.11))
    .add(paint.mul(cardinal?.617:ember?.485:.85)).add(region(7).mul(.15)).mul(irregular);
  const spineLine = p.y.sub(.006).sub(u.sub(.34).mul(.013)).add(field.r.sub(.5).mul(.006));
  const thin = smoothstep(.389,.68,u).mul(below(.781,.85,u)).mul(below(.002,.01,abs(spineLine)).oneMinus());
  const transmission = thin.mul(ember?.31:cardinal?.049:.32).add(cardinal?0:.046);
  const coverage = specimen ? finOpacity.add(region(5).oneMinus().mul(.24)).add(region(6).mul(.16)) : finOpacity;
  material.opacityNode = mix(specimen ? float(1) : float(1).sub(transmission.mul(region(0))),coverage.min(.987),web);

  material.colorNode = Fn(() => {
    const normal: N = normalView;
    const facing = abs(dot(normal,positionViewDirection));
    const dust = field.g.sub(.5), cloud = field.r.sub(.5);
    const oxide = dust.mul(.67).add(field.a.mul(.32)).mul(.011);
    const dark = vec3(.002,.003,.004);
    const row = p.y.mul(42).add(u.mul(.96)).add(h.mul(.49)).add(cloud.mul(.112));
    const col = u.mul(39).add(row.floor().mul(.5)).add(h.mul(.61)).add(dust.mul(.084));
    const seam = fract(col.add(fract(row).sub(.5).pow2().mul(1.94)));
    const scales = below(.23,.91,fwidth(col)).mul(smoothstep(.112,.228,u));
    const scale = smoothstep(.723,.984,seam).mul(scales);
    const halfTone = sin(row.mul(6.283)).mul(.22).add(sin(col.mul(6.283))).mul(scales);
    const prism = field.b.mul(.67).add(halfTone.mul(.086)).add(scale.mul(.2)).add(.116);
    const vertebra = below(.001,.007,abs(spineLine)).mul(smoothstep(.263,.41,u)).mul(below(.789,.822,u));
    const pores = below(.14,.48,abs(fract(u.mul(32.7).add(dust.mul(.139))).sub(.5)));
    const specks = vertebra.mul(pores);
    const flash = dot(normal,vec3(-.14,.31,.94)).max(0).pow(19);
    const silver = mix(vec3(.49,.574,.541),vec3(.134,.142,.112),smoothstep(.17,.91,h.add(dust.mul(.12))));
    const throat = smoothstep(.41,.97,h.negate()).mul(below(.31,.59,u));
    const cheek = below(.149,.243,u).mul(below(-.14,.36,h));
    const crimson = mix(vec3(.296,.0012,.005),vec3(1.302,.016,.019),field.r.mul(.31).add(facing.mul(.49)).add(traits.y.mul(.17)));
    let body: N, fins: N, reflection: N;
    const coat = specimen && livery(specimen,u,p.y,h,t,region,dust,flash,prism);
    if (coat) {
      ({body,fins,reflection}=coat);
    } else if (cardinal) {
      // The band starts on the snout and ends before the peduncle. It
      // follows the myomeres, narrowing as the flank turns away.
      const centre = u.sub(.365);
      const path = p.y.sub(.029).add(centre.pow2().mul(.179)).add(oxide.mul(.67));
      const width = sin(u.mul(4.12)).max(0).mul(.0196).add(.0052);
      const ribbon = below(width.mul(.76),width.add(.0048),abs(path)).mul(below(.657,.742,u));
      const edge = below(width,width.add(.011),abs(path)).mul(below(.681,.786,u));
      const red = below(-.012,.006,path).mul(smoothstep(.093,.226,u.add(cloud.mul(.125)).add(dust.mul(.057))));
      const tissue = mix(vec3(.065,.069,.062),silver,cheek.add(throat.mul(.86)).min(1));
      const belly = mix(tissue,crimson,red.mul(float(1).sub(throat.mul(.8))));
      body = mix(belly,vec3(.006,.019,.032),edge);
      body = mix(body,vec3(.494,.031,.015),smoothstep(.673,.795,u).mul(.784));
      const plate = dot(normal,vec3(.09,.133,.987)).add(cloud.mul(.085)).add(dust.mul(.127)).add(scale.mul(.067))
        .add(traits.z.sub(.5).mul(.114));
      const spectral = mix(vec3(.009,.132,.617),vec3(.005,1.039,.835),smoothstep(.803,1.126,plate.add(normal.y.mul(.09))));
      const sparkle = smoothstep(.904,1.138,plate.add(field.b.mul(.085)));
      const speck = prism.mul(.94).add(sparkle.mul(1.33)).add(.44).add(dust.mul(.46));
      const violet = mix(vec3(.056,.009,.127),spectral,smoothstep(.034,.6,lamp.g));
      reflection = violet.mul(speck).add(vec3(.34,.53,.61).mul(sparkle.pow(3))).mul(ribbon).mul(facing.mul(.86).add(.15));
      reflection=reflection.add(prism.mul(vec3(.22,.422,.44)).mul(cheek).mul(.76));
      fins = mix(vec3(.053,.052,.029),crimson,paint.mul(1.062));
    } else if (ember) {
      // Light crosses the thin posterior muscle. The organs behind the
      // operculum interrupt the longitudinal golden stripe.
      const cavity = length(vec2(u.sub(.318).mul(6.14),p.y.add(.051).mul(12.88)).add(cloud.mul(.123)));
      const viscera = below(.62,1.161,cavity);
      const keel = below(.002,.012,abs(p.y.sub(.007).add(oxide).sub(u.mul(.019))));
      const copper = mix(vec3(1.141,.085,.006),vec3(1.583,.327,.013),traits.y);
      const flank = mix(copper,vec3(.316,.074,.007),smoothstep(.213,.98,h));
      const clear = smoothstep(.41,.579,u).mul(below(.767,.859,u));
      const wash = float(1).sub(clear.mul(.36).mul(h.abs().add(.48)));
      const amber = mix(flank,vec3(1.421,.436,.041),keel.mul(.63).add(throat.mul(.66)).min(1));
      const under = mix(vec3(.285,.038,.004),vec3(.966,.129,.012),field.a);
      const organLight = below(.28,.66,abs(cavity.sub(.708))).mul(smoothstep(-.095,-.011,p.y));
      const organs = mix(under,vec3(1.39,.792,.217),smoothstep(.267,.839,field.a.add(prism.mul(.49))).mul(.888));
      body = mix(amber.mul(wash),organs,viscera.mul(.84));
      body = mix(body,vec3(.435,.062,.019),specks.mul(.89));
      body = mix(body,vec3(.939,.654,.376),throat.mul(.844));
      body = mix(body,vec3(.978,.051,.009),below(.061,.119,abs(u.sub(.154))).mul(below(-.031,.056,p.y)));
      const natural = field.b.mul(.237).add(flash.mul(.328)).add(keel.mul(.116)).add(.031);
      reflection = vec3(1.158,.353,.094).mul(natural).mul(traits.z.mul(.54).add(.732))
        .add(vec3(.679,.371,.146).mul(organLight).mul(field.r))
        .add(vec3(1.182,.934,.472).mul(scale).mul(flash.mul(.476).add(.034)));
      fins = mix(vec3(.224,.213,.169),vec3(1.369,.157,.009),below(.106,.837,t));
    } else {
      const flare=below(.003,.019,abs(p.y.sub(.011).add(oxide))).mul(below(.144,.348,u));
      const mask = below(.108,.213,u.add(h.mul(-.053)).add(cloud.mul(.14)).add(dust.mul(.073))).max(flare.mul(.72));
      const lateral=vertebra.mul(smoothstep(.612,.76,u)).max(specks.mul(.34));
      const base = mix(silver,vec3(.857,.73,.45),below(.003,.016,abs(p.y.sub(.007).add(oxide))).mul(.41));
      const lining = length(vec2(u.sub(.342).mul(5.83),p.y.add(.047).mul(21.2)));
      const pearl = mix(base,vec3(.203,.327,.304),below(.376,1.447,lining).mul(.741));
      body = mix(mix(pearl,crimson,mask),dark,lateral);
      body = mix(body,vec3(.241,.218,.154),vertebra.mul(.517));
      reflection = vec3(.833,1.06,.998).mul(flash.mul(.16).add(prism.mul(.162))).mul(float(1).sub(mask));
      const stripe = mix(vec3(.9,.972,1),dark,band);
      fins = mix(vec3(.28,.283,.246),stripe,paint);
    }
    if(night) {
      // Iridescence is view dependent. Broken pigment cells follow the
      // muscle segments, preserving the fine relief of the scales.
      const ribs = sin(u.mul(67).add(h.abs().mul(3.2)).add(cloud.mul(1.7)).add(traits.y)).mul(.5).add(.5);
      const sheen = facing.oneMinus().mul(.53).add(ribs.mul(.24)).add(prism.mul(.34)).clamp(0,1);
      const deep = cardinal ? vec3(.032,.013,.107) : ember ? vec3(.32,.031,.071) : vec3(.018,.032,.123);
      const reflected = cardinal ? vec3(.078,.53,.49) : ember ? vec3(1.22,.46,.059) : vec3(.13,.54,.91);
      const coat = mix(deep,reflected,sheen.mul(sheen).add(throat.mul(.2)).min(1));
      body=mix(body,coat,ember?.48:cardinal?.84:.73);
      const fringe = sin(t.mul(13).add(aux.y.mul(.5))).mul(.5).add(.5);
      fins=mix(deep,reflected,fringe.mul(.38).add(ridge.mul(.35)).add(t.mul(.25)));
    }
    const lipline = organ.y.add(sin(u.mul(114)).mul(.0013));
    const mouth = below(.00039,.0034,abs(lipline)).mul(below(.015,.041,u));
    const jaw = below(.003,.01,abs(lipline.add(.005))).mul(below(.024,.052,u));
    const lid = smoothstep(.63,.89,h.negate()).mul(cheek);
    const gill = below(.0004,.006,abs(organ.x)).mul(below(.37,.84,abs(h)));
    const fold = below(.001,.007,abs(organ.x.add(.009)));
    const nostril = below(.73,1.32,length(vec2(u.sub(.035).mul(265),p.y.sub(.023).mul(398))));
    const socket = length(vec2(u.sub(orbit.x),p.y.sub(orbit.y))).div(orbit.z);
    const shadow = mouth.add(gill.mul(.71)).add(nostril.mul(.91)).add(below(.95,1.18,socket)).clamp(0,1);
    const rough = field.r.mul(.33).add(.821).add(dust.mul(.42)).sub(scale.mul(.196)).add(circuli(u,seam,39,dust).mul(scales));
    const skin = mix(body.mul(rough),dark,shadow)
      .add(fold.mul(.052)).add(lid.mul(.095)).add(jaw.mul(vec3(.207,.139,.083))).add(scale.mul(flash.mul(.123))).add(field.b.mul(.037));
    const membrane = fins.mul(ridge.mul(.353).add(.649)).add(rim.mul(.052)).add(ridge.mul(.167)).add(flash.mul(.086));
    const filaments=mix(membrane,vec3(1.23,.73,.11),region(3).mul(below(.12,.42,organ.x)).mul(ember&&!specimen?.71:0));
    const iris = organ.xy.add(vec2(traits.w.sub(.5).mul(.086),traits.y.sub(.5).mul(.049)));
    const r = length(iris);
    const fibres = irisFibres(iris,r,dust);
    const hue = coat ? coat.iris : cardinal ? mix(vec3(.28,.28,.16),vec3(.034,.848,.729),smoothstep(.042,.501,iris.y))
      : ember ? mix(vec3(.651,.478,.211),vec3(1.462,.461,.063),smoothstep(-.39,.214,iris.y))
        : mix(vec3(.563,.037,.019),vec3(1.623,.043,.013),smoothstep(-.32,.35,iris.y));
    const ring = smoothstep(.565,.604,r.add(traits.w.sub(.5).mul(.096))).mul(below(.862,.967,r));
    const inner = below(.016,.051,abs(r.sub(.581))).mul(.646);
    const cornea = mix(dark,hue.mul(fibres).add(field.b.mul(.281)),ring).add(inner.mul(ember?vec3(1.31,.985,.549):vec3(.447,.627,.543)));
    const glint = normal.dot(vec3(-.246,.468,.85)).max(0).pow(132).mul(2.76)
      .add(normal.dot(vec3(.158,.509,.845)).max(0).pow(23).mul(.109));
    const lens = normal.dot(vec3(-.13,.584,.799)).max(0).pow(39).mul(.068);
    const fluid: N = positionWorld;
    const light = shimmer(fluid).mul(.38).add(.902);
    const sky = (normalWorld as N).dot(vec3(-.283,.806,.518)).mul(.666).add(.593).max(.153);
    const radiance = mix(mix(skin,filaments,web),cornea,eye).mul(sky)
      .add(mix(reflection.mul(float(1).sub(shadow)).mul(float(1).sub(web)).add(lens),glint,eye));
    const lit = radiance.mul(light).mul(lamp).mul(canopy(fluid).mul(.73).add(.32));
    if (!night) return lit;
    const pigment = ember ? vec3(2.82,.69,.18) : cardinal ? vec3(.12,2.36,1.49) : vec3(.094,1.27,2.98);
    const accent=ember ? vec3(1.64,.048,.267) : cardinal ? vec3(.61,.21,1.93) : vec3(1.78,.26,.61);
    const stripe = spineLine.add(sin(u.mul(9.7)).mul(cardinal?.029:.012));
    const line = below(.001,.008,stripe.abs()).mul(smoothstep(.136,.31,u));
    const phase=u.mul(ember?95:cardinal?77:114).add(traits.y).add(u.mul(u).mul(15));
    const dots = sin(phase).mul(.5).add(.5).pow(5);
    const spacing=sin(u.mul(37).add(traits.z.mul(4))).mul(.26).add(.74);
    const arc=sin(u.mul(4.1)).max(0);
    const path=stripe.add(arc.mul(cardinal?.058:.026));
    const radius=path.mul(cardinal?92:129).pow2().add(dots.oneMinus().mul(1.49));
    const lamps=below(.14,1.32,radius).mul(spacing).mul(smoothstep(.14,.24,u));
    const flank = line.mul(.31).add(lamps.mul(1.67)).mul(region(0));
    const stream=smoothstep(.67,1,t).mul(ridge).mul(.33);
    const fin = rim.mul(caudal.mul(.26).add(.14)).add(stream).mul(web);
    const organs = flank.add(fin).add(eye.mul(inner)).mul(traits.w.mul(.45).add(.76));
    const beads=sin(aux.y.mul(2.76)).mul(.5).add(.5).pow(4).mul(smoothstep(.61,.96,t));
    const veins=ridge.mul(t).mul(tail.mul(.48).add(.17)).add(beads.mul(.47)).mul(web);
    return lit.add(pigment.mul(organs)).add(accent.mul(veins));
  })();
  return material;
}

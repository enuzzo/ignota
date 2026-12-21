import { Color } from 'three/webgpu';
import { float, mix, sin, smoothstep, vec3 } from 'three/tsl';
import type { N } from '../tsl';
import type { Species } from './species';

// Build only the pigment graph selected for this draw. Markings are
// attached to the rest surface, before either steering or tail motion.
export function livery(f: Species, u:N, y:N, h:N, t:N, region:N, dust:N, flash:N, prism:N) {
  const [base,ink,accent] = f.colours.map(hex=>{
    const c = new Color('#'+hex);
    return vec3(c.r,c.g,c.b) as N;
  });
  const line = (x:N,w:number,blur=.006)=>float(1).sub(smoothstep(w,w+blur,x.abs()));
  const x = u.add(dust.mul(.009)), v = y.add(dust.mul(.006)), flank = v.sub(.009);
  const bar = (a:number,w:number,skew=0)=>line(x.sub(a).add(v.mul(skew)),w);
  const spot = (a:number,b:number,r:number)=>line(x.sub(a).pow2().add(v.sub(b).pow2()).sqrt(),r);
  const stipple = sin(u.mul(95).add(dust.mul(2.6))).mul(sin(v.mul(125).add(u.mul(11))));
  const spots = smoothstep(.61,.86,stipple);
  const black = (mask:N)=>mix(base,ink,mask);
  let body:N=base, fins:N=base, iris:N=vec3(.8,.63,.32);
  switch (f.id) {
    case 'hatchet': {
      const marble=sin(x.mul(51).add(v.mul(39)).add(sin(v.mul(43)).mul(.87)).add(dust.mul(3)));
      body=black(smoothstep(-.24,.32,marble).mul(smoothstep(.013,.128,v.negate())));
      body=mix(body,ink,line(flank,.006).mul(smoothstep(.1,.15,u)));
      body=mix(body,accent,line(flank.sub(.014),.004).mul(smoothstep(.1,.15,u)));
      break;
    }
    case 'angel':
      body=black(bar(.127,.016,.2).max(bar(.316,.031,.12)).max(bar(.535,.038,.07)).max(bar(.726,.024)));
      fins=mix(body,ink,t.mul(.58)); iris=vec3(1,.123,.045); break;
    case 'bristle': body=mix(black(prism.mul(.4)),accent,spots); fins=black(stipple.mul(.36).add(.46)); break;
    case 'cory':
    case 'oto': {
      const plate=sin(x.mul(154).add(h.abs().mul(3.7))).mul(.105).add(.94);
      body=mix(base,accent,smoothstep(.004,.077,v.negate())).mul(plate);
      body=mix(body,ink,line(flank.add(.012),f.id==='cory'?.011:.016).max(spot(.742,0,.019)));
      iris=base; break;
    }
    case 'guppy':
      body=mix(base,accent,spot(.366,.035,.036).max(spot(.591,-.018,.034)).max(bar(.7,.024)));
      body=mix(body,ink,spot(.48,.007,.041).max(spot(.645,.021,.013)));
      fins=mix(accent,ink,spots.max(smoothstep(.89,.96,t))); break;
    case 'betta': body=black(prism.mul(.53)); fins=mix(accent,base,smoothstep(.34,.73,t.add(stipple.mul(.066)))); break;
    case 'danio':
      body=black(smoothstep(-.15,.36,sin(h.mul(15.71).add(dust.mul(.3)))).mul(smoothstep(.1,.21,u)));
      fins=mix(base,ink,smoothstep(.1,.53,sin(v.mul(168)))); break;
    case 'rasbora':
      body=black(smoothstep(.415,.427,x.add(v.mul(.46))).mul(smoothstep(.004,.018,float(.767).sub(x).mul(.32).sub(v.abs()))));
      fins=accent; break;
    case 'barb': body=black(bar(.118,.022,.27).max(bar(.315,.034)).max(bar(.547,.048,-.13)).max(bar(.735,.021))); fins=mix(ink,accent,t); break;
    case 'molly': body=black(prism.mul(.7)); fins=mix(base,accent,t.mul(.37)); break;
    case 'platy': body=black(spot(.704,.01,.045).max(spot(.668,.046,.019)).max(spot(.66,-.031,.017))); fins=mix(base,ink,smoothstep(.62,.87,u)); break;
    case 'sword': body=black(line(flank,.006)); fins=mix(base,accent,smoothstep(.75,.91,u).mul(smoothstep(.06,.085,v.negate()))); break;
    case 'honey': body=black(smoothstep(.04,.17,v.negate().sub(u.mul(.17)))); fins=mix(body,accent,smoothstep(.68,.95,t)); break;
    case 'discus':
      body=black(smoothstep(.78,.99,sin(x.mul(69))).mul(.56));
      body=mix(body,accent,smoothstep(.36,.79,sin(v.mul(124).add(sin(x.mul(51)).mul(1.97))).add(dust))); fins=body; iris=vec3(1,.13,.052); break;
    case 'ram': body=black(bar(.135,.022,.29).max(spot(.397,.028,.057))); body=mix(body,accent,spots.mul(smoothstep(.14,.4,u))); fins=mix(base,accent,t); iris=vec3(1,.07,.01); break;
    case 'loach': body=black(bar(.142,.033,.48).max(bar(.402,.064,.4)).max(bar(.652,.051,.38))); fins=accent; break;
    case 'boesemani': body=mix(black(bar(.326,.013).add(bar(.372,.009)).mul(.52)),accent,smoothstep(.367,.501,x.add(dust.mul(.069)))); fins=body; break;
    case 'clown': {
      const bands=bar(.224,.035,.13).max(bar(.477,.032,.21).max(spot(.451,.019,.063))).max(bar(.712,.027));
      body=mix(black(bar(.224,.047,.13).max(bar(.477,.048,.21).max(spot(.451,.019,.075))).max(bar(.712,.039))),accent,bands);
      fins=mix(base,ink,smoothstep(.75,.87,t)); break;
    }
    case 'regal': {
      const hook = line(v.sub(.113).add(x.sub(.39).pow2().mul(1.15)),.038);
      body=black(hook.max(line(v.add(.027).sub(x.sub(.49).mul(.29)),.026).mul(smoothstep(.26,.41,x))));
      body=mix(body,accent,smoothstep(.647,.769,x.sub(v.abs().mul(.48))));
      fins=mix(ink,accent,smoothstep(.746,.797,u).mul(float(1).sub(smoothstep(.117,.158,y.abs())))); break;
    }
    case 'yellow': body=mix(base,accent,spot(.691,.003,.014)); fins=mix(base,accent,t.mul(.47)); break;
    case 'chromis': body=mix(base,ink,smoothstep(.02,.15,v)); fins=mix(base,accent,t); break;
    case 'gramma': body=mix(base,accent,smoothstep(.42,.549,u.add(dust.mul(.12)))); body=mix(body,ink,line(flank.sub(.01).add(u.sub(.1).mul(.26)),.004).mul(bar(.131,.119))); fins=body; break;
    case 'banggai': body=black(bar(.13,.023,.14).max(bar(.308,.031,.06)).max(bar(.565,.039,-.14))); body=mix(body,accent,spots); fins=mix(ink,accent,spots.max(bar(.492,.014))); break;
    case 'fire': body=mix(base,accent,smoothstep(.24,.69,x)); fins=mix(body,ink,t.mul(.78)); break;
    case 'cleaner': body=mix(base,accent,smoothstep(.16,.69,u)); body=mix(body,ink,smoothstep(-.003,.003,u.mul(.03).add(.009).sub(flank.abs()))); fins=body; break;
    case 'sixline': body=mix(base,accent,smoothstep(-.06,.39,sin(h.mul(18.85))).mul(smoothstep(.128,.21,u))); fins=mix(base,vec3(.23,.72,.18),smoothstep(.62,.77,u)); break;
    case 'purple':
    case 'damsel': body=mix(black(spots.mul(f.id==='purple'?.71:.08)),accent,smoothstep(.707,.755,x)); fins=mix(base,accent,smoothstep(.731,.776,x)); break;
    case 'mandarin': {
      const channel=sin(x.mul(39).add(v.mul(16)).add(sin(v.mul(62)).mul(2.35)).add(sin(u.mul(24))));
      body=mix(black(smoothstep(-.48,-.28,channel)),accent,smoothstep(.13,.37,channel)); fins=body; break;
    }
  }
  const sheen=prism.mul(.23).add(.83).mul(h.mul(-.16).add(.95));
  return {body:body.mul(sheen),fins:mix(fins,base,region(5).mul(.54)),iris,
    reflection:vec3(.87,.93,1).mul(flash.mul(.49).add(prism.mul(.046)))};
}

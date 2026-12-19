import { Box3, Color, DoubleSide, Frustum, Group, HalfFloatType, Matrix4, Mesh, MeshBasicNodeMaterial, PerspectiveCamera, PlaneGeometry, RenderTarget, Vector3 } from 'three/webgpu';
import { abs, cameraPosition, dot, float, fog, mix, normalize, positionWorld, reflect, screenUV, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl';
import { camera, renderer, scene } from '../render/stage';
import { lamp, ripples, seconds } from './light';
import type { N } from '../tsl';
import type { Layout } from './catalog';

const t:N = seconds, p:N = positionWorld;
const waterColour=(layout:Layout)=>layout==='reef'?vec3(.016,.187,.34):layout==='sanzon'?vec3(.018,.094,.092):vec3(.217,.461,.463);
const immersion=uniform(0);

// Integrate incident light along the line of sight at three depths.
// Samples live in light space, so the fine bands remain in the water
// when the camera turns and the far side fades into the lamp colour.
export function column(layout:Layout) {
  const v=p.sub(cameraPosition);
  const length=v.length();
  const shaft=(s:number)=>{
    const q=v.mul(s).add(cameraPosition);
    const uv=q.xz.sub(q.y.mul(vec2(-.136,.192))).mul(.15);
    const trace=ripples.sample(uv.add(t.mul(vec2(.013,-.012))));
    return trace.r.mul(.49).add(trace.b.mul(.62)).mul(smoothstep(-3,2.63,q.y).mul(.61).add(.49));
  };
  const beam=shaft(.211).add(shaft(.493)).add(shaft(.783));
  const fogColour=waterColour(layout).mul(beam.mul(.362).add(.284)).mul(lamp);
  const density=length.sub(.16).max(0).mul(layout==='reef'?-.127:-.102).exp().oneMinus();
  scene.fogNode=fog(fogColour,density.mul(immersion));
}

type Axis='x'|'y'|'z';

// Plane mirrors have a moving virtual viewpoint. For each visible
// pane, reflect the eye, its gaze and up vector. The image has opposite
// parity so only the horizontal texture coordinate is reversed.
function reflection(axis:Axis, position:number) {
  const eye=new PerspectiveCamera();
  const target=new RenderTarget(2,2,{type:HalfFloatType});
  const hit=new Box3(new Vector3(-6,-2.7,-2.5),new Vector3(6,2.7,2.5));
  hit.min[axis]=position-.024;
  hit.max[axis]=position+.024;
  const gaze=new Vector3();
  const map=texture(target.texture) as N;
  return {
    sample(uv:N){return map.sample(uv)},
    draw(frustum:Frustum,high:boolean) {
      if(!frustum.intersectsBox(hit))return;
      const size=high?497:294;
      target.setSize(Math.round(size*Math.sqrt(camera.aspect)),Math.round(size/Math.sqrt(camera.aspect)));
      eye.aspect=camera.aspect;eye.fov=camera.fov;
      eye.near=.015;eye.far=29;
      eye.updateProjectionMatrix();
      eye.position.copy(camera.position);
      eye.position[axis]=2*position-eye.position[axis];
      eye.up.set(0,1,0).applyQuaternion(camera.quaternion);
      eye.up[axis]*=-1;
      camera.getWorldDirection(gaze);
      gaze[axis]*=-1;
      eye.lookAt(gaze.add(eye.position));
      renderer.setRenderTarget(target);
      renderer.render(scene,eye);
    }
  };
}

export function interior(layout:Layout) {
  const group = new Group();
  group.name = 'Immersed glass';
  const water=waterColour(layout);
  const toward:N = normalize(p.sub(cameraPosition));
  const air=(threshold:N) => smoothstep(.632,.694,threshold);
  const mask=(x:N,r:number,blur:number)=>float(1).sub(smoothstep(r,r+blur,abs(x)));
  const uv=vec2(float(1).sub((screenUV as N).x), (screenUV as N).y);
  const mirrors:ReturnType<typeof reflection>[]=[];
  function pane(w:number,h:number,x:number,y:number,z:number,rX:number,rY:number,colour:N) {
    const material=new MeshBasicNodeMaterial({side:DoubleSide});
    material.colorNode=colour;
    const panel = new Mesh(new PlaneGeometry(w,h),material);
    panel.rotation.set(rX,rY,0);
    panel.position.set(x,y,z);
    group.add(panel);
  }
  const beyond=(ray:N)=>{
    const glow=smoothstep(-.5,.46,ray.y);
    return water.mul(glow.mul(.89).add(.247)).add(vec3(.09,.11,.107).mul(glow.pow(2))).mul(lamp);
  };
  for(const side of [1,-1,0]) {
    const normal=side?vec3(-side,0,0):vec3(0,0,-1);
    const incidence=abs(dot(toward,normal));
    const ray=reflect(toward,normal);
    const mirror=reflection(side?'x':'z',side?6*side:2.5);
    mirrors.push(mirror);
    const reflected=mirror.sample(uv);
    const image=reflected.rgb.add(beyond(ray).mul(reflected.a.oneMinus()));
    // A tall, diffused source beyond low-iron glass.
    const u=side?p.z.add(toward.z.mul(4.7)):p.x.add(toward.x.mul(5.2));
    const v=p.y.add(toward.y.mul(5.2));
    const light=mask(u.add(side?2.9:4.7),1.15,1.42).mul(mask(v.sub(.83),1.92,2.12));
    const blinds=mask(u.add(side?2.9:4.7),.03,.28).mul(.34);
    const edge=side?p.z.mul(.4):p.x.mul(.166);
    const seam=smoothstep(.989,.999,abs(edge));
    const room=water.mul(v.mul(.132).clamp(-.27,.54).add(side?.63:.421))
      .add(vec3(.61,.79,.74).mul(light).mul(float(1).sub(blinds)).mul(layout==='sanzon'?.12:.416));
    const line = smoothstep(2.656,2.685,p.y).mul(.33).add(seam.mul(.034));
    const glass=mix(image.mul(.87).add(water.mul(lamp).mul(.093)),room.mul(lamp).add(image.mul(.131)),air(incidence)).add(lamp.mul(line));
    pane(side?5.02:12.02,5.425,side*6,0,side?0:2.502,0,side?Math.PI/2:0,glass);
  }
  // Beyond the critical angle the underside is a mirror. Through
  // Snell's window the fish sees a pair of diffused light bars.
  const rip = ripples.sample(p.xz.mul(.213).add(t.mul(vec2(-.012,.021)))).gb.sub(.5);
  const swell = ripples.sample(p.zx.mul(.423).add(t.mul(vec2(.038,.021))).add(rip.mul(.115))).bg.sub(.5);
  const normal=normalize(vec3(rip.x.add(swell.x).mul(.197),-1,rip.y.add(swell.y).mul(.234)));
  const sight=abs(dot(toward,normal));
  const roof=reflection('y',2.7);
  mirrors.push(roof);
  const reflected=roof.sample(uv.add(normal.xz.mul(.32)));
  const mirror=reflected.rgb.add(beyond(reflect(toward,normal)).mul(reflected.a.oneMinus()));
  const distorted=p.xz.add(normal.xz.mul(2.41)).add(toward.xz.mul(1.38));
  const bars=abs(distorted.y).sub(.654);
  const lampImage=mask(distorted.x,4.17,.685).mul(mask(bars,.164,.18).mul(1.88).add(mask(bars,.24,1.35).mul(.53)));
  const dome=vec3(.483,.731,.84).add(lampImage);
  const sky=mix(mirror.mul(.862).add(water.mul(lamp).mul(.13)),dome.mul(lamp),air(sight));
  pane(12.04,5.04,0,2.698,0,Math.PI/2,0,sky);
  scene.add(group);
  const clear=new Color(), frustum=new Frustum(), clip=new Matrix4();
  return (submerged:boolean, high:boolean)=>{
    group.visible=false;
    immersion.value=Number(submerged);
    if(!submerged)return;
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip,camera.coordinateSystem);
    const old=renderer.getRenderTarget();
    const alpha=renderer.getClearAlpha(), background=scene.background;
    renderer.getClearColor(clear);
    scene.background=null;renderer.setClearColor(0,0);
    for(const pane of mirrors)pane.draw(frustum,high);
    renderer.setRenderTarget(old);
    renderer.setClearColor(clear,alpha);
    scene.background=background;
    group.visible=true;
  };
}

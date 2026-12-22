// Same meshes and shaders as the tank. Keep one light, lens and stroke
// phase across every portrait. Called by aquarium-plates.mjs via Vite.
import { Scene, OrthographicCamera, Color, WebGPURenderer, NeutralToneMapping } from 'three/webgpu';
import { freshwater, marine } from '../src/aquarium/species';
import { lamp, seconds } from '../src/aquarium/light';
import { species } from '../src/aquarium/school';
import { skinsReady } from '../src/aquarium/specimen';

export async function studio() {
  const renderer = new WebGPURenderer({antialias:true});
  await renderer.init();
  renderer.setSize(640,400);
  renderer.toneMapping=NeutralToneMapping;
  const scene=new Scene(),camera=new OrthographicCamera(-1.6,1.6,1,-1,.01,10);
  camera.position.z=3;
  scene.background=new Color('#102e3f');
  document.body.replaceChildren(renderer.domElement);
  document.body.style.margin='0';
  lamp.value.setScalar(2.85);
  seconds.value=0;
  let previous;
  return async id=>{
    const model=[...freshwater,...marine].find(f=>f.id===id);
    if(previous){
      scene.remove(previous.mesh);
      for(const mesh of previous.meshes)mesh.dispose();
      for(const material of previous.mesh.material)material.dispose();
    }
    const b=species(4821,6,scene,'rummy',model);
    previous=b;
    b.mesh.geometry=b.meshes[3];
    b.mesh.count=1;
    const height=Math.max(model.id==='fire'?.94:.57,
      (model.form.upper[6]-model.form.lower[6]+model.fins[2]+model.fins[4])/1000);
    const scale=Math.min(3/(model.id==='sword'?1.49:1.14),1.76/height);
    const x=model.id==='sword'?.116:0;
    const y=model.id==='hatchet'?.069:model.id==='fire'?-.1:0;
    b.poses.array.set([x*scale,y*scale,0,scale,0,0,0,1,.54,.68,0,.72,.5,.58,.42,.38,.54,0,0,0,.7,.7]);
    b.poses.needsUpdate=true;
    await skinsReady();
    await renderer.compileAsync(scene,camera);
    renderer.render(scene,camera);
  };
}

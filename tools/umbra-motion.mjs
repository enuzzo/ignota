// Check the actual animated vertex positions, independent of the graphics backend.
// Each arm is contained in an angular sector of a curved bundle. A chord of
// the quadratic bend can differ from the curve by at most k * deltaDepth^2 / 4.
// That error is included in each face bound below.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server:{middlewareMode:true,hmr:false}, appType:'custom' });
globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;
try {
  const load = file => vite.ssrLoadModule('/src/'+file+'.ts');
  const { fromSeed } = await load('genome/genome');
  const { buildPlan } = await load('creature/plans');
  const { creatureKey } = await load('creature/coat');
  const { bodyMesh, newSample } = await load('creature/parts');
  const { animateUmbra } = await load('creature/umbra');
  const seeds=[0,22,79,1685,41762,9999999];
  const phases=120;
  for(const offset of seeds){
    const g=fromSeed(2000000000+offset), plan=buildPlan(g,creatureKey(g));
    const {body}=plan, geometry=bodyMesh(body), pose=animateUmbra(geometry,g);
    const {position,normal,rest}=geometry.attributes;
    const a=body.sample(0,1,0,newSample());
    const {x:dx,y:dy}=body.axis.dir, length=3.5+g.plan.size;
    const depth=i=>(position.getX(i)-a.cx)*dx+(position.getY(i)-a.cy)*dy;
    const side=i=>-(position.getX(i)-a.cx)*dy+(position.getY(i)-a.cy)*dx;
    let minimum=Infinity;
    const radius=length*(.112+.018*g.plan.flare);
    let peakCore=0, peakEdge=0;
    for(let frame=0;frame<phases;frame++){
      pose(frame*0.229);
      let start=0;
      for(const [k,part] of body.parts.entries()){
        const stride=part.sides+1;
        const angle=(k-.5)*Math.PI/3, ca=Math.cos(angle),sa=Math.sin(angle);
        let prev=-Infinity;
        for(let row=0;row<=part.rows;row++){
          const first=start+row*stride, y=depth(first);
          assert.ok(y>prev,'folded axial row');
          for(let j=0;j<stride;j++){
            const i=first+j;
            assert.ok(Math.abs(depth(i)-y)<.000002,'station changed plane');
            assert.ok(Number.isFinite(normal.getX(i)+normal.getY(i)+normal.getZ(i)));
            if(!k){
              // Compare local flexion independently of whole-animal roll.
              if(row===Math.round(.39*part.rows)) {
                const excursion=Math.abs(position.getZ(i)-rest.getZ(i))/radius;
                if(j===part.sides/4) {
                  peakCore=Math.max(peakCore,excursion);
                  // Both faces must project beyond the entire travelling rim.
                  const left=position.getZ(first), right=position.getZ(first+part.sides/2);
                  const top=position.getZ(i), bottom=position.getZ(first+3*part.sides/4);
                  assert.ok(top>Math.max(left,right)+.35*radius,'dorsal volume lost');
                  assert.ok(bottom<Math.min(left,right)-.35*radius,'ventral volume lost');
                }
                if(j===0) peakEdge=Math.max(peakEdge,excursion);
              }
              // Dorsal and ventral halves have the same lateral stations
              // outside the fixed orbits. They must stay strictly ordered.
              if(row>0 && row<.77*part.rows && j>0 && j<part.sides/2) {
                if(side(i)>=side(i-1)) throw Error(JSON.stringify({offset,frame,row,j,y}));
                assert.ok(position.getZ(i)>position.getZ(first+part.sides-j),'inverted fin');
              }
            } else if(row>0){
              const x=side(i)+1.12*y*y/length, z=position.getZ(i);
              const clearance=.5*(x*ca+z*sa)-Math.sqrt(.75)*Math.abs(z*ca-x*sa);
              const error=1.12*(y-prev)**2/(length*(row===1?1:4));
              minimum=Math.min(minimum,clearance-error);
              if(clearance<=error)throw Error(JSON.stringify({offset,frame,k,row,j,clearance,error}));
            }
          }
          prev=y;
        }
        start+=stride*(part.rows+1);
      }
    }
    assert.ok(peakCore>.03 && peakCore<.04,'spindle lost its small recoil');
    assert.ok(peakEdge>.85 && peakEdge<1.1,'fin wave amplitude changed');
    console.log(g.seeds[0],phases,'poses, minimum sector clearance',minimum);
    geometry.dispose();
  }
} finally { await vite.close(); }

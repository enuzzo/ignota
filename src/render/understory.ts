import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { cameraPosition, positionWorld } from 'three/tsl';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';

/**
 * A ring of thickets or scree, fixed on the far soil. At this distance
 * broad variations in transmitted light survive defocus, small veins do
 * not. Bake those broad strokes into one indexed mesh for the whole set.
 */
export function understory(seed: number, dry: boolean, night: boolean, own?: [string, string, string, string]) {
  const positions: number[] = [], colours: number[] = [], faces: number[] = [];
  const key = seed ^ 0x2f6b1c3d;
  const rand = (i: number, slot: number) => unitAt(key, i, slot);
  const tau = Math.PI * 2;
  const palette = (own ?? (dry ? ['#59463d','#ac7655','#c7936b','#eeb885'] :
    night ? ['#031114','#072626','#105856','#468c88'] :
    ['#12220e','#334612','#657829','#cabe56'])).map(hex => new Color(hex));
  function vertex(x: number, y: number, z: number, c: Color, light: number) {
    positions.push(x, y, z);
    colours.push(c.r * light, c.g * light, c.b * light);
  }
  function strip(i: number, stride: number) {
    faces.push(i-stride-1,i-1,i, i-stride-1,i,i-stride);
  }
  // Slabs with offset shoulders, fractured edges and a lit upper facet.
  function stone(i: number, x: number, z: number, r: number) {
    const h = r * (.34 + rand(i,7)*.62);
    const stone = palette[1].clone().lerp(palette[2],rand(i,8));
    for (let k=0;k<=4;k++) {
      for (let j=0;j<=9;j++) {
        const a = j*tau/9, f = rand(i,40+j%9);
        const d = r * (.7+.4*f) * [1,.95,.69,.36,0][k];
        const y = h * [-.4,.22,.68,.86,1][k] * (.85+.25*f);
        vertex(x+d*Math.cos(a)-.24*y,y,z+d*Math.sin(a)*.74,stone,
          (.16+.8*k/4)*(.8-.48*Math.cos(a)+.3*f));
        if (k && j) strip(positions.length/3-1,10);
      }
    }
  }
  // A sheathed blade curves up from the stem and folds back over its
  // tip. The centre crease divides a face in shade from one in sunlight.
  function blade(i: number, x: number, y: number, z: number, a: number, span: number, width: number, rise: number, bow: number) {
    const c = Math.cos(a), s = Math.sin(a);
    const hue = palette[1].clone().lerp(palette[2], rand(i,11));
    if (rand(i,12) > .82) hue.lerp(palette[3],rand(i,13));
    const tilt = rand(i,14) - .5;
    for (let j=0;j<=7;j++) {
      const t = j/7;
      const w = width * (.015 + Math.sin(t*Math.PI)**.7);
      const d = span * t * (.44+.56*t);
      const h = y + t*rise + bow*Math.sin(t*Math.PI);
      for (let side=-1;side<=1;side++) {
        vertex(x + d*c - w*side*s,h+w*(tilt*side+.23*Math.abs(side)),z + d*s + w*side*c,
          hue, (.2+t*.94)*(1+.35*side*c+.22*side));
        if (j && side > -1) strip(positions.length/3-1,3);
      }
    }
  }
  for (let i=0;i<190;i++) {
    const angle = tau*(i+rand(i,0))/190;
    const r = 3.3+rand(i,1)*3.2;
    const x = r*Math.cos(angle), z = r*Math.sin(angle);
    if (dry ? i%5===0 : i%6===0) stone(i,x,z,dry ? .14+rand(i,2)**2*.47 : .13+rand(i,2)*.38);
    if (dry && rand(i,3) < .76) continue;
    const h = dry ? .11+rand(i,5)*.32 : (.26+1.42*rand(i,4)**2)*(.62+(r-3.3)*.33);
    for (let j=0;j<8;j++) {
      const id = 500+i*11+j;
      const a = j*2.4+angle;
      const length = h*(.56+.51*rand(id,2));
      blade(id,x,-.08,z,a,length*(.13+.48*rand(id,3)),length*(dry ? .02 : .022+.085*rand(id,4)),
        length*(.44+.6*rand(id,5)),length*(.08+.21*rand(id,6)));
    }
  }
  // Low tufts fill the transition from the moss to the larger shoots.
  if (!dry) for (let i=300;i<470;i++) {
    const angle = tau*(i+rand(i,0))/170;
    const r = 3.05+rand(i,1)*1.6;
    for (let j=0;j<5;j++) {
      const id = 4000+i*5+j;
      const h = .14+.26*rand(id,5);
      blade(id,r*Math.cos(angle),-.045,r*Math.sin(angle),j*2.4+angle,.39*h,.08*h,h,.21*h);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colours,3));
  geometry.setIndex(faces);
  const material = new MeshBasicNodeMaterial({ side: DoubleSide, vertexColors: true });
  // Keep the shooting corridor clear of tall vegetation on the camera
  // side. From above the entire patch remains visible.
  material.maskNode = (positionWorld as N).xz.normalize().dot((cameraPosition as N).normalize().xz).lessThanEqual(.48);
  const mesh = new Mesh(geometry,material);
  mesh.name = 'understory';
  return { mesh, dispose() { geometry.dispose(); material.dispose(); } };
}

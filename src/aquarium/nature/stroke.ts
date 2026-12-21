// Historical motion study for tools/aquarium-traces.mjs only. Live fish use fish.ts.
// Original tangent control curves fitted to the three overhead tetra
// recordings in docs/AQUARIUM-SWIMMING.md. Rows are 20 ms apart in the
// reference clock. Columns are angles (degrees) at the midpoints of eight
// equal arcs, followed by the free edge. The skull moves as one piece.
const rest = [0,0,0,0,0,0,0,0,0];
const flick = [
  rest,
  [-1,-1,-1,-1,1,4, 4,-10,-13],
  [ 0, 0,-1,-3,0,6,11, -1, -7],
  [ 0, 0,-1,-3,-2,3,13,12,10],
  [ 0, 0,-1,-2,-3,-1,9,19,22],
  [ 0, 0, 0,-1,-3,-3,2,11,15],
  [ 0, 0, 0, 0,-2,-2,-1,0,2],
  rest,
];
const stroke = [
  rest,
  [-1,-1,-1,-1, 2,  5,  0, -6, -9],
  [-2,-2,-4,-5, 3, 13, 12,-12,-20],
  [ 0, 0,-4,-7,-6,  7, 26, 27, 18],
  [ 0, 0,-2,-5,-9, -6, 12, 31, 35],
  [ 0, 0, 0,-1,-5,-11, -8, 10, 17],
  [ 0, 0, 1, 1, 0, -6,-17,-17,-12],
  [ 0, 0, 0, 1, 3,  1,-11,-24,-26],
  [-1,-1,-1, 0, 3,  5, -1,-12,-16],
  [-1,-1,-2,-1, 2,  5,  6,  1, -2],
  [ 0, 0,-1,-1, 0,  3,  6,  9, 10],
  [ 0, 0, 0, 0, 0,  1,  3,  6,  7],
  rest,
];
const sprint = [
  rest, stroke[1], stroke[2], stroke[3],
  [ 1, 1, 1,-2,-8,-10,  4, 26, 31],
  [ 1, 1, 2, 3,-2,-13,-20,  2, 11],
  [-1,-1, 1, 3, 4,  0,-17,-32,-34],
  [-1,-1,-1,-1, 4,  8,  3,-16,-22],
  [ 0, 0,-2,-3,-2,  6, 18,  8,  1],
  [ 0, 0,-1,-3,-5, -1, 12, 25, 29],
  [ 0, 0, 0, 0,-3, -7, -6,  6, 12],
  [ 0, 0, 1, 1,-1, -5,-11,-11, -8],
  [ 0, 0, 1, 1, 0, -2, -8,-18,-21],
  [ 0, 0, 0, 1, 2,  1, -3,-11,-15],
  [ 0, 0, 0, 0, 1,  1, -1, -4, -6],
  rest,
];
const { floor, min, max, PI }=Math;
export const joints=24;

function cubic(a:number,b:number,c:number,d:number,x:number) {
  return b+.5*x*(c-a+x*(2*a-5*b+4*c-d+x*(3*(b-c)+d-a)));
}

// Precompute smooth time and length interpolation once. Compress the
// last interval to the final half station for the edge of the membrane.
function bake(rows:number[][]) {
  const count=(rows.length-1)*10;
  const table=new Float32Array((count+1)*joints);
  const at=(i:number)=>rows[max(0,min(rows.length-1,i))];
  for(let k=0;k<=count;k++){
    const j=floor(k/10), t=k/10-j;
    const knots=rest.map((_,i)=>cubic(at(j-1)[i],at(j)[i],at(j+1)[i],at(j+2)[i],t));
    for(let i=0;i<joints;i++){
      const u=(i+.5)/joints;
      const x=max(0,u*8-.5)+max(0,u*8-7.5);
      const l=floor(x);
      table[k*joints+i]=PI/180*cubic(knots[max(0,l-1)],knots[l],knots[l+1],knots[min(8,l+2)],x-l);
    }
  }
  return {table,count};
}
const clips=[flick,stroke,sprint].map(bake);

// The choice of gait and side is latched until the final ray recovers.
// Sampling a continuous time coordinate keeps the same pose at 30/60/120 Hz.
export class Stroke {
  private clip=clips[1];
  private row=0;
  private fraction=0;
  private strength=0;
  power=0;
  edge=0;
  sample(gait:number, age:number, strength:number) {
    this.clip=clips[gait];
    const {count}=this.clip;
    const at=min(count,max(0,age*500));
    const k=min(count-1,floor(at));
    this.row=k*joints;
    this.fraction=at-k;
    this.strength=strength;
    this.edge=this.angle(joints-1);
    // Propulsion accompanies the fast sweep, not the lateral extremes.
    const u=at/count;
    const cycles=gait===0?1:gait===1?2:3;
    this.power=Math.sin(PI*u)**2*(.52+.48*Math.cos((u-.39)*cycles*2*PI));
  }
  angle(i:number) {
    const a=this.clip.table,k=this.row+i;
    return (a[k]+(a[k+joints]-a[k])*this.fraction)*this.strength;
  }
}

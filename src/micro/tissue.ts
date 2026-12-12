import { BufferGeometry, Float32BufferAttribute, Quaternion, Vector3 } from 'three/webgpu';

const up = new Vector3(0, 0, 1);
const tau = Math.PI * 2;

/** One indexed specimen. Pigment moves across four stops, from tissue to
 * its pale edge, a contrasting stain and ivory. Motion is a local weight. */
export class Tissue {
  // An interior point for a close view, before centring and scaling.
  readonly focus = new Vector3();
  private xyz: number[] = [];
  private stain: number[] = [];
  private faces: number[] = [];
  private weight = 0;

  part(weight: number) { this.weight = weight; }

  vertex(p: Vector3, pigment: number, shade = 1) {
    this.stain.push(pigment, shade, this.weight);
    return this.xyz.push(p.x, p.y, p.z) / 3 - 1;
  }

  tri(a: number, b: number, c: number) {
    this.faces.push(a, b, c);
  }

  private join(start: number, sides: number) {
    for (let i = 0; i < sides; i++) {
      const a = start + i, b = start + (i + 1) % sides;
      this.tri(a, b, a + sides);
      this.tri(b, b + sides, a + sides);
    }
  }

  ball(center: Vector3, radius: number | Vector3, pigment: number, segments = 12, rings = 8, axis?: Vector3) {
    const point = new Vector3();
    const rotation = axis && new Quaternion().setFromUnitVectors(up, axis.clone().normalize());
    const start = this.xyz.length / 3;
    const pole = (sign: number) => {
      point.set(0, 0, sign * (typeof radius === 'number' ? radius : radius.z));
      if (rotation) point.applyQuaternion(rotation);
      return this.vertex(point.add(center), pigment);
    };
    for (let j = 1; j < rings; j++) {
      const theta = Math.PI * (j / rings - .5);
      for (let i = 0; i < segments; i++) {
        const a = tau * i / segments;
        point.set(Math.cos(theta) * Math.cos(a), Math.cos(theta) * Math.sin(a), Math.sin(theta));
        if (typeof radius === 'number') point.multiplyScalar(radius);
        else point.multiply(radius);
        if (rotation) point.applyQuaternion(rotation);
        this.vertex(point.add(center), pigment);
      }
      if (j > 1) this.join(start + (j - 2) * segments, segments);
    }
    const south = pole(-1), north = pole(1), end = start + (rings - 2) * segments;
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      this.tri(south, start + j, start + i);
      this.tri(north, end + i, end + j);
    }
  }

  /** Parallel transport avoids a frame flip on nearly straight sections. */
  tube(points: Vector3[], radius: number | number[], pigment: number | number[], sides = 8,
       motion?: (t: number) => number) {
    const weight = this.weight;
    const start = this.xyz.length / 3;
    const tangent = new Vector3(), previous = new Vector3(), x = new Vector3(), y = new Vector3();
    const rotation = new Quaternion(), point = new Vector3();
    for (let j = 0; j < points.length; j++) {
      if (motion) this.weight = motion(j / (points.length - 1));
      tangent.subVectors(points[Math.min(j + 1, points.length - 1)], points[Math.max(0, j - 1)]).normalize();
      if (tangent.lengthSq() === 0) tangent.copy(j ? previous : up);
      if (j) x.applyQuaternion(rotation.setFromUnitVectors(previous, tangent));
      else x.set(0, 1, 0).cross(Math.abs(tangent.y) < .9 ? tangent : up).normalize();
      y.crossVectors(tangent, x).normalize();
      x.crossVectors(y, tangent);
      previous.copy(tangent);
      const r = typeof radius === 'number' ? radius : radius[j];
      const ink = typeof pigment === 'number' ? pigment : pigment[j];
      for (let i = 0; i < sides; i++) {
        const a = tau * i / sides;
        point.copy(points[j]).addScaledVector(x, r * Math.cos(a)).addScaledVector(y, r * Math.sin(a));
        this.vertex(point, ink);
      }
      if (j) this.join(start + (j - 1) * sides, sides);
    }
    this.weight = weight;
  }

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('stain', new Float32BufferAttribute(this.stain, 3));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    return geometry;
  }
}

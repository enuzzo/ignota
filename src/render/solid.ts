import { Node, type Material, type Mesh, type NodeBuilder } from 'three/webgpu';
import { float } from 'three/tsl';
import type { N } from '../tsl';

/**
 * A shadow map keeps only depth, but three asks the surface's colour for its alpha before it writes
 * that depth. Our skins are drawn colours with no alpha of their own (it reads as 1), and to learn that
 * the whole livery was written out and compiled again for each lamp: two thirds of the shaders of an
 * animal. This is the same colour, answering 1 by itself.
 */
class Solid extends Node {
  static get type() { return 'Solid'; }
  constructor(readonly tint: N) { super(); }
  get a() { return float(1); }
  generateNodeType(builder: NodeBuilder) { return this.tint.getNodeType(builder); }
  setup() { return this.tint; }
}

/** Lets a mesh cast its shadow. A colour with an alpha of its own (a vec4) must not come here. */
export function castSolid(mesh: Mesh) {
  mesh.castShadow = true;
  const material = mesh.material as Material & { colorNode?: N };
  if (material.colorNode && !(material.colorNode instanceof Solid)) material.colorNode = new Solid(material.colorNode) as unknown as N;
}

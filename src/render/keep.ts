import { InstancedMesh, type Material, type Mesh } from 'three/webgpu';

/**
 * three forgets a shader with the last mesh that was drawn with it, so each change of creature wrote and
 * compiled again what the visitor had seen a moment before: every plant and floor of the land, and the coat
 * after any animal without one. The last mesh of each kind stays behind, out of the scene and emptied: its
 * buffers and arrays go at once, its shaders wait for the next of its kind. The kinds are the materials,
 * made once each, so what is kept has an end.
 */
const kept = new Map<string, Mesh>();

/** True once three has drawn a mesh: it then listens for its end. A clump of moss may stand behind the lens all its life. */
const drawn = (mesh: Mesh) => !!(mesh as unknown as { _listeners?: { dispose?: unknown[] } })._listeners?.dispose?.length;

/**
 * Lets go of the meshes of a subject that has left. They must not be drawn again. `where`: the same tissue
 * has other shaders in water and in the haze of the land.
 */
export function retire(meshes: Iterable<Mesh>, where = '') {
  // Two meshes may share a geometry: every kind is read before any is emptied.
  const kinds = [...meshes].map((mesh) => {
    const { attributes, index } = mesh.geometry;
    return [mesh, [where, (mesh.material as Material).uuid, mesh.castShadow, mesh.receiveShadow, !!index, ...Object.keys(attributes).sort()].join()] as const;
  });
  for (const [mesh, kind] of kinds) {
    const { geometry } = mesh;
    mesh.removeFromParent();
    geometry.dispose();
    if (!drawn(mesh)) { mesh.dispose(); continue; }
    kept.get(kind)?.dispose();
    kept.set(kind, mesh);
    if (mesh instanceof InstancedMesh) {
      mesh.instanceMatrix.dispose();
      mesh.instanceColor?.dispose();
      mesh.instanceMatrix.array = new Float32Array(16);
    }
    for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name);
    geometry.setIndex(null);
    geometry.userData = mesh.userData = {};
    // What it did as it was drawn holds on to its subject.
    for (const hook of ['onBeforeRender', 'onAfterRender', 'onBeforeShadow', 'onAfterShadow'] as const) delete (mesh as Partial<Mesh>)[hook];
  }
}

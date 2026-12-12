import { Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshPhysicalNodeMaterial, Quaternion, Vector3, type BufferGeometry } from 'three/webgpu';
import { float, mx_noise_float, positionGeometry, vec3 } from 'three/tsl';
import { buildCarpet, type CarpetOptions } from '../flora/carpet';
import { flora } from '../flora/materials';
import { oklch } from '../creature/palette';
import { unitAt } from '../genome/hash';
import type { N } from '../tsl';

/**
 * The one ground of the land creatures (owner, 2026-12-11: "one soil, the moss of the stalked
 * sporangia, for all"): a cushion of bright green moss shoots with grit and a few stones, built
 * by the flora's carpet (flora/carpet.ts), with dew on the shoots' tips. The drops are tiny
 * mirrors: each catches the low sun as one hard point, which the lens opens into a disc out of
 * focus. The land bed (ground.ts) carries the moss on into the distance.
 */

export interface Moss {
  group: Group;
  /** Shows a share (0..1) of the shoots, stones and drops: the quality tiers thin them out. */
  setShare(share: number): void;
  dispose(): void;
}

/** The moss's colours: young bright green, older yellower cushions, grey grit, red-brown setae. */
export function mossColours() {
  flora.moss.value.copy(oklch(0.6, 0.15, 128));
  flora.moss2.value.copy(oklch(0.52, 0.12, 105));
  flora.stone.value.copy(oklch(0.45, 0.015, 70));
  flora.seta.value.copy(oklch(0.42, 0.11, 35));
  flora.soil.value.copy(oklch(0.24, 0.03, 60));
  flora.pool.value = 0;
}

let dewMaterial: MeshPhysicalNodeMaterial | null = null;
function dew(): MeshPhysicalNodeMaterial {
  if (dewMaterial) return dewMaterial;
  const m = new MeshPhysicalNodeMaterial();
  // Water: almost no colour of its own, a mirror skin, the moss seen dark through it.
  m.colorNode = vec3(0.3, 0.38, 0.22).mul(float(1).add((mx_noise_float((positionGeometry as N).mul(3)) as N).mul(0.2)));
  m.roughness = 0.04;
  m.metalness = 0;
  m.clearcoat = 1;
  m.clearcoatRoughness = 0.02;
  m.ior = 1.33;
  m.specularIntensity = 1;
  // Sun caught inside the drop and thrown out of its far side: a faint warm core.
  m.emissiveNode = vec3(0.35, 0.3, 0.16);
  dewMaterial = m;
  return m;
}

/**
 * Grows the moss round a subject whose foot spans `footRadius` about the origin, in a group the
 * caller sets on the ground. `scale` is the subject's reach: the moss is sized against it.
 */
export function growMoss(seed: number, scale: number, footRadius: number): Moss {
  mossColours();
  const key = (seed ^ 0x51ed270b) >>> 0;
  const rand = (i: number, slot = 0) => unitAt(key, i, slot);
  const height = scale * 0.11;
  const reach = scale * 3.2;
  // Shoots about half their height apart, packed tighter round the foot by the carpet itself.
  const shoots = Math.min(7000, Math.round((Math.PI * reach * reach) / (0.6 * height) ** 2));
  const o: CarpetOptions = { shoots, reach, height, stones: 26, grit: 400, setae: 22, stoneSize: scale * 0.5 };
  // No roots: the subject's own foot lies over the moss, with no collar of soil pushed up.
  const carpet = buildCarpet(rand, o, []);
  void footRadius;
  const group = new Group();
  const meshes: InstancedMesh[] = [];
  for (const part of carpet.parts) {
    // The carpet is sized for a garden; grit and stones follow the subject's scale here.
    group.add(part.mesh);
    meshes.push(part.mesh);
  }
  if (carpet.soil) group.add(carpet.soil);

  // Dew: one drop on a share of the shoots' tips, a few larger ones resting in the cushions.
  const m = new Matrix4(), tip = new Vector3(), q = new Quaternion(), s = new Vector3();
  const tips: Vector3[] = [];
  const shootsMeshes = meshes.slice(0, 3);
  for (const mesh of shootsMeshes) {
    for (let i = 0; i < mesh.count; i += 7) {
      mesh.getMatrixAt(i, m);
      tip.set(0.02, 0.97, 0.02).applyMatrix4(m);
      if (rand(i + tips.length, 300) < 0.45) tips.push(tip.clone());
    }
  }
  const geometry: BufferGeometry = new IcosahedronGeometry(1, 3);
  const drops = new InstancedMesh(geometry, dew(), Math.max(tips.length, 1));
  drops.count = tips.length;
  drops.frustumCulled = false;
  drops.castShadow = false;
  drops.receiveShadow = true;
  tips.forEach((t, i) => {
    const big = rand(i, 301) < 0.06;
    const r = height * (big ? 0.11 + 0.08 * rand(i, 302) : 0.035 + 0.04 * rand(i, 302) ** 2);
    // A drop hangs a little: flattened on top, rounder below.
    s.set(r, r * 0.9, r);
    m.compose(t.setY(t.y + r * 0.4), q.identity(), s);
    drops.setMatrixAt(i, m);
  });
  group.add(drops);
  meshes.push(drops);

  const counts = meshes.map((x) => x.count);
  return {
    group,
    setShare(share: number) {
      meshes.forEach((x, i) => { x.count = Math.max(0, Math.round(counts[i] * share)); });
    },
    dispose() {
      for (const x of meshes) {
        x.geometry.dispose();
        x.dispose();
      }
      carpet.soil?.geometry.dispose();
      carpet.soil?.dispose();
    },
  };
}

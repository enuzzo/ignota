import { Color, DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';
import { positionGeometry, vec2, vec3 } from 'three/tsl';
import { camera, scene } from '../render/stage';
import type { N } from '../tsl';
import { interior, column } from './inside';
import { rimless } from './rimless';
import { level, undulation } from './interface';
import { ceiling } from './surface';
import { wall, showcase } from './backdrop';
import type { Layout } from './catalog';

function pane(width: number, height: number, x: number, y: number, z: number, colour: N, rows = 1, cols = 1) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.colorNode = colour;
  const mesh = new Mesh(new PlaneGeometry(width, height, cols, rows), material);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}

export function waterColumn(layout: Layout) {
  column(layout);
  function rearGlass(light: N) {
    const sheet = pane(12.004, level * 2, 0, 0, -2.5, light, 1, 192);
    const q: N = positionGeometry;
    sheet.material.positionNode = q.add(
      vec3(
        0,
        undulation(vec2(q.x, -2.5))
          .add(0.02)
          .mul(q.y.add(level).div(2 * level)),
        0
      )
    );
    return sheet;
  }
  scene.background = new Color('#050506');
  return rearGlass(wall(layout));
}

export function glass(layout: Layout, rear: Mesh) {
  const start = scene.children.length;
  for (const sign of [-1, 1]) {
    const side = pane(5.003, 5.4, 5.999 * sign, 0, 0, wall(layout).mul(0.91), 1, 84);
    side.rotation.y = Math.PI / 2;
    const sheet: N = positionGeometry;
    side.material.positionNode = sheet.add(
      vec3(
        0,
        undulation(vec2(6 * sign, sheet.x.negate()))
          .add(0.02)
          .mul(sheet.y.add(level).div(2 * level)),
        0
      )
    );
  }
  scene.add(ceiling(layout));
  const exterior = scene.children.slice(start);
  const frame = rimless(layout);
  scene.add(frame);
  let inside: ReturnType<typeof interior> | undefined;
  let previous = 'front';
  let surround: ReturnType<typeof showcase> | undefined;
  const around = () => {
    if (!surround) {
      surround = showcase(layout);
      surround.group.visible = false;
      scene.add(surround.group);
    }
    return surround;
  };
  const within = () => (inside ??= interior(layout));
  const draw = (high: boolean, submerged = false, orbit = false, warm = false) => {
    const next = submerged ? 'inside' : orbit ? 'orbit' : 'front';
    if (previous !== next) {
      previous = next;
      for (const obj of exterior) obj.visible = next === 'front';
      if (orbit) around();
      if (surround) surround.group.visible = next === 'orbit';
      frame.visible = !submerged;
      rear.visible = next !== 'orbit';
      if (submerged) within();
      if (!submerged) inside?.(false, high);
    }
    if (submerged) {
      inside?.(true, high);
      return;
    }
    if (orbit && surround) {
      surround.open.visible = warm || camera.position.y > level - 0.046;
      surround.under.visible = warm || camera.position.y < level + 0.046;
      if (surround.under.visible) {
        frame.visible = false;
        try {
          surround.capture(high);
        } finally {
          frame.visible = true;
        }
      }
    }
  };
  /** What the front view never shows, so that its shaders can be ready before the first turn and the first dive. */
  return Object.assign(draw, { unseen: () => [around().group, within().group] });
}

import { atan, vec2 } from 'three/tsl';
import type { N } from '../tsl';

// Direct light from the pair of bars over the tank, 1 at mid height. A line
// source falls off with distance, not its square, and dims past its ends.
// Everything in the water reads this one field: scenery, fish, rear pane, haze.
const half = 4.4,
  height = 4.38;
export function pool(p: N): N {
  const r = vec2(p.z.mul(0.8), p.y.negate().add(height)).length();
  const span = atan(p.x.add(half).div(r)).sub(atan(p.x.sub(half).div(r)));
  return span.div(r.add(3)).mul(4.72).max(0.01).pow(0.8);
}

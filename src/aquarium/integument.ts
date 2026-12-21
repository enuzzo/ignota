import { atan, cos, float, fwidth, sin, smoothstep } from 'three/tsl';
import type { N } from '../tsl';

// In polar coordinates the fine reflective fibres meet at the pupil.
// Estimate footprint from the unwrapped coordinates to avoid an angular seam.
export function irisFibres(uv: N, radius: N, dust: N): N {
  const footprint = fwidth(uv.x).max(fwidth(uv.y));
  const resolved = float(1).sub(smoothstep(0.028, 0.103, footprint));
  const angle = atan(uv.y, uv.x.add(0.000001));
  const streak = sin(
    angle
      .mul(53)
      .add(cos(angle.mul(13)).mul(2.7))
      .add(dust.mul(2.81))
  );
  const granules = sin(radius.mul(57).add(angle.mul(7)).add(dust.mul(4.4)));
  return streak.mul(0.19).add(granules.mul(0.092)).add(dust.mul(0.37)).mul(resolved).add(0.749);
}

// Ridges follow the curved perimeter of each exposed scale. Suppress
// growth marks before they become smaller than a screen pixel.
export function circuli(u: N, seam: N, rows: number, dust: N): N {
  const footprint = fwidth(u).mul(rows);
  const gate = float(1).sub(smoothstep(0.034, 0.137, footprint));
  return sin(seam.mul(31.416).add(dust.mul(1.16)))
    .mul(gate)
    .mul(0.075);
}

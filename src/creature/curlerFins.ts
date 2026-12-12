import { newSample, smooth, type Part } from './parts';

/** Pull the trunk out into paired folds. Each section of the same indexed
 * skin runs over a wing, around the free edge and back under it to the belly. */
export function curlerFins(part: Part, count: number, radius: number, fringe: number) {
  const sample = part.sample;
  // Put the lip on a whole column, three cells below the horizontal.
  const cell = Math.PI * 2 / part.sides;
  const centre = 3 * cell, width = 14 * cell;
  const shoulder = .205, end = .68;
  // The shoulder carries one broad paddle. A short, deep scallop and a
  // longer, shallower fold trail it. Some animals have a fourth small lip.
  const starts = count === 4 ? [shoulder, .405, .502, .617, end] : [shoulder, .425, .56, end];
  const longest = radius * (2.1 + .72 * fringe);
  const lobes = [1, .51, .38, .2].slice(0, count).map((scale, i) => ({
    start: starts[i], span: starts[i + 1] - starts[i], scale,
    round: [.42, .68, .31, .54][i], lean: [.12, -.38, .14, -.12][i],
  }));

  // A shallow web joins the scallops. Both reach and slope match across
  // each valley, leaving room for a round turn in the pale rim.
  function lengthAt(u: number) {
    const web = .87 * radius * smooth(shoulder, .305, u) * (1 - smooth(.28, end, u));
    for (const lobe of lobes) {
      const t = (u - lobe.start) / lobe.span;
      if (t > 1) continue;
      const arc = Math.sin(Math.PI * (t + lobe.lean * t * (1 - t)));
      const round = lobe.round;
      const tip = arc * arc / (round + (1 - round) * arc * arc);
      return web + (longest * lobe.scale - web) * tip * (1 + .042 * Math.sin(14 * t + lobe.start * 33));
    }
    return 0;
  }

  function bladeAt(u: number, angle: number) {
    if (u <= shoulder || u >= end) return 0;
    const q = (Math.asin(Math.sin(angle)) - centre) / width;
    return Math.abs(q) < 1 ? Math.cos(.5 * Math.PI * q) ** 2 : 0;
  }

  const mid = newSample();
  part.sample = (u, angle, out) => {
    sample(u, angle, out);
    const blade = bladeAt(u, angle);
    if (!blade) return out;
    const side = Math.cos(angle) < 0 ? 1 : -1;
    sample(u, side > 0 ? Math.PI - centre : centre, mid);
    const reach = lengthAt(u) * blade, v = reach / radius;
    // Keep some of the original tube section between the faces even at
    // full extension. Bend both layers together over the same soft rays.
    const thin = .45 * smooth(0, 1.45, v);
    const flute = .03 * Math.sin(u * 150) + .014 * Math.sin(u * 233);
    out.px += thin * (mid.px - out.px) - reach * (.47 + .112 * v);
    out.py += thin * (mid.py - out.py) - reach * (.14 + .23 * v - .029 * v * v + flute);
    out.pz += thin * (mid.pz - out.pz) + side * reach;
    out.r *= 1 - .95 * smooth(0, 1.65, v);
    return out;
  };

  part.aux = (u, angle, out) => {
    const blade = bladeAt(u, angle);
    const length = blade ? lengthAt(u) : 0;
    // Carry spots onto the web and reserve the pale band for the lip.
    const margin = blade * smooth(0, .68 * radius, length);
    out[0] = .41 * smooth(0, .035, margin) + 1.24 * margin;
    // The shoulder and both bead rows follow the trunk. Beyond them the
    // two faces flex in phase, with a delay along the edge and down the body.
    const free = Math.max(0, (blade - .42) / .58);
    const lift = .062 * length * length / radius;
    out[1] = lift * free * free;
    out[2] = 7 * u + .38 * length * blade / radius;
    out[3] = length ? -Math.sign(Math.cos(angle)) * 2 * lift * free / (.58 * length) : 0;
  };
  return bladeAt;
}

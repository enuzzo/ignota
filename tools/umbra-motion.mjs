// Checks the night arms' rig on the posed vertices, independent of the graphics backend:
// finite values, unit normals, closed seams, arms that never stretch, a head that never moves
// under its eyes, no jump between frames, and the same rest pose the lens frames.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
globalThis.location ??= new URL('http://localhost/');
globalThis.window ??= globalThis;
try {
  const load = (file) => vite.ssrLoadModule(`/src/${file}.ts`);
  const { fromSeed } = await load('genome/genome');
  const { cephalopod } = await load('genome/cephalopod');
  const { buildPlan } = await load('creature/plans');
  const { creatureKey } = await load('creature/coat');
  const { bodyMesh } = await load('creature/parts');
  const { animateUmbra } = await load('creature/umbra');
  const forms = new Set();
  for (const offset of [0, 22, 1685, 4821, 5798, 8729, 11660, 13614, 14591, 21430, 41762, 9999999]) {
    const g = fromSeed(2000000000 + offset), { form, arms, feelers } = cephalopod(g.plan);
    forms.add(form);
    const plan = buildPlan(g, creatureKey(g)), mesh = bodyMesh(plan.body), pose = animateUmbra(mesh, g);
    const L = 3.7 + g.plan.size, P = mesh.attributes.position.array, N = mesh.attributes.normal.array, rest = mesh.attributes.rest.array;
    const n = arms + feelers, { rows: steps, sides: round } = plan.body.parts[0], row = round + 1;
    const hood = plan.body.parts.at(-1), start = P.length / 3 - (hood.rows + 1) * (hood.sides + 1);
    assert.equal(plan.body.parts.length, n + 2);
    // Mean of a ring is the arm's centre line up to a small, constant offset.
    const spine = (A, k, i) => [0, 1, 2].map((c) => { let sum = 0; for (let j = 0; j < round; j++) sum += A[3 * ((k * (steps + 1) + i) * row + j) + c] / round; return sum; });
    const length = (A, k) => { let sum = 0; for (let i = 0; i < steps; i++) sum += Math.hypot(...spine(A, k, i + 1).map((v, c) => v - spine(A, k, i)[c])); return sum; };
    const lengths = Array.from({ length: n }, (_, k) => length(rest, k));
    let before = null, fastest = 0, stretch = 0;
    for (let f = 0; f < 1500; f++) {
      const t = f / 30, fright = f >= 900 ? (f - 900) / 30 : 99;
      pose(t, 0.3 * Math.sin(t * 0.4), fright);
      if (f % 25 === 0) {
        for (let i = 0; i < P.length; i++) assert.ok(Number.isFinite(P[i]) && Number.isFinite(N[i]), `${offset} ${form} t=${t} value ${i}`);
        for (let i = 0; i < N.length; i += 3) assert.ok(Math.abs(Math.hypot(N[i], N[i + 1], N[i + 2]) - 1) < 2e-2, `${offset} ${form} normal ${i / 3}`);
        for (let i = 0; i <= hood.rows; i++) for (let c = 0; c < 3; c++) {
          const a = 3 * (start + i * (hood.sides + 1)) + c;
          assert.ok(Math.abs(P[a] - P[a + 3 * hood.sides]) < 1e-4, `${offset} ${form} seam ${i}`);
        }
        for (let k = 0; k < n; k++) stretch = Math.max(stretch, Math.abs(length(P, k) / lengths[k] - 1));
        // The band that carries the eyes.
        for (let i = 62; i <= 65; i++) for (let j = 0; j < hood.sides; j++) for (let c = 0; c < 3; c++) {
          const a = 3 * (start + i * (hood.sides + 1) + j) + c;
          assert.ok(Math.abs(P[a] - rest[a]) < 0.012 * L, `${offset} ${form} head moves at row ${i}: ${P[a] - rest[a]}`);
        }
      }
      if (before) for (let i = 0; i < P.length; i += 21) fastest = Math.max(fastest, Math.hypot(P[i] - before[i], P[i + 1] - before[i + 1], P[i + 2] - before[i + 2]));
      before = P.slice();
    }
    assert.ok(stretch < 0.03, `${offset} ${form} arms stretch ${stretch}`);
    assert.ok(fastest < 0.09 * L, `${offset} ${form} jumps ${fastest / L} of its size in a frame`);
    console.log(offset, form, `${arms}+${feelers}`, `vertices ${P.length / 3}`, `stretch ${(100 * stretch).toFixed(1)}%`, `fastest ${(fastest * 30 / L).toFixed(2)} sizes/s`);
  }
  assert.equal(forms.size, 5);
  console.log('umbra rig: ok');
} finally { await vite.close(); }

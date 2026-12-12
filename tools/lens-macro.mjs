// Check thin-lens projection and the radius of the defocus disc at infinity.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { PerspectiveCamera } from 'three/webgpu';

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
try {
  const { applyLens, lens, lensState, LENSES, framingDistance, blurOneRadiusBehind } =
    await vite.ssrLoadModule('/src/render/lens.ts');
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, [actual, expected]);
  for (const { focal } of LENSES) {
    lens.focal = focal;
    lens.stop = 8;
    for (const aspect of [1.6, .5]) {
      const camera = new PerspectiveCamera(10, aspect);
      const height = aspect > 1 ? 24 : 36;
      const depth = 3, framing = framingDistance(depth);
      const m0 = focal / (framing * 10 - focal);
      const base = blurOneRadiusBehind(8) * (framing + depth) / depth;
      const radius = focal * m0 / (2 * 8) * 1000 / height;
      let last = 0;
      for (let i = 0; i <= 40; i++) {
        const m = m0 * 2 ** (i / 20);
        const distance = focal * (1 + 1 / m) / 10;
        applyLens(camera, distance, 1000, { depth, framing });
        close(lensState.m, m);
        close(2 * focal * (1 + m) * Math.tan(camera.fov * Math.PI / 360), height);
        assert.ok(lensState.blur > last);
        last = lensState.blur;
        if (!i) close(last, base);
      }
      close(last, Math.min(880, 4 * base * (radius / base) ** .6));
    }
  }
  console.log('Three focal lengths, two sensor orientations and 41 magnifications passed.');
} finally { await vite.close(); }

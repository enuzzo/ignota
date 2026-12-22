/**
 * Packs the photographed skins (refs/pelli, outside git) into public/skins.webp.
 *
 *   node tools/skins.mjs <folder with the pngs>
 *
 * Every skin becomes two grey tiles of 512 pixels that repeat without a seam: above, its relief
 * (lightness with the slow light and shade taken out), below, where its pigment lies. The animal's own
 * palette gives them colour (creature/tissue.ts), so one photograph serves every seed. Eight
 * skins side by side, in the order of SKINS there.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ORDER = ['mantle', 'carapace', 'stereom', 'nacre', 'jelly', 'leather', 'cephalopod', 'sponge'];
const N = 512, PAD = 128, W = N + PAD;
const dir = process.argv[2];
if (!dir) throw new Error('usage: node tools/skins.mjs <folder with the pngs>');

/** Mean of a repeating tile over a box of radius r, twice: close to a Gaussian. */
function blur(a, r) {
  let src = a;
  for (let pass = 0; pass < 4; pass++) {
    const out = new Float32Array(N * N), across = pass % 2 === 0;
    for (let k = 0; k < N; k++) {
      const at = (i) => { const j = ((i % N) + N) % N; return across ? k * N + j : j * N + k; };
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += src[at(i)];
      for (let i = 0; i < N; i++) { out[at(i)] = sum / (2 * r + 1); sum += src[at(i + r + 1)] - src[at(i - r)]; }
    }
    src = out;
  }
  return src;
}

/** Folds the far border over the near one. Weights keep the contrast of the blended band. */
function wrap(a) {
  let mean = 0;
  for (const v of a) mean += v / a.length;
  const share = (i) => { const t = Math.min(i / PAD, 1), s = t * t * (3 - 2 * t), l = Math.hypot(s, 1 - s); return [s / l, (1 - s) / l]; };
  const mid = new Float32Array(N * W), out = new Float32Array(N * N);
  for (let y = 0; y < W; y++) for (let x = 0; x < N; x++) { const [p, q] = share(x); mid[y * N + x] = p * (a[y * W + x] - mean) + (q > 0 ? q * (a[y * W + x + N] - mean) : 0); }
  for (let y = 0; y < N; y++) { const [p, q] = share(y); for (let x = 0; x < N; x++) out[y * N + x] = mean + p * mid[y * N + x] + (q > 0 ? q * mid[(y + N) * N + x] : 0); }
  return out;
}

const sheet = new Uint8Array(N * 8 * N * 2);
ORDER.forEach((name, k) => {
  const raw = execFileSync('magick', [join(dir, `${name}.png`), '-resize', `${W}x${W}!`, '-depth', '8', 'rgb:-'], { maxBuffer: 1 << 26 });
  const light = new Float32Array(W * W), stain = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) {
    const r = raw[i * 3], g = raw[i * 3 + 1], b = raw[i * 3 + 2];
    light[i] = Math.log(0.3 * r + 0.59 * g + 0.11 * b + 12);
    stain[i] = 1 - (Math.min(r, g, b) + 8) / (Math.max(r, g, b) + 8);
  }
  const L = wrap(light), S = wrap(stain), slow = blur(L, 40);
  let dev = 0, mean = 0, sd = 0;
  for (let i = 0; i < N * N; i++) { L[i] -= slow[i]; dev += L[i] ** 2; mean += S[i] / (N * N); }
  dev = Math.sqrt(dev / (N * N));
  for (const v of S) sd += (v - mean) ** 2 / (N * N);
  sd = Math.sqrt(sd);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, t = Math.min(Math.max((S[i] - mean) / (2.2 * sd), 0), 1);
    sheet[y * N * 8 + k * N + x] = Math.min(Math.max(127.5 + (L[i] / dev) * 40, 0), 255);
    sheet[(y + N) * N * 8 + k * N + x] = 255 * t * t * (3 - 2 * t);
  }
});
const tmp = mkdtempSync(join(tmpdir(), 'skins-'));
try {
  writeFileSync(join(tmp, 'a.pgm'), Buffer.concat([Buffer.from(`P5\n${N * 8} ${N * 2}\n255\n`), sheet]));
  execFileSync('cwebp', ['-quiet', '-q', '52', '-m', '6', join(tmp, 'a.pgm'), '-o', 'public/skins.webp']);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

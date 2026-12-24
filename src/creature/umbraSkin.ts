import { Color, DoubleSide } from 'three/webgpu';
import { abs, attribute, cos, dot, exp, float, floor, fract, fwidth, length, max, mix, mx_noise_float, normalView, positionGeometry, positionViewDirection, select, sin, smoothstep, step, uniform, vec3 } from 'three/tsl';
import { cephalopod, type CephForm } from '../genome/cephalopod';
import type { Genome } from '../genome/genome';
import { unitAt } from '../genome/hash';
import { sway } from '../motion/sway';
import type { N } from '../tsl';
import type { FleshMaterial } from './flesh';
import { filmAt, flesh, frosted, seeThrough, skin } from './material';
import { micro, relief } from './micro';
import { oklch, type Palette } from './palette';
import { photophoreLight } from './photophores';
import { shared } from './wardrobe';

/**
 * The skin of the night arms. Three layers, as in living cephalopods: a glassy ground, pigment
 * sacs (chromatophores) that open and close as slow clouds of colour travel from the mantle to the
 * arm tips, and light organs. Pigment and organs lie in rest coordinates, so they never slide on
 * the moving flesh; a touch is felt in posed coordinates, so its ring spreads from the finger.
 */
const hue = shared({
  deep: uniform(new Color()), pale: uniform(new Color()), warm: uniform(new Color()), cold: uniform(new Color()), light: uniform(new Color()),
  /** Size of a pigment sac's cell and of the whole animal, world units. */
  cell: uniform(0.05), size: uniform(4),
  /** Contrast of the travelling clouds, bars across the arms, clarity of the mantle, suckers down the arms. */
  cloud: uniform(1), bars: uniform(0), glass: uniform(0), suckers: uniform(24), web: uniform(1),
});

type Tone = [light: number, chroma: number, hue: number];
/** Ground, pale tissue, two pigments and the colour of the light organs, per anatomy. */
const DRESS: Record<CephForm, { deep: Tone; pale: Tone; warm: Tone; cold: Tone; light: Tone; cloud: number; bars: number; glass: number }> = {
  spindle: { deep: [0.47, 0.13, 258], pale: [0.86, 0.06, 228], warm: [0.42, 0.17, 300], cold: [0.3, 0.13, 264], light: [0.9, 0.12, 200], cloud: 1, bars: 0.25, glass: 0.12 },
  eared: { deep: [0.68, 0.13, 38], pale: [0.92, 0.055, 62], warm: [0.55, 0.18, 24], cold: [0.5, 0.15, 350], light: [0.93, 0.09, 85], cloud: 0.75, bars: 0, glass: 0.16 },
  cloak: { deep: [0.44, 0.15, 14], pale: [0.72, 0.13, 22], warm: [0.33, 0.13, 20], cold: [0.27, 0.1, 340], light: [0.9, 0.1, 222], cloud: 0.7, bars: 0.15, glass: 0.05 },
  glass: { deep: [0.68, 0.08, 218], pale: [0.95, 0.025, 205], warm: [0.52, 0.17, 38], cold: [0.55, 0.12, 285], light: [0.9, 0.14, 78], cloud: 0.9, bars: 0.35, glass: 0.8 },
  cape: { deep: [0.5, 0.18, 322], pale: [0.88, 0.07, 350], warm: [0.42, 0.2, 345], cold: [0.38, 0.17, 292], light: [0.92, 0.13, 168], cloud: 1, bars: 0.8, glass: 0.14 },
};

/** Colours of one animal, for the studio's palette and for the skin. */
export function dressUmbra(palette: Palette, genome: Genome) {
  const { form } = cephalopod(genome.plan), d = DRESS[form], gene = genome.palette;
  const turn = 34 * (gene.hue / 360 - 0.5), bright = 0.07 * (gene.light - 0.5), rich = 0.62 + 0.4 * gene.chroma;
  const tone = ([l, c, h]: Tone, shift = 1) => oklch(l + bright, c * rich, h + turn * shift);
  palette.skin.copy(tone(d.deep));
  palette.pale.copy(tone(d.pale));
  palette.mark.copy(tone(d.cold));
  palette.inner.copy(tone(d.pale)).lerp(palette.skin, 0.35);
  palette.tip.copy(tone(d.light, -0.8));
  hue.deep.value.copy(palette.skin);
  hue.pale.value.copy(palette.pale);
  hue.warm.value.copy(tone(d.warm));
  hue.cold.value.copy(palette.mark);
  hue.light.value.copy(palette.tip);
  hue.size.value = 3.7 + genome.plan.size;
  hue.cell.value = hue.size.value * (0.0105 + 0.005 * genome.plan.ribs);
  hue.cloud.value = d.cloud * (0.75 + 0.4 * genome.plan.gap);
  hue.bars.value = Math.min(1, d.bars * (0.5 + genome.plan.rise));
  hue.glass.value = d.glass;
  hue.web.value = form === 'spindle' || form === 'glass' ? 0 : 1;
  hue.suckers.value = 20 + Math.round(10 * genome.plan.fringe);
}

/** Velata: half keep the cobalt of the owner's reference, the others turn to sea green, violet or wine. */
export function dressVeiled(palette: Palette, genome: Genome) {
  const pick = unitAt(genome.seeds[0], 0, 640), own = 0.04 * (unitAt(genome.seeds[0], 1, 640) - 0.5);
  const turn = own + (pick < 0.46 ? 0 : pick < 0.64 ? -0.13 : pick < 0.84 ? 0.11 : 0.3);
  // Reds and violets of the deep are dull: at the reference's saturation they read as neon.
  const calm = turn > 0.2 ? -0.34 : turn > 0.08 ? -0.22 : 0;
  for (const c of [palette.skin, palette.pale, palette.mark, palette.inner]) c.offsetHSL(turn, calm, 0);
}

const hash = (p: N): N => {
  const a = fract((p as N).mul(0.1031)) as N, b = a.add(dot(a, a.zyx.add(31.32))) as N;
  return fract(b.x.add(b.y).mul(b.z));
};

/**
 * Pigment sacs at rest point `p`: (cover, which pigment). `open` 0..1 is how far the muscles have
 * drawn them out. Once a cell is smaller than about three pixels the field turns into its mean
 * colour, so a far animal shows smooth clouds instead of a crawling grain.
 */
const sacs = (p: N, open: N, px: N): { cover: N; kind: N } => {
  const q = p.div(hue.cell), i = floor(q), f = fract(q);
  const centre = vec3(hash(i.add(3.1)), hash(i.add(vec3(17.3, 5.1, 9.7))), hash(i.add(vec3(5.7, 29.1, 13.3)))).mul(0.6).add(0.2);
  const own = hash(i.add(vec3(41.9, 11.3, 23.7)));
  const r = open.mul(own.mul(0.22).add(0.36)).add(0.045);
  const soft = (px as N).div(hue.cell).clamp(0.02, 0.5);
  const near = float(1).sub(smoothstep(r.sub(soft), r.add(soft), length(f.sub(centre))));
  const far = smoothstep(0.12, 0.34, soft);
  return { cover: mix(near, r.mul(r).mul(2.4).min(0.62), far), kind: mix(step(0.55, own), float(0.45), far) };
};

export function umbraMaterial(): FleshMaterial {
  const m = flesh();
  m.side = DoubleSide;
  const p = attribute('rest', 'vec3') as N, region = attribute('region', 'vec4') as N;
  const time = sway.time as N, px = length(fwidth(p));
  const arm = step(2.5, region.x), disc = step(region.x, -0.5);
  const s = region.z, fin = region.y.mul(float(1).sub(arm)).mul(float(1).sub(disc));
  const web = smoothstep(0.98, 1.06, region.x).mul(float(1).sub(arm)), mantle = float(1).sub(max(web, arm)).mul(float(1).sub(disc));
  // Place along the whole animal, 0 at the mantle tip, 1 at the crown, 2 at the end of the arms.
  const place = select(region.x.greaterThan(2.5), s.add(1), region.x.max(0));
  const round = region.w.sub(2);
  const rib = select(region.x.greaterThan(2.5), float(1), abs(region.w.sub(0.5)).mul(2).pow(3).mul(web));

  const slow = mx_noise_float(p.mul(1.5)) as N, fine = mx_noise_float(p.mul(7)) as N;
  // Touch: a front of light and of pallor runs out from the finger, then a slow afterglow.
  const age = sway.tap.x as N, away = length((positionGeometry as N).sub(sway.tapPoint)).div(hue.size);
  const front = away.sub(age.mul(0.42));
  const ring = exp(front.div(0.055).pow(2).negate()).mul(exp(age.mul(-0.55)));
  const wake = smoothstep(0, -0.12, front).mul(exp(age.mul(-0.42)));

  // Two clouds travel down the body at different paces; where they meet the sacs open widest.
  const flow = place.mul(4.4).sub(time.mul(0.52)).add(slow.mul(2.6));
  const cloud = smoothstep(-0.25, 0.95, sin(flow).mul(0.68).add(sin(place.mul(2.1).sub(time.mul(0.23)).add(slow.mul(3.8)).add(1.3)).mul(0.5)));
  const band = smoothstep(0.1, 0.75, sin(place.mul(31).add(fine.mul(1.1)))).mul(max(arm, web.mul(0.7))).mul(hue.bars);
  const open = cloud.mul(hue.cloud).mul(0.8).add(band.mul(0.45)).add(0.12).mul(float(1).sub(wake.mul(0.8))).clamp(0, 1);
  const pigment = sacs(p, open, px);

  // Ground: pale over the back of the mantle and round the crown, deeper to the edges.
  const spine = float(1).sub(smoothstep(0.02, 0.5, fin)).mul(smoothstep(0.05, 0.45, region.x)).mul(mantle);
  const crown = smoothstep(0.62, 0.98, place).mul(float(1).sub(smoothstep(1.02, 1.5, place)));
  const paleness = spine.mul(0.34).add(crown.mul(0.4)).add(rib.mul(0.22)).add(fine.mul(0.14)).add(slow.mul(0.16)).clamp(0, 0.9);
  const ground = mix(hue.deep as N, hue.pale as N, paleness);
  const ink = mix(hue.cold as N, hue.warm as N, pigment.kind);
  const dyed = mix(ground, ink, pigment.cover.mul(0.82));
  // Suckers in two rows down the oral side: a pale rim round a dark cup, closer towards the tip.
  const oral = abs(round.sub(0.5));
  const run = (hue.suckers as N).mul(float(1).sub(float(1).sub(s).pow(0.72)));
  const cup = length(vec3(fract(run.add(step(0.5, round).mul(0.5))).sub(0.5).mul(1.9), oral.sub(0.085).div(0.07), 0));
  const keep = arm.mul(float(1).sub(smoothstep(0.25, 0.7, fwidth(run)))).mul(float(1).sub(smoothstep(0.82, 0.97, s)));
  const lip = smoothstep(1, 0.8, cup).mul(smoothstep(0.38, 0.55, cup)).mul(keep), pit = smoothstep(0.5, 0.35, cup).mul(keep);
  const tissue = mix(mix(dyed, hue.pale as N, lip.mul(0.9)), (hue.cold as N).mul(0.5), pit.mul(0.8));
  const mouth = mix(tissue, (hue.warm as N).mul(0.35), disc.mul(smoothstep(0.1, 0.9, region.y)));
  const facing = abs(dot(normalView, positionViewDirection)) as N;

  m.colorNode = seeThrough(mouth.mul(fine.mul(0.1).add(1)), max(pigment.cover, float(0.35)).add(arm.mul(0.4)).min(1));
  m.roughnessNode = float(0.5).add(slow.mul(0.12)).sub(pigment.cover.mul(0.06));
  const thin = max(fin, web.mul(smoothstep(0.02, 0.3, s)).mul(float(1).sub(rib)));
  m.radiusNode = (hue.size as N).mul(0.028).mul(float(1).sub(thin.mul(0.93))).mul(float(1).sub(arm.mul(s.mul(0.5).add(0.4))));
  m.glowNode = float(0.75).add(thin.mul(0.5));
  m.transparent = true;
  // Where the web is only a fold between the arms it thins away to nothing.
  const scrap = web.mul(float(1).sub(hue.web)).mul(smoothstep(0, 0.75, s));
  const clearSkin = thin.mul(0.34).add((hue.glass as N).mul(mantle).mul(float(1).sub(crown.mul(0.8))));
  // (the web is whole where it leaves the head, so the root of an arm sinks into it unseen)
  m.opacityNode = float(1).sub(clearSkin.mul(facing.mul(0.85).add(0.15)).mul(float(1).sub(pigment.cover.mul(0.45)))).clamp(0.2, 1).mul(float(1).sub(scrap));

  // Through a glass wall shows the one organ that cannot be made clear: the gland, a lit spindle.
  const inner = smoothstep(0.42, 0.98, facing.add(fine.mul(0.05))).mul(smoothstep(0.34, 0.5, region.x)).mul(float(1).sub(smoothstep(0.62, 0.76, region.x)));
  const gland = inner.mul(mantle).mul(float(1).sub(smoothstep(0.02, 0.2, fin))).mul(smoothstep(0.5, 0.7, hue.glass));

  // Light organs: a scatter over the mantle, a row down the back of each arm, a lamp at each tip.
  // Swells of brightness follow the pigment clouds, half a wave behind them.
  const swell = smoothstep(0.1, 1, sin(flow.add(2.6)));
  const row = fract(run.mul(0.5)).sub(0.5).abs();
  const off = abs(fract(round.add(0.5)).sub(0.5));
  const bead = smoothstep(1, 0.35, length(vec3(row.div(0.15), off.div(0.062), 0))).mul(arm).mul(float(1).sub(smoothstep(0.2, 0.5, fwidth(run))));
  const tip = arm.mul(smoothstep(0.86, 1, s));
  const hem = web.mul(smoothstep(0.93, 1, s)).mul(smoothstep(0.35, 0.95, cos(region.w.mul(Math.PI * 2 * 7))));
  const organs = bead.mul(0.8).add(tip.mul(1.5)).add(hem.mul(0.7));
  const alive = swell.mul(1.1).add(0.28).add(ring.mul(7)).add(wake.mul(1.5));
  const q = p.mul(1.5);
  const stars = photophoreLight(q, length(fwidth(q)).mul(0.7)).mul(float(1).sub(tip)).mul(swell.mul(0.9).add(0.35).add(ring.mul(3)).add(wake));
  m.emissiveNode = stars.add((hue.light as N).mul(organs.mul(alive)))
    .add((hue.light as N).mul(ring.mul(thin.mul(0.7).add(0.35)).add(wake.mul(0.07))))
    .add(frosted(tissue, thin.mul(0.5)).mul(0.9))
    .add((hue.light as N).mul(gland.mul(sin(time.mul(0.9)).mul(0.12).add(0.5))))
    .add(tissue.mul(0.13));
  m.aoNode = (attribute('shade', 'float') as N).mul(0.8).add(0.2);
  skin(m, relief(p, px, float(1)).mul((micro.close as N).mul(0.5).add(0.18)), (g) => g, filmAt(slow));
  return m;
}

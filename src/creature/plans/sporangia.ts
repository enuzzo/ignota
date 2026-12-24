import { sporangiaCount } from '../../genome/landCounts';
import { Vector3 } from 'three/webgpu';
import type { Genome } from '../../genome/genome';
import { unitAt } from '../../genome/hash';
import type { ElementKind } from '../elements';
import { Body, type Lobe, type Part, type SurfaceSample, lobesPart, smooth, tubePart } from '../parts';
import { TAU, UP, V, choose } from './shared';
import type { Plan, Zone } from './types';

// ---------------------------------------------------------------------------------------
// Sporangia (land): a colony of slender stalks rising from one shared foot spread on the moss,
// each carrying a round or egg-shaped head, like a slime mould's fruiting bodies but invented:
// the heads are crusted with small bumps and short fingers tipped in the accent colour, the
// stalks carry a few beads, the foot is a low lobed crust. Owner's choice, 2026-12-11.

export function sporangia(genome: Genome, pk: number): Plan {
  const P = genome.plan, o = genome.organs;
  // The foot: a low, lobed crust the stalks rise from, its edge spreading over the ground.
  // One individual: how many stalks, how they stand, what they carry.
  const pickOf = <T,>(k: number, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(unitAt(pk, 60, k) * list.length))];
  const { habit, stalks: ns } = sporangiaCount(genome, pk);
  const fruit = pickOf(1, ['ball', 'egg', 'berry', 'club', 'disc', 'mitre', 'egg'] as const);
  // How much of a head the crust covers: bare gel, patches, or all of it.
  const cover = pickOf(4, [1, 0.12, 0.45, 1, 0.25]), quills = pickOf(5, [0, 0.3, -0.35, 0]);
  const rf = (0.42 + 0.14 * P.size) * { colony: 1, solo: 0.72, crowd: 1.25, nodding: 0.9, fan: 0.85, squat: 1.3 }[habit];
  const footLobes: Lobe[] = [{ c: V(0, 0, 0), r: rf, pole: V(0, 1, 0) }];
  const nf = 3 + Math.floor(unitAt(pk, 1, 0) * 3.999);
  for (let i = 0; i < nf; i++) {
    const a = (i / nf) * TAU + unitAt(pk, 2 + i, 0) * 1.2, d = rf * (0.7 + 0.35 * unitAt(pk, 2 + i, 1));
    footLobes.push({ c: V(Math.cos(a) * d, -0.04, Math.sin(a) * d), r: rf * (0.5 + 0.25 * unitAt(pk, 2 + i, 2)), pole: V(0, 1, 0) });
  }
  const flat = pickOf(2, [0.3, 0.16, 0.55, 0.3]);
  const foot = lobesPart({ role: 'foot', centre: V(0, 0.02, 0), lobes: footLobes, flat, lumps: 0.08, lumpSeed: pk & 1023, free: () => 0, rows: 40, sides: 64 });
  // The coat is shared out over stalks without a neck.
  const parts: Part[] = [foot], slender: Part[] = [foot];
  const footTop = rf * flat;

  // Stalks: five to nine, leaning a little apart, of different heights; each a thin tube that
  // narrows upwards and ends inside its head.
  const headScale = { colony: 1, solo: 1.9, crowd: 0.72, nodding: 1.12, fan: 0.95, squat: 1.35 }[habit] * (0.8 + 0.4 * unitAt(pk, 60, 3)), stout = { colony: 1, solo: 1.7, crowd: 0.75, nodding: 1, fan: 1, squat: 1.8 }[habit];
  const r0 = (0.04 + 0.02 * P.size) * stout;
  const heads: { at: Vector3; dir: Vector3; r: number; egg: number }[] = [];
  const stalks: number[] = [];
  let maxY = footTop;
  for (let s = 0; s < ns; s++) {
    const az = habit === 'fan' ? (s % 2) * Math.PI + 0.25 * (unitAt(pk, 20 + s, 0) - 0.5) : (s / ns) * TAU + (unitAt(pk, 20 + s, 0) - 0.5) * 1.1;
    // The outer ones lean more; a few stand nearly straight in the middle.
    const ring = habit === 'fan' ? Math.ceil(s / 2) / Math.max(1, Math.floor(ns / 2)) : s === 0 ? 0 : 0.35 + 0.65 * unitAt(pk, 20 + s, 1);
    const tilt = (0.08 + 0.42 * ring) * (0.6 + 0.6 * P.lean) * (habit === 'fan' ? 1.7 : 1);
    const L = (1.5 + 0.9 * P.tall) * (0.62 + 0.45 * unitAt(pk, 20 + s, 2)) * (1.05 - 0.25 * ring) * (habit === 'squat' ? 0.42 : habit === 'solo' ? 1.15 : 1);
    const start = V(Math.cos(az) * rf * 0.6 * ring, footTop * 0.5, Math.sin(az) * rf * 0.6 * ring);
    const d = V(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az));
    const pts: Vector3[] = [start.clone()];
    const p = start.clone(), h1 = unitAt(pk, 20 + s, 3) * TAU;
    const STEPS = 24;
    for (let i = 1; i <= STEPS; i++) {
      // A slow S: the stalk bows a little one way, then the other.
      d.x += 0.018 * Math.sin(i * 0.3 + h1);
      d.z += 0.018 * Math.cos(i * 0.26 + h1);
      // Nodding stalks bow over under their heads.
      if (habit === 'nodding' && i > 11) { d.x += 0.16 * Math.cos(az); d.z += 0.16 * Math.sin(az); d.y -= 0.17; }
      d.normalize();
      p.addScaledVector(d, L / STEPS);
      pts.push(p.clone());
    }
    const rs = r0 * (0.85 + 0.3 * unitAt(pk, 20 + s, 4));
    const r = headScale * (0.26 + 0.1 * P.flare) * (0.8 + 0.4 * unitAt(pk, 20 + s, 5)) * (1.1 - 0.2 * ring);
    // A disc is thin and sits higher: the stalk goes on until it is as deep in it as in a ball.
    const core = fruit === 'disc' ? 0.55 : 1, beyond = (1 - core) * r, long = 1 + beyond / L;
    // Where it goes into its head, over how much of its length it opens to do so, and by how much: a small head hides a small neck.
    const enters = 1 - 0.3 * r / (L * long), opens = 0.2 * r / (L * long), grows = Math.max(0, Math.min(1.8 * rs, 0.5 * core * r - 0.65 * rs));
    stalks.push(parts.length);
    // Wider at the foot, where it flares into the crust; narrow below the head, and opening into it.
    const slim = (u: number) => rs * (1 + 0.9 * Math.exp(-u * 14)) * (1 - 0.35 * u), neck = (u: number) => slim(Math.min(1, u * long)) + grows * Math.exp(Math.min(0, u - enters) / opens);
    const tube = (points: Vector3[], radius: (u: number) => number, reach: number) =>
      tubePart({ role: 'stalk', points, rows: 52, sides: 16, k: s, radius, free: (u) => 0.08 + 0.92 * Math.min(1, u * reach) ** 0.9, balls: 64 });
    parts.push(tube(beyond ? [...pts, p.clone().addScaledVector(d, beyond)] : pts, neck, long));
    slender.push(tube(pts, slim, 1));
    heads.push({ at: p.clone(), dir: d.clone(), r, egg: unitAt(pk, 20 + s, 6) });
    maxY = Math.max(maxY, p.y + r * 1.6);
  }
  // Heads: a ball, or an egg drawn out along the stalk, sitting over the stalk's end.
  const headParts: number[] = [], sights: Vector3[] = [];
  for (const h of heads) {
    const lobes: Lobe[] = [{ c: h.at.clone().addScaledVector(h.dir, h.r * 0.7), r: h.r, pole: h.dir.clone() }];
    const side = V(-h.dir.y, h.dir.x, 0.001).normalize(), other = side.clone().cross(h.dir);
    if (fruit === 'berry') for (let k = 0; k < 7; k++) {
      const a = k * 2.4, up = 0.35 + 0.16 * k;
      lobes.push({ c: h.at.clone().addScaledVector(h.dir, h.r * up).addScaledVector(side, Math.cos(a) * h.r * 0.62).addScaledVector(other, Math.sin(a) * h.r * 0.62), r: h.r * 0.5, pole: h.dir.clone() });
    }
    if (fruit === 'club') for (let k = 1; k < 4; k++) lobes.push({ c: h.at.clone().addScaledVector(h.dir, h.r * (0.7 + 0.8 * k)), r: h.r * (0.86 - 0.13 * k), pole: h.dir.clone() });
    if (fruit === 'mitre') for (const e of [-1, 1]) lobes.push({ c: h.at.clone().addScaledVector(h.dir, h.r * 1.35).addScaledVector(side, e * h.r * 0.95), r: h.r * 0.46, pole: h.dir.clone() });
    if (fruit === 'disc') for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      lobes.push({ c: h.at.clone().addScaledVector(h.dir, h.r * 0.75).addScaledVector(side, Math.cos(a) * h.r * 1.25).addScaledVector(other, Math.sin(a) * h.r * 1.25), r: h.r * 0.36, pole: h.dir.clone() });
    }
    if (fruit === 'disc') lobes[0].r = h.r * 0.55;
    const egg = fruit === 'egg' && h.egg > 0.2;
    if (egg) lobes.push({ c: h.at.clone().addScaledVector(h.dir, h.r * (0.7 + 0.55 * h.egg)), r: h.r * 0.78, pole: h.dir.clone() });
    const centre = h.at.clone().addScaledVector(h.dir, h.r * (0.75 + 0.25 * (egg ? h.egg : 0) + (fruit === 'club' ? 1 : fruit === 'mitre' ? 0.15 : 0)));
    headParts.push(parts.length);
    if (h.r > 0.7 * Math.max(...heads.map((o) => o.r))) sights.push(centre);
    const head = lobesPart({ role: 'bulbs', centre, lobes, lumps: 0.05, lumpSeed: (pk + headParts.length * 97) & 1023, free: () => 1, rows: 32, sides: 48 });
    head.selfRoom = true;
    parts.push(head);
    slender.push(head);
  }
  const axis = { origin: V(0, maxY, 0), dir: V(0, -1, 0), length: maxY + 0.05 }, body = new Body(parts, axis), sown = new Body(slender, axis);

  const used: ElementKind[] = [];
  const bump = choose(['bead', 'knob', 'bead', 'drum', 'cup'], o.first, used);
  const finger = choose(['finger', 'knob', 'straw', 'finger', 'trumpet'], o.second, used);
  const node = choose(['bead', 'cup', 'drum', 'bead', 'straw'], o.third, used);
  const crust = choose(['bead', 'cup', 'knob', 'drum'], o.fourth, used);
  const sp = unitAt(pk, 30, 0) * 10;
  const zones: Zone[] = [
    // Heads: a dense crust of small bumps, the second colour in patches.
    { kind: bump, slot: 0, size: 0.45, spacing: 0.8, sweep: 0, tones: [0, 0, 1] },
    // Short fingers standing out of the crust, tipped in the accent.
    { kind: finger, slot: 2, size: 0.45, spacing: 1.5, sweep: 0, tones: [2] },
    // Stalks: a few beads or little cups, sparse.
    { kind: node, slot: 1, size: 0.4, spacing: 3.2, sweep: 0.2, lean: UP, leanBy: 0.4, tones: [0, 1] },
    // Foot: a crust of the same, with bare gel between.
    { kind: crust, slot: 1, size: 0.6, spacing: 1.2, sweep: 0, tones: [0, 1, 1] },
    { kind: null, slot: 0 },
    { kind: null, slot: 0, carpet: false },
  ];
  const isHead = new Set(headParts), isStalk = new Set(stalks);
  const zoneAt = (s: SurfaceSample, u: number, _a: number, out: number[]) => {
    out.fill(0);
    if (isHead.has(s.part)) {
      // Fingers stand in loose patches over the head, thicker towards its crown.
      const n = Math.sin(9.1 * s.px + sp) * Math.sin(8.3 * s.py - sp * 0.7) * Math.sin(7.7 * s.pz + 1.3);
      const f = smooth(0.05, 0.35, n + 0.25 * s.ny + quills);
      const on = cover >= 1 ? 1 : Math.max(f * 0.8, smooth(cover, cover - 0.3, 0.5 + 0.5 * Math.sin(5.7 * s.px - sp) * Math.sin(6.1 * s.pz + sp)));
      out[1] = f * on; out[0] = (1 - f) * on; out[5] = 1 - on;
      return;
    }
    if (isStalk.has(s.part)) {
      const on = smooth(0.08, 0.2, u) * (1 - smooth(0.85, 0.95, u));
      // Bare stalk is smooth gel: no carpet grains between the beads.
      out[2] = on * 0.35; out[5] = 1 - out[2];
      return;
    }
    if (s.ny < -0.2) { out[5] = 1; return; }
    const patch = smooth(-0.2, 0.3, Math.sin(5.3 * s.px + sp) * Math.sin(4.1 * s.pz - sp) + 0.2);
    out[3] = patch; out[4] = 1 - patch;
  };
  return { kind: 'sporangia', mode: 'rooted', body, sown, zones, zoneAt, rings: [], frills: [], budget: 1300 + 900 * o.density, room: true, family: 'sporangia', oddity: 'true', sights };
}

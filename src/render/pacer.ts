/**
 * Frame pacing. The frame rate is the constraint: when frames start missing their slot on
 * the display, the picture gets lighter (resolution first, then the quality tier), never
 * slower. It is driven by the share of missed slots, not by a time budget: a GPU with time
 * to spare slows its clock, and a budget with a margin would chase it down for nothing
 * (a lesson from the reference). Going back up is tried carefully, and each failed try
 * doubles the wait before the next.
 */
export type Tier = 'high' | 'medium' | 'low';
export const TIERS: Tier[] = ['low', 'medium', 'high'];

export interface PacerHost {
  /** Applies a resolution scale (0..1 of the base pixel ratio). */
  setScale(scale: number): void;
  setTier(tier: Tier): void;
}

export class Pacer {
  readonly state = { tier: 'high' as Tier, scale: 1, missRate: 0, fps: 60, frameMs: 16.7, refreshMs: 16.7 };
  /** A tier fixed by the link (`?tier=`) is never changed. */
  locked = false;
  private last = -1;
  private readonly gaps: number[] = [];
  private frames = 0;
  private misses = 0;
  private clean = 0;
  private retryAfter = 3;
  private tried = false;
  private graceUntil = 0;

  constructor(private readonly host: PacerHost, tier: Tier, private readonly floor = 0.6) {
    this.state.tier = tier;
  }

  /** A new creature: its first frames (uploads, shader warm-up) do not count. */
  grace(ms = 1200) {
    this.graceUntil = performance.now() + ms;
  }

  /** Call on every display refresh with its timestamp; returns the time step in seconds. */
  tick(now: number): number {
    const s = this.state;
    if (this.last < 0) { this.last = now; return 1 / 60; }
    const gap = now - this.last;
    this.last = now;
    this.gaps.push(gap);
    if (this.gaps.length > 120) this.gaps.shift();
    // The display's period: the shortest gaps that are not glitches.
    if (this.gaps.length >= 20 && this.frames % 30 === 0) {
      const sorted = [...this.gaps].sort((a, b) => a - b);
      s.refreshMs = Math.max(4, sorted[Math.floor(sorted.length * 0.1)]);
    }
    s.frameMs += (gap - s.frameMs) * 0.05;
    s.fps = 1000 / s.frameMs;
    // The slot we must hold: the display's own, but never asked to beat 60 per second.
    const slot = Math.max(s.refreshMs, 1000 / 60);
    if (gap > slot * 1.45 && performance.now() > this.graceUntil && gap < 500) this.misses++;
    this.frames++;
    if (this.frames >= 45) this.judge((this.frames * slot) / 1000);
    // Time from the display's timestamps: even, where callback times are not.
    return Math.min(gap / 1000, 0.05);
  }

  private judge(seconds: number) {
    const s = this.state;
    const rate = this.misses / this.frames;
    s.missRate = rate;
    this.frames = this.misses = 0;
    if (rate > 0.12) {
      if (this.tried) this.retryAfter = Math.min(90, this.retryAfter * 2);
      this.tried = false;
      this.clean = 0;
      this.lighter(rate > 0.5 ? 2 : 1);
      return;
    }
    this.tried = false;
    this.clean = rate === 0 ? this.clean + seconds : 0;
    if (this.clean >= this.retryAfter) {
      this.clean = 0;
      this.tried = this.heavier();
    }
  }

  private lighter(steps: number) {
    const s = this.state;
    for (let i = 0; i < steps; i++) {
      if (s.scale > this.floor + 1e-3) {
        s.scale = Math.max(this.floor, s.scale - 0.1);
        this.host.setScale(s.scale);
      } else if (!this.locked && s.tier !== 'low') {
        s.tier = TIERS[TIERS.indexOf(s.tier) - 1];
        this.host.setTier(s.tier);
        // The lighter tier buys back some sharpness.
        s.scale = Math.min(1, this.floor + 0.2);
        this.host.setScale(s.scale);
        this.grace(600);
      }
    }
  }

  private heavier(): boolean {
    const s = this.state;
    if (s.scale < 1 - 1e-3) {
      s.scale = Math.min(1, s.scale + 0.05);
      this.host.setScale(s.scale);
      return true;
    }
    return false;
  }
}

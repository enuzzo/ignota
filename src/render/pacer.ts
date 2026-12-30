/**
 * Judge delivered frames against a fixed 60 Hz budget. The interval between
 * callbacks includes the cost of drawing. A steady 33 ms stream on a busy
 * GPU is a reason to reduce work, not evidence of a 30 Hz display.
 */
export type Tier = 'high' | 'medium' | 'low';
export const TIERS: Tier[] = ['low', 'medium', 'high'];

export interface PacerHost {
  /** Applies a resolution scale (0..1 of the base pixel ratio). */
  setScale(scale: number): void;
  /** Applies the tier and the current scale in a single resize. */
  setTier(tier: Tier): void;
}

const SLOT = 1000 / 60;
const WINDOW = 400;
/** The least share of the pixels a tier goes down to before the next one takes over. */
export type Floors = Record<Tier, number>;
/** The share of the pixels it starts from, and how much more it tries at a time. */
export interface Pace { opening: number; climb: number }

export class Pacer {
  readonly state = { tier: 'high' as Tier, scale: 1, missRate: 0, fps: 60, frameMs: SLOT };
  /** A tier fixed by the link (`?tier=`) is never changed. */
  locked = false;
  private last = -1;
  private frames = 0;
  private elapsed = 0;
  private misses = 0;
  private late = 0;
  private uneven = 0;
  private strained = false;
  private clean = 0;
  private retryAfter = 3000;
  /** The next step up: half as long after one that did not hold. */
  private stride: number;
  private previous?: { tier: Tier; scale: number };
  private warmup = 0;

  /** What a frame may last: two slots of a screen that gives thirty and no more, as an iPhone saving its battery does. */
  private slot = SLOT;
  /** Windows in a row at the very bottom with every frame on the second slot. */
  private stuck = 0;

  constructor(private readonly host: PacerHost, private readonly ceiling: Tier, private readonly floors: Floors = { high: 0.6, medium: 0.6, low: 0.6 }, private readonly handheld = false, private readonly pace: Pace = { opening: 1, climb: 0.1 }) {
    this.state.tier = ceiling;
    this.state.scale = pace.opening;
    this.stride = pace.climb;
  }

  private resetWindow() {
    this.frames = this.elapsed = this.misses = this.late = this.uneven = 0;
  }

  /** Uploads, compilation and resuming a tab count neither as load nor as spare capacity. */
  grace(ms = 600) {
    this.resetWindow();
    this.clean = 0;
    this.previous = undefined;
    this.strained = false;
    this.retryAfter = 3000;
    this.stride = this.pace.climb;
    this.warmup = ms;
    this.last = -1;
  }

  tick(now: number): number {
    const gap = this.last < 0 ? SLOT : now - this.last;
    this.last = now;
    if (gap <= 0) return 0;
    if (gap >= 500) {
      this.grace(250);
      return 0.05;
    }
    const s = this.state;
    s.frameMs += (gap - s.frameMs) * 0.05;
    s.fps = 1000 / s.frameMs;
    if (this.warmup > 0) {
      this.warmup -= gap;
    } else {
      // Limit the influence of a single long task. Require repeated late
      // frames and slow throughput, even on displays faster than 60 Hz.
      this.elapsed += Math.min(gap, this.slot * 3);
      this.frames++;
      if (gap > this.slot * 1.45) this.misses++;
      if (gap > this.slot + 0.5) this.late++;
      if (Math.abs(gap - SLOT * 2) > 3) this.uneven++;
      if (this.elapsed >= WINDOW && this.frames >= 8) this.judge();
    }
    return Math.min(gap / 1000, 0.05);
  }

  private judge() {
    const mean = this.elapsed / this.frames, { slot } = this;
    this.state.missRate = this.misses / this.frames;
    if (this.capped(mean)) return;
    const slow = mean > slot + 0.4;
    const overloaded = slow && (this.late >= 2 || (this.strained && this.misses > 0));
    this.strained = slow && this.misses > 0;
    const clean = this.misses === 0 && mean < slot + 0.35;
    this.clean = clean ? this.clean + this.elapsed : 0;
    this.resetWindow();
    if (overloaded) {
      this.strained = false;
      if (this.previous) {
        // Undo only the most recent trial, including a tier change.
        const { tier, scale } = this.previous;
        this.previous = undefined;
        this.retryAfter = Math.min(90000, this.retryAfter * 2);
        this.stride = Math.max(0.1, this.stride / 2);
        this.apply(tier, scale);
      } else this.lighter(mean > slot * 1.35 ? 0.2 : 0.1);
      return;
    }
    if (this.clean >= 1500) this.previous = undefined;
    const { tier, scale } = this.state;
    // Only try a more expensive tier after a long run at full scale.
    if (scale < 1 && this.clean >= this.retryAfter) {
      this.previous = { tier, scale };
      this.apply(tier, Math.min(1, Math.round((scale + this.stride) * 100) / 100));
    } else if (!this.locked && scale === 1 && tier !== this.ceiling && this.clean >= this.retryAfter * 3) {
      this.previous = { tier, scale };
      this.apply(TIERS[TIERS.indexOf(tier) + 1], Math.max(this.floors[tier], 0.8 * this.pace.opening));
    }
  }

  /**
   * Handheld only. A phone that saves its battery shows thirty pictures a second, however little it is asked to draw. Taking pixels
   * away buys nothing there: when all has been taken and every frame still lands on the second slot, all is given back,
   * and from then on a frame may last two slots. The first frames that come faster end it.
   */
  private capped(mean: number): boolean {
    if (this.slot > SLOT) {
      if (mean > SLOT * 1.6) return false;
      this.slot = SLOT;
      this.resetWindow();
      return true;
    }
    const { tier, scale } = this.state;
    const bottom = scale <= this.floors[tier] + 1e-3 && (this.locked || tier === 'low');
    this.stuck = this.handheld && bottom && !this.uneven ? this.stuck + 1 : 0;
    if (this.stuck < 4) return false;
    this.stuck = 0;
    this.slot = SLOT * 2;
    this.previous = undefined;
    this.strained = false;
    this.resetWindow();
    this.apply(this.locked ? tier : this.ceiling, this.pace.opening);
    return true;
  }

  private lighter(step: number) {
    const s = this.state;
    const floor = this.floors[s.tier];
    if (s.scale > floor + 1e-3) {
      this.apply(s.tier, Math.max(floor, Math.round((s.scale - step) * 100) / 100));
    } else if (!this.locked && s.tier !== 'low') {
      // Keep the same scale. Increasing it at this point can cancel all
      // the savings of the cheaper lighting, shadows and geometry.
      this.apply(TIERS[TIERS.indexOf(s.tier) - 1], s.scale);
    }
  }

  private apply(tier: Tier, scale: number) {
    this.clean = 0;
    this.warmup = 150;
    const changed = this.state.tier !== tier;
    this.state.scale = scale;
    this.state.tier = tier;
    if (changed) this.host.setTier(tier);
    else this.host.setScale(scale);
  }
}

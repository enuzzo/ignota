// Fractional constriction under the key light. The passing shadow is an
// artistic stimulus, independent of camera magnification and lens aperture.
export class Pupil {
  value = .35;
  private startled = 0;

  touch() { this.startled = 1; }

  light(time: number, night: boolean, phase: number) {
    const wave = .5 + .34 * Math.sin(time * .69 + phase) + .16 * Math.sin(time * 1.27 + phase * 2);
    return (night ? .06 : .31) + wave * (night ? .66 : .65);
  }

  update(dt: number, light: number) {
    if (dt <= 0) return this.value;
    const target = light * (1 - .94 * this.startled);
    // The iris closes faster than it opens. Integrate in seconds so a
    // quality change cannot change the relaxation time.
    const tau = target > this.value ? .28 : 1.05;
    this.value += (target - this.value) * -Math.expm1(-dt / tau);
    this.startled *= Math.exp(-dt / .86);
    return this.value;
  }
}

// Startup milestones, not elapsed seconds or an estimate of bytes on the wire.
const stages = { modules: 8, renderer: 12, habitat: 22, bodies: 30, camera: 35 };

let told = 0;
/** Never goes back: a second round of shaders may find that there was more to do. */
const tell = (share: number) => document.getElementById('genesis')?.dispatchEvent(new CustomEvent('progress', { detail: (told = Math.max(told, share)) }));
export const built = (stage: keyof typeof stages) => tell(stages[stage]);
/** Shaders ready, out of those the first picture needs: most of a first visit is spent here. */
export const prepared = (share: number) => tell(stages.camera + (99 - stages.camera) * share);

/** Hands the loader the lines of what is coming (etch.ts). */
export const draw = (lines: ArrayBuffer) => document.getElementById('genesis')?.dispatchEvent(new CustomEvent('drawing', { detail: lines }));

/**
 * On a cold visit the first frames still compile pipelines and can freeze the GPU for a second,
 * which would swallow the handover. Wait for eight frames in a row on time, three seconds at most.
 */
export function reveal(then?: () => void) {
  const loader = document.getElementById('genesis');
  if (!loader) return then?.();
  const start = performance.now();
  let last = start, steady = 0;
  requestAnimationFrame(function settle(now) {
    steady = now - last < 40 ? steady + 1 : 0;
    last = now;
    if (steady < 8 && now - start < 3000) requestAnimationFrame(settle);
    else {
      loader.dispatchEvent(new Event('ready'));
      then?.();
    }
  });
}

/** The subject has moved on the screen, from and to in shares of it off the middle, and grown by `scale`: so does its drawing. */
export function follow(from: { x: number; y: number }, to: { x: number; y: number }, scale: number) {
  const canvas = document.querySelector<HTMLElement>('#genesis canvas');
  if (!canvas) return;
  const go = (a: number, b: number) => `${(100 * (b + 0.5 - (a + 0.5) * scale)).toFixed(3)}%`;
  canvas.style.transform = `translate(${go(from.x, to.x)}, ${go(from.y, to.y)}) scale(${scale.toFixed(4)})`;
}

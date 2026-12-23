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
export function reveal() {
  const loader = document.getElementById('genesis');
  if (!loader) return;
  const start = performance.now();
  let last = start, steady = 0;
  requestAnimationFrame(function settle(now) {
    steady = now - last < 40 ? steady + 1 : 0;
    last = now;
    if (steady < 8 && now - start < 3000) requestAnimationFrame(settle);
    else loader.dispatchEvent(new Event('ready'));
  });
}

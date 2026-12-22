// Startup milestones, not elapsed seconds or an estimate of bytes on the wire.
const stages = { modules: 24, renderer: 42, habitat: 62, bodies: 78, camera: 90 };

export function built(stage: keyof typeof stages) {
  document.getElementById('genesis')?.dispatchEvent(new CustomEvent('progress', { detail: stages[stage] }));
}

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

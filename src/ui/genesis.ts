// Startup milestones, not elapsed seconds or an estimate of bytes on the wire.
const stages = { modules: 24, renderer: 42, habitat: 62, bodies: 78, camera: 90 };

export function built(stage: keyof typeof stages) {
  document.getElementById('genesis')?.dispatchEvent(new CustomEvent('progress', { detail: stages[stage] }));
}

export function reveal() {
  document.getElementById('genesis')?.dispatchEvent(new Event('ready'));
}

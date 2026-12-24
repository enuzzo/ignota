/**
 * The letters of the interface (Anybody, asked for in index.html), or a moment and a half of patience. A sheet that
 * opens waits for them; whatever measures words measures again when they come.
 */
let letters: Promise<unknown> | undefined;
export const voice = () => (letters ??= Promise.race([
  document.fonts.ready.then(() => document.fonts.load('850 44px Anybody')),
  new Promise((done) => setTimeout(done, 1500)),
]).catch(() => {}));

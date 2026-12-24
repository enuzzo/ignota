/** The language of the pages: the browser's own, until the visitor picks one. */
const KEY = 'ignota-tongue';
const kept = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const italian = (kept() ?? navigator.language).startsWith('it');
export const tr = (en: string, it: string) => (italian ? it : en);
export function speak(tongue: 'it' | 'en') {
  try { localStorage.setItem(KEY, tongue); } catch { /* Private windows forget, and say so by themselves. */ }
  location.reload();
}

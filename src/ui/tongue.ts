/** The language of the pages: the browser's own, until the visitor picks one. */
const KEY = 'ignota-tongue';
const kept = () => {
  // The address says it when a private window cannot remember it. Tools read these words too, without a page.
  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang');
  try { return asked ?? localStorage.getItem(KEY); } catch { return asked; }
};
export const italian = (kept() ?? navigator.language).startsWith('it');
if (typeof document !== 'undefined') document.documentElement.lang = italian ? 'it' : 'en';
export const tr = (en: string, it: string) => (italian ? it : en);
export function speak(tongue: 'it' | 'en') {
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  try { localStorage.setItem(KEY, tongue); } catch { url.searchParams.set('lang', tongue); }
  if (url.href === location.href) location.reload();
  else location.replace(url.href);
}

/** The language of the pages: English for the world, Italian for whoever asks for it. */
const KEY = 'ignota-tongue';
const kept = () => {
  // The address says it when a private window cannot remember it. Tools read these words too, without a page.
  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang');
  try { return asked ?? localStorage.getItem(KEY); } catch { return asked; }
};
export const italian = kept() === 'it';
if (typeof document !== 'undefined') document.documentElement.lang = italian ? 'it' : 'en';
export const tr = (en: string, it: string) => (italian ? it : en);
const BACK = 'ignota.back';
/** `back` is the sheet that was open, which opens again in the other language. */
export function speak(tongue: 'it' | 'en', back = '') {
  try { sessionStorage.setItem(BACK, back); } catch { /* The page comes back without its sheet. */ }
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  try { localStorage.setItem(KEY, tongue); } catch { url.searchParams.set('lang', tongue); }
  if (url.href === location.href) location.reload();
  else location.replace(url.href);
}
/** The sheet that was open when the language changed, once. */
export function sheetBefore() {
  try {
    const back = sessionStorage.getItem(BACK) ?? '';
    sessionStorage.removeItem(BACK);
    return back;
  } catch { return ''; }
}

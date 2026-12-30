import { canFill, fill } from './travel';
import { tr } from './worlds';

/** A tank is wide. On a phone held upright an invitation to turn it, once for each visit until it has been turned. */
export function turn() {
  const upright = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 699px)');
  const KEY = 'ignota.turned', asked = new URLSearchParams(location.search).has('turn');
  const known = () => {
    try { return navigator.webdriver || self !== top || !!(localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY)); } catch { return false; }
  };
  if (!upright.matches || (known() && !asked)) return;
  const b = document.createElement('button');
  b.id = 'turn';
  b.className = 'chrome';
  b.innerHTML = `<svg aria-hidden="true" viewBox="0 0 32 32"><g><rect x="10" y="4" width="12" height="24" rx="3"/><path d="M14.5 24.5h3"/></g></svg><span>${tr('Turn your phone', 'Gira il telefono')}</span>`;
  const leave = () => {
    b.classList.add('gone');
    setTimeout(() => b.remove(), 500);
    window.removeEventListener('pointerdown', leave, true);
    upright.removeEventListener('change', turned);
  };
  const turned = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* As above. */ }
    leave();
  };
  b.onclick = () => {
    // Where the browser can do it (Android) the page turns by itself, full screen.
    const lock = (screen.orientation as { lock?: (to: string) => Promise<void> } | undefined)?.lock;
    if (lock && canFill()) void fill(true).then(() => lock.call(screen.orientation, 'landscape')).catch(() => {});
  };
  (function arrive() {
    if (!upright.matches) return;
    if (document.getElementById('genesis') || document.querySelector('dialog[open], .welcoming')) return void setTimeout(arrive, 400);
    // The loader has said it already, when it was there long enough (index.html).
    if (known() && !asked) return;
    document.body.append(b);
    try { sessionStorage.setItem(KEY, '1'); } catch { /* As above. */ }
    window.addEventListener('pointerdown', leave, true);
    upright.addEventListener('change', turned);
    setTimeout(leave, 9000);
  })();
}

const key = 'ignota.drawer', closed = 'folded';
/** A phone on its side has no height to spare: there the drawer waits closed, and what is done there is not remembered. */
const low = matchMedia('(max-height: 560px)');
let raised = false;

/** The sheet moves: until it stands still, the picture takes the room as it is left (src/main.ts). */
let end = 0, following = false;
export function slide() {
  document.body.classList.add('sliding');
  end = performance.now() + 420;
  if (following) return;
  following = true;
  requestAnimationFrame(function follow() {
    window.dispatchEvent(new Event('room'));
    following = performance.now() < end;
    if (following) requestAnimationFrame(follow);
    else document.body.classList.remove('sliding');
  });
}

/** Whether the drawer is open. Who closes it finds it closed on the next screen too. */
export const drawer = {
  get shut() { return document.body.classList.contains(closed); },
  /** As the visitor left it. */
  recall() {
    const settle = () => {
      let left: string | null = null;
      try { left = localStorage.getItem(key); } catch { /* Private browsing. */ }
      document.body.classList.toggle(closed, low.matches ? !raised : left === 'shut');
    };
    settle();
    low.addEventListener('change', () => {
      raised = false;
      settle();
      window.dispatchEvent(new Event('drawer'));
      window.dispatchEvent(new Event('room'));
    });
  },
  open(on: boolean) {
    if (on !== this.shut) return;
    document.body.classList.toggle(closed, !on);
    if (low.matches) raised = on;
    else try { localStorage.setItem(key, on ? 'open' : 'shut'); } catch { /* Private browsing. */ }
    window.dispatchEvent(new Event('drawer'));
    slide();
  },
};

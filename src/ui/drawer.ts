const key = 'ignota.drawer', closed = 'folded';

/** Whether the drawer of photographs is open. Who closes it finds it closed on the next screen too. */
export const drawer = {
  get shut() { return document.body.classList.contains(closed); },
  /** As the visitor left it. */
  recall() {
    let left: string | null = null;
    try { left = localStorage.getItem(key); } catch { /* Private browsing. */ }
    document.body.classList.toggle(closed, left === 'shut');
  },
  open(on: boolean) {
    if (on !== this.shut) return;
    document.body.classList.add('sliding');
    document.body.classList.toggle(closed, !on);
    try { localStorage.setItem(key, on ? 'open' : 'shut'); } catch { /* Private browsing. */ }
    window.dispatchEvent(new Event('drawer'));
    // The picture takes the room as the drawer leaves it (src/main.ts).
    const end = performance.now() + 420;
    const follow = () => {
      window.dispatchEvent(new Event('room'));
      if (performance.now() < end) requestAnimationFrame(follow);
      else document.body.classList.remove('sliding');
    };
    requestAnimationFrame(follow);
  },
};

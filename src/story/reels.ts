import { still } from './flat';
import { words } from './words';

/** Seven digits on seven wheels: turned by hand, by the arrows, by typing, and by chance. */
export function reels(root: HTMLElement, start: number, settled: (n: number, from: DOMRect) => void, sideways: (dx: number, dy: number) => void) {
  const COUNT = 7, digitsOf = (n: number) => [...String(n).padStart(COUNT, '0')].map(Number);
  root.innerHTML = digitsOf(start).map((_d, i) => `<div class="digit" role="spinbutton" tabindex="0" aria-valuemin="0" aria-valuemax="9" aria-label="${words.digit(i + 1)}">
    <button class="arrow up" tabindex="-1" aria-label="${words.next}"><svg viewBox="0 0 44 30"><path d="M22 0 44 30H0z"/></svg></button><div class="reel" aria-hidden="true"><i></i><i></i></div>
    <button class="arrow down" tabindex="-1" aria-label="${words.last}"><svg viewBox="0 0 44 30"><path d="M22 30 0 0h44z"/></svg></button></div>`).join('');
  // Each wheel stands at `at` and is drawn to `to`: whole turns are kept, so that 9 goes on to 0.
  const wheels = [...root.querySelectorAll<HTMLElement>('.digit')].map((el, i) => {
    const [a, b] = el.querySelectorAll<HTMLElement>('i');
    return { el, a, b, at: digitsOf(start)[i], to: digitsOf(start)[i], v: 0, held: false, spin: 0 };
  });
  type Wheel = (typeof wheels)[number];
  const face = (v: number) => ((Math.round(v) % 10) + 10) % 10;
  let value = start, running = false, last = 0, timer = 0, touched = wheels[COUNT - 1];

  function draw(w: Wheel) {
    const below = Math.floor(w.at), part = w.at - below;
    w.a.textContent = String(face(below)); w.b.textContent = String(face(below + 1));
    w.a.style.transform = `translateY(${-part * 100}%)`; w.b.style.transform = `translateY(${(1 - part) * 100}%)`;
  }
  function loop(t: number) {
    const dt = Math.min(0.04, (t - last) / 1000);
    last = t;
    let moving = false;
    for (const w of wheels) {
      if (w.held) { draw(w); moving = true; continue; }
      if (w.spin) { w.at += w.spin * dt; draw(w); moving = true; continue; }
      const pull = (w.to - w.at) * 190 - w.v * 21;
      w.v += pull * dt; w.at += w.v * dt;
      if (Math.abs(w.to - w.at) < 0.002 && Math.abs(w.v) < 0.02) { w.at = w.to; w.v = 0; } else moving = true;
      draw(w);
    }
    if (moving) requestAnimationFrame(loop); else running = false;
  }
  const run = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } };
  /** The number is told once the hand has stopped for a moment. */
  function tell(w: Wheel, wait = 150) {
    touched = w;
    w.el.setAttribute('aria-valuenow', String(face(w.to)));
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      const n = Number(wheels.map((q) => face(q.to)).join(''));
      if (n === value || wheels.some((q) => q.held)) return;
      value = n;
      settled(n, touched.el.getBoundingClientRect());
    }, wait);
  }
  function turn(w: Wheel, by: number) { w.to = Math.round(w.to) + by; if (still) w.at = w.to; run(); tell(w); }

  wheels.forEach((w, i) => {
    draw(w);
    w.el.setAttribute('aria-valuenow', String(face(w.to)));
    w.el.querySelector<HTMLElement>('.up')!.onclick = () => turn(w, 1);
    w.el.querySelector<HTMLElement>('.down')!.onclick = () => turn(w, -1);
    w.el.onkeydown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (step) turn(w, step);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') wheels[i + (e.key === 'ArrowRight' ? 1 : -1)]?.el.focus();
      else if (/^\d$/.test(e.key)) {
        const by = (Number(e.key) - face(w.to) + 10) % 10;
        w.to = Math.round(w.to) + (by > 5 ? by - 10 : by); if (still) w.at = w.to; run(); tell(w, 500);
        wheels[i + 1]?.el.focus();
      } else return;
      e.preventDefault();
    };
    // With a mouse, up and down turns the wheel, and sideways turns the animal in front of it. A finger that goes up or down
    // scrolls the page, here as everywhere; a tap turns the digit one up.
    let from = 0, x = 0, y = 0, x0 = 0, y0 = 0, way = '';
    w.el.addEventListener('pointerdown', (e) => { if (e.button || (e.target as Element).closest('.arrow')) return; w.el.setPointerCapture(e.pointerId); from = w.at; x0 = x = e.clientX; y0 = y = e.clientY; way = ''; });
    w.el.addEventListener('pointermove', (e) => {
      if (!w.el.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - x, dy = e.clientY - y;
      if (!way && Math.hypot(e.clientX - x0, e.clientY - y0) > 7) { way = Math.abs(e.clientX - x0) > Math.abs(e.clientY - y0) ? 'side' : 'turn'; if (way === 'turn' && e.pointerType === 'mouse') { w.held = true; w.spin = 0; run(); } }
      if (way === 'side') sideways(dx, dy);
      if (w.held) { w.at = from + (y0 - e.clientY) / (w.el.offsetHeight * 0.62); w.v = 0; w.to = Math.round(w.at); }
      x = e.clientX; y = e.clientY;
    });
    const up = () => { if (w.held) { w.held = false; run(); tell(w, 60); } };
    w.el.addEventListener('pointerup', (e) => { if (!way && w.el.hasPointerCapture(e.pointerId)) turn(w, 1); up(); });
    w.el.addEventListener('pointercancel', up);
  });

  return {
    get value() { return value; },
    /** Another number, without telling. */
    show(n: number) {
      value = n;
      digitsOf(n).forEach((d, i) => { const w = wheels[i], by = (d - face(w.to) + 10) % 10; w.to = Math.round(w.to) + (by > 5 ? by - 10 : by); if (still) w.at = w.to; w.el.setAttribute('aria-valuenow', String(d)); });
      run();
    },
    /** They run while the first animal is on its way, and stop one after the other on its number. */
    spin() { if (still) return; wheels.forEach((w, i) => { w.spin = 9 + i * 1.7; }); run(); },
    land(n: number) {
      value = n;
      digitsOf(n).forEach((d, i) => window.setTimeout(() => {
        const w = wheels[i], fast = w.spin;
        w.spin = 0; w.v = fast * 0.6;
        const ahead = Math.ceil(w.at) + 1; w.to = ahead + ((d - face(ahead) + 10) % 10); if (w.to - w.at > 6) w.at = w.to - 6;
        if (still) w.at = w.to;
        w.el.setAttribute('aria-valuenow', String(d));
        run();
      }, still ? 0 : i * 70));
    },
  };
}

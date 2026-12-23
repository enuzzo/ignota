/** Draws what src/ui/etch.ts packed on a canvas of the interface. The loader has its own copy, in index.html. */
interface Line { width: number; alpha: number; away: number; from: number; p: Float32Array }
interface Drawing { w: number; h: number; lines: Line[] }

const drawings = new Map<string, Promise<Drawing>>();
/** The drawing at `url`, fetched once. */
export function linesOf(url: string) {
  let one = drawings.get(url);
  if (!one) {
    one = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(url)))).then(unpack);
    // A lost connection is not for ever.
    one.catch(() => drawings.delete(url));
    drawings.set(url, one);
  }
  return one;
}

function unpack(buffer: ArrayBuffer): Drawing {
  const d = new DataView(buffer), lines: Line[] = [];
  let total = 0;
  for (let at = 6; at < d.byteLength; ) {
    const n = d.getInt16(at, true), p = new Float32Array(2 * n + 2);
    let x = d.getInt16(at + 2, true), y = d.getInt16(at + 4, true);
    const line = { width: d.getUint8(at + 6) / 40, alpha: d.getUint8(at + 7) / 255, away: d.getUint8(at + 8) / 255, from: total, p };
    at += 10;
    for (let i = 0; ; i += 2) {
      p[i] = x / 16; p[i + 1] = y / 16;
      if (i === 2 * n) break;
      x += d.getInt8(at++); y += d.getInt8(at++);
    }
    // A long line takes longer, but not in proportion.
    total += Math.sqrt(n + 1);
    lines.push(line);
  }
  for (const l of lines) l.from *= 0.7 / total;
  return { w: d.getInt16(0, true), h: d.getInt16(2, true), lines };
}

/** Pale in front, deep blue behind. */
const ink = (away: number) => `hsl(${186 + away * 28} ${24 + away * 46}% ${90 - away * 34}%)`;

const latest = new WeakMap<HTMLCanvasElement, number>();
/** Covers the canvas with the drawing, line after line, in `ms`. Another call on the same canvas takes its place. */
export function sketch(canvas: HTMLCanvasElement, { w, h, lines }: Drawing, ms: number) {
  const turn = (latest.get(canvas) ?? 0) + 1;
  latest.set(canvas, turn);
  const ratio = Math.min(2, devicePixelRatio), W = Math.round(canvas.clientWidth * ratio), H = Math.round(canvas.clientHeight * ratio);
  if (!W || !H) return;
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!, s = Math.max(W / w, H / h), left = (W - w * s) / 2, top = (H - h * s) / 2;
  c.lineCap = c.lineJoin = 'round';
  const done = new Uint16Array(lines.length);
  let start = 0;
  const step = (now: number) => {
    if (latest.get(canvas) !== turn || !canvas.isConnected) return;
    start ||= now;
    const t = ms ? (now - start) / ms : 1;
    // Only what is new is painted.
    lines.forEach(({ p, width, alpha, away, from }, k) => {
      const n = p.length / 2 - 1, at = done[k], to = Math.min(n, Math.ceil(((t - from) / 0.3) * n));
      if (to <= at) return;
      c.strokeStyle = ink(away);
      c.globalAlpha = alpha * (1 - away * 0.35);
      c.lineWidth = Math.max(0.7, width * s * 1.25);
      c.beginPath();
      c.moveTo(left + p[2 * at] * s, top + p[2 * at + 1] * s);
      for (let i = at + 1; i <= to; i++) c.lineTo(left + p[2 * i] * s, top + p[2 * i + 1] * s);
      c.stroke();
      done[k] = to;
    });
    if (t < 1) requestAnimationFrame(step);
  };
  step(performance.now());
}

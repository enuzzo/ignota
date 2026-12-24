/**
 * The room the controls leave free. The finder draws over the picture, so a subject framed on the
 * whole window ends up behind it: the camera asks here how large the subject may be, and where it
 * stands. The controls are measured where the page put them, so no layout is written down twice.
 */
interface Box { left: number; top: number; right: number; bottom: number }

const FURNITURE = '#tag, #new, #from, .door, #corner .round, #strip, .version';
/** A new list at every measure: who caches a place compares it. */
export const room = {
  boxes: [] as Box[],
  /** The hole of the welcome, while it is open: nothing else shows, and the subject is framed for it. */
  hole: undefined as { x: number; y: number; r: number } | undefined,
};

/** Reads the controls again: a new name, a new window, a font that arrived. Never in the frame loop. */
export function measureRoom() {
  room.boxes = [...document.querySelectorAll(FURNITURE)].map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
  // The sheet with a window in it: the picture begins under the doors.
  if (document.documentElement.dataset.look === 'b') room.boxes.push(new DOMRect(0, 0, innerWidth, document.querySelector('#corner')!.getBoundingClientRect().height));
}

/**
 * Where a subject `width` by `height` (world units) stands, and at how many pixels per unit, at most
 * `most`. Of all the empty rectangles, the one that shows it largest; between equals, the one that
 * keeps it nearest the middle of the window. `low` is how far down it may slide without leaving that rectangle.
 */
export function placeInRoom(width: number, height: number, most: number, gap: number) {
  if (room.hole) {
    const { x, y, r } = room.hole, scale = Math.min(most, 1.9 * r / Math.hypot(width, height));
    return { x, y, low: y, scale };
  }
  const W = innerWidth, H = innerHeight, edge = Math.min(20, W * .03);
  const lefts = [edge], tops = [edge], rights = [W - edge], bottoms = [H - edge];
  for (const f of room.boxes) {
    lefts.push(f.right + gap); tops.push(f.bottom + gap);
    rights.push(f.left - gap); bottoms.push(f.top - gap);
  }
  const between = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
  let best = { x: W / 2, y: H / 2, low: H / 2, scale: Math.min(most, W / width, H / height) }, score = 0;
  for (const left of lefts) for (const right of rights) {
    if (right <= left) continue;
    for (const top of tops) for (const bottom of bottoms) {
      const scale = Math.min(most, (right - left) / width, (bottom - top) / height);
      if (scale <= score) continue;
      const x = between(W / 2, left + scale * width / 2, right - scale * width / 2);
      const y = between(H / 2, top + scale * height / 2, bottom - scale * height / 2);
      const s = scale * (1 - Math.hypot(x - W / 2, y - H / 2) / Math.min(W, H));
      if (s <= score) continue;
      if (room.boxes.some(f => f.left < right && f.right > left && f.top < bottom && f.bottom > top)) continue;
      best = { x, y, low: bottom - scale * height / 2, scale };
      score = s;
    }
  }
  return best;
}

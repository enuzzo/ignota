/**
 * The room the controls leave free. The finder draws over the picture, so a subject framed on the
 * whole window ends up behind it: the camera asks here how large the subject may be, and where it
 * stands. The controls are measured where the page put them, so no layout is written down twice.
 */
interface Box { left: number; top: number; right: number; bottom: number }

const FURNITURE = '#label, #tank-name, #acts, #from, #strip, .version';
/** A new list at every measure: who caches a place compares it. */
export const room = {
  boxes: [] as Box[],
  /** The hole of the welcome, while it is open: nothing else shows, and the subject is framed for it. */
  hole: undefined as { x: number; y: number; r: number } | undefined,
  /** The middle of the window in the sheet: a subject with room to spare stands there. */
  middle: { x: innerWidth / 2, y: innerHeight / 2 },
};

/** Reads the controls again: a new name, a new window, a font that arrived. Never in the frame loop. */
export function measureRoom() {
  room.boxes = [...document.querySelectorAll(FURNITURE)].map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1);
  // The picture is seen through the window of the sheet: it begins under the doors, and ends where the name does.
  const doors = document.querySelector('#doors')?.getBoundingClientRect();
  const name = document.querySelector('#label, #tank-name')?.getBoundingClientRect();
  // A name as wide as the window is no tab in it: the window ends above.
  const foot = document.querySelector('#label.wide') ? name?.top : name?.bottom;
  room.middle = { x: innerWidth / 2, y: ((doors?.bottom ?? 0) + (foot || innerHeight)) / 2 };
  if (doors) room.boxes.push(new DOMRect(0, 0, innerWidth, doors.bottom), new DOMRect(0, 0, doors.left, innerHeight), new DOMRect(innerWidth - doors.left, 0, doors.left, innerHeight));
}

/**
 * Where a subject `width` by `height` (world units) stands, and at how many pixels per unit, at most
 * `most`. Of all the empty rectangles, the one that shows it largest; between equals, the one that
 * keeps it nearest the middle of the picture. `low` is how far down it may slide without leaving that rectangle.
 */
export function placeInRoom(width: number, height: number, most: number, gap: number) {
  if (room.hole) {
    const { x, y, r } = room.hole, scale = Math.min(most, 1.9 * r / Math.hypot(width, height));
    return { x, y, low: y, scale };
  }
  const W = innerWidth, H = innerHeight, edge = 0, { x: cx, y: cy } = room.middle;
  const lefts = [edge], tops = [edge], rights = [W - edge], bottoms = [H - edge];
  for (const f of room.boxes) {
    lefts.push(f.right + gap); tops.push(f.bottom + gap);
    rights.push(f.left - gap); bottoms.push(f.top - gap);
  }
  const between = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
  let best = { x: cx, y: cy, low: cy, scale: Math.min(most, W / width, H / height) }, score = 0;
  for (const left of lefts) for (const right of rights) {
    if (right <= left) continue;
    for (const top of tops) for (const bottom of bottoms) {
      const scale = Math.min(most, (right - left) / width, (bottom - top) / height);
      if (scale <= score) continue;
      const x = between(cx, left + scale * width / 2, right - scale * width / 2);
      const y = between(cy, top + scale * height / 2, bottom - scale * height / 2);
      const s = scale * (1 - Math.hypot(x - cx, y - cy) / Math.min(W, H));
      if (s <= score) continue;
      if (room.boxes.some(f => f.left < right && f.right > left && f.top < bottom && f.bottom > top)) continue;
      best = { x, y, low: bottom - scale * height / 2, scale };
      score = s;
    }
  }
  return best;
}

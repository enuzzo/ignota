import { habitatWord, lensLine, plateNumber, type Specimen } from './ui';

/**
 * A still, saved as a printed plate: the picture mounted on paper, with the plate number,
 * the name in italics and the shooting data, the way a naturalist's atlas would print it.
 */
const PAPER = '#ebe5d6', INK = '#1d1b17', SOFT = 'rgba(29, 27, 23, 0.55)';

export async function composePlate(picture: CanvasImageSource & { width: number; height: number }, s: Specimen): Promise<Blob | null> {
  const instrument = s.habitat === 'micro' ? document.getElementById('lensline')!.textContent : lensLine();
  const w = picture.width, h = picture.height;
  const unit = Math.max(w, h) / 1000;
  const narrow = w < h * 0.75;
  // Capture the calibration before awaiting fonts. The user may already be
  // looking at a different seed when the plate is ready.
  const bar = document.getElementById('scale')!;
  // Its length as written, not as laid out: the panel it lives in may be closed.
  const span = parseFloat(bar.style.width) * w / innerWidth;
  const scale = bar.textContent ?? '';
  const side = Math.round(34 * unit), top = Math.round(70 * unit), foot = Math.round(150 * unit);
  const canvas = document.createElement('canvas');
  canvas.width = w + side * 2;
  canvas.height = h + top + foot;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const mono = (px: number) => `${Math.round(px * unit)}px "Space Mono", ui-monospace, monospace`;
  const italic = (px: number) => `italic ${Math.round(px * unit)}px "Newsreader", Georgia, serif`;
  await Promise.all([document.fonts.load(mono(11)), document.fonts.load(italic(40))]).catch(() => undefined);

  g.fillStyle = PAPER;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(picture, side, top, w, h);
  g.strokeStyle = 'rgba(29, 27, 23, 0.5)';
  g.lineWidth = Math.max(1, unit);
  g.strokeRect(side + 0.5, top + 0.5, w - 1, h - 1);

  const spaced = (text: string, x: number, y: number, align: 'left' | 'center' | 'right', spacing: number) => {
    const letters = [...text];
    const width = letters.reduce((sum, c) => sum + g.measureText(c).width, 0) + spacing * (letters.length - 1);
    let at = align === 'left' ? x : align === 'center' ? x - width / 2 : x - width;
    g.textAlign = 'left';
    for (const c of letters) { g.fillText(c, at, y); at += g.measureText(c).width + spacing; }
  };
  const number = plateNumber(s.seeds);
  const headY = top * 0.58;
  g.font = mono(11);
  g.fillStyle = SOFT;
  spaced(`TAB. ${s.seeds.join(' × ')}`, side, headY, 'left', 1.8 * unit);
  spaced(`N° ${number}`, canvas.width - side, headY, 'right', 1.8 * unit);
  g.fillStyle = INK;
  if (!narrow || s.seeds.length === 1) spaced('VITA IGNOTA', canvas.width / 2, headY, 'center', 4.4 * unit);

  g.font = italic(17);
  g.fillStyle = 'rgba(243, 239, 228, 0.92)';
  if (s.habitat === 'micro') {
    g.font = mono(13);
    g.fillText(scale, side + 18 * unit, top + h - 27 * unit);
    g.fillRect(side + 18 * unit, top + h - 19 * unit, span, 3 * unit);
  } else {
    g.fillText('Fig. 1', side + 18 * unit, top + h - 16 * unit);
  }

  g.fillStyle = INK;
  g.font = italic(40);
  g.fillText(s.name, side, top + h + 62 * unit, w);
  g.font = mono(11);
  g.fillStyle = SOFT;
  const kind = s.seeds.length === 1 ? `sp. ${s.seeds[0]}` : `hybr. ${s.seeds[0]} × ${s.seeds[1]}`;
  const identity = `${kind} · hab. ${habitatWord(s.habitat)}`;
  if (narrow) {
    spaced(identity, side, top + h + 96 * unit, 'left', 0.6 * unit);
    spaced(instrument, side, top + h + 119 * unit, 'left', 0.6 * unit);
  } else {
    spaced(`${identity} · ${instrument}`, side, top + h + 98 * unit, 'left', 1.1 * unit);
  }

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
}

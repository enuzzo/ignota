// Saved on the home screen of an iPhone, the page has a moment before it exists in which the system shows a picture of
// its own: white, unless the page gave one for the exact size of the screen. It is drawn here, the letter of the mark
// alone on its blue, as the splash in index.html begins.

export function launchPicture() {
  const nav = navigator as Navigator & { standalone?: boolean };
  // Only Safari on iPhone and iPad has the word at all.
  if (nav.standalone !== false || document.querySelector('[rel=apple-touch-startup-image]')) return;
  const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height), dense = devicePixelRatio;
  for (const [held, w, h] of [['portrait', short, long], ['landscape', long, short]] as const) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { alpha: false });
    if (!c) return;
    canvas.width = w * dense;
    canvas.height = h * dense;
    const u = short * dense * 0.45 / 100;
    c.fillStyle = '#103c69';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#ff8c69';
    c.fillRect(canvas.width / 2 - 10.5 * u, canvas.height / 2 - 36 * u, 21 * u, 72 * u);
    const link = document.createElement('link');
    link.rel = 'apple-touch-startup-image';
    link.media = `(device-width: ${short}px) and (device-height: ${long}px) and (-webkit-device-pixel-ratio: ${dense}) and (orientation: ${held})`;
    link.href = canvas.toDataURL('image/png');
    document.head.append(link);
  }
}

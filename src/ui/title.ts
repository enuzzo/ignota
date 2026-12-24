/**
 * The name stands on one line, on a tab of the sheet. A long one takes smaller letters, up to the big buttons or to the edge
 * of a phone. Where little of the window would be left beside the tab, the tab takes the whole line: no slivers of picture.
 */
function fit(box: HTMLElement, words: HTMLElement, acts: HTMLElement) {
  words.style.fontSize = '';
  box.classList.remove('wide');
  const { left, right } = box.getBoundingClientRect(), other = acts.getBoundingClientRect();
  // On a phone held upright the buttons have a line of their own.
  const beside = other.left > left + 1, end = beside ? other.left : innerWidth - left;
  const long = words.offsetWidth, over = right - end;
  if (over > 0 && long) words.style.fontSize = `${parseFloat(getComputedStyle(words).fontSize) * Math.max(0.5, (long - over) / long)}px`;
  box.classList.toggle('wide', end - box.getBoundingClientRect().right < (beside ? 120 : 48));
}

/** Measures again whenever the name, the letters or the buttons beside it change. */
export function title(box: HTMLElement, words: HTMLElement, acts: HTMLElement) {
  let last = '';
  const look = () => {
    // Its own change of size is no news.
    const now = [words.textContent, words.offsetWidth, acts.offsetLeft, acts.offsetWidth, innerWidth, innerHeight].join();
    if (now === last) return;
    fit(box, words, acts);
    last = [words.textContent, words.offsetWidth, acts.offsetLeft, acts.offsetWidth, innerWidth, innerHeight].join();
    window.dispatchEvent(new Event('room'));
  };
  // In the next frame: what it changes is what it watches.
  const watch = new ResizeObserver(() => requestAnimationFrame(look));
  for (const e of [words, acts, document.documentElement]) watch.observe(e);
  look();
  return look;
}

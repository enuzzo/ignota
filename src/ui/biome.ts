import { BIOMES, type Biome } from '../genome/genome';

const words = { aquatic: 'aquatica', terrestrial: 'terrestris', micro: 'microscopica', both: 'utraque', all: 'omnis' };
const key = 'ignota.biome';
const valid = (value: string | null): value is Biome => BIOMES.some(b => b === value);

export function initBiome(onSwitch: (next: Biome) => void) {
  const url = new URL(location.href);
  let saved: string | null = null;
  try { saved = localStorage.getItem(key); } catch { /* Private browsing. */ }
  const linked = url.searchParams.get('biome');
  let current: Biome = valid(linked) ? linked : valid(saved) ? saved : 'both';
  const field = document.createElement('label');
  field.id = 'biome';
  field.className = 'chrome';
  field.classList.toggle('tag', url.searchParams.get('finder') === 'tag');
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Change habitat');
  for (const b of BIOMES) select.add(new Option(words[b], b));
  select.value = current;
  field.append('sp. nov.', select);
  document.getElementById('new')!.before(field);
  function reflect() {
    const next = new URL(location.href);
    next.searchParams.set('biome', current);
    history.replaceState(history.state, '', next);
  }
  const sheet = document.querySelector<HTMLSelectElement>('#habitat')!;
  for (const b of BIOMES) sheet.add(new Option(words[b], b));
  sheet.onchange = () => {
    select.value = sheet.value;
    select.dispatchEvent(new Event('change'));
  };
  select.onchange = () => {
    if (!valid(select.value)) return;
    current = select.value;
    try { localStorage.setItem(key, current); } catch { /* The URL still works. */ }
    reflect();
    onSwitch(current);
  };
  reflect();
  return () => current;
}

// The styles every door stands on. Behind one door they would be missing from the other two.
import './ui/ui.css';
import './ui/doors.css';
import { built } from './ui/genesis';

/** One page, three doors. Each loads its own world only; index.html already asks for the right files (vite.config.ts). */
function begin() {
  built('modules');
  const query = new URLSearchParams(location.search);
  if (!query.has('aquarium')) return import('./main').then((m) => m.start());
  if (query.has('gallery') || query.has('atlas') || query.has('screens')) return import('./aquarium/atlas').then((m) => m.openIndex());
  return import('./aquarium/tank').then((m) => m.aquarium());
}

begin().catch((error) => {
  window.dispatchEvent(new ErrorEvent('error', { error }));
  console.error(error);
  document.body.dataset.error = String(error);
});

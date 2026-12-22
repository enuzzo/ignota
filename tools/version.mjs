import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

// YYYYMMDD-HHMM on the owner's clock, wherever the build runs.
function clock(date) {
  const part = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(date).map((p) => [p.type, p.value]));
  return `${part.year}${part.month}${part.day}-${part.hour}${part.minute}`;
}

/**
 * A release carries the time and short hash of its commit, so the same
 * commit always has the same name. Work that is not committed yet
 * carries the current time and says "dev".
 */
export function version(serving) {
  const dirty = git('status', '--porcelain', '--untracked-files=no') !== '';
  if (serving || dirty) return clock(new Date()) + ' dev';
  const [seconds, hash] = git('log', '-1', '--format=%ct %h', '--abbrev=7').split(' ');
  return clock(new Date(Number(seconds) * 1000)) + ' ' + hash;
}

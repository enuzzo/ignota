// Scrolls the page that tells how a creature is made (how/) as people do, and checks that it only ever moves where they want.
//
//   node tools/story-scroll.mjs dist [chrome|webkit] [desktop,ipad,ipad-lying,phone]
//
// Wheel, trackpad, finger and keys; what a chapter does when the page rests near it; links to a chapter; a tablet that is
// turned; reduced motion.
// The engine is kept out, so that nothing but the scrolling is measured. WebKit needs `npx playwright-core install webkit`.
import { chromium, webkit } from 'playwright-core';
import { chromiumPath, FLAGS, serve } from './story-kit.mjs';

const site = await serve(process.argv[2] ?? 'dist'), safari = process.argv[3] === 'webkit';
const browser = safari ? await webkit.launch() : await chromium.launch({ executablePath: chromiumPath(), args: FLAGS, ignoreDefaultArgs: ['--headless'], headless: false });
const failed = [], say = (size, what, ok, more = '') => { if (!ok) failed.push(`${size}: ${what} ${more}`); console.log(`${ok ? 'ok  ' : 'FAIL'} ${size.padEnd(12)} ${what} ${more}`); };
async function act(size, width, height, touch) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch }), page = await context.newPage();
  await page.route(/cutout/, (r) => r.abort());
  await page.goto(`${site.url}how/`);
  await page.waitForTimeout(500);
  const y = () => page.evaluate(() => Math.round(scrollY)), top = (id) => page.evaluate((i) => Math.round(document.getElementById(i).getBoundingClientRect().top + scrollY), id);
  const jump = async (to) => { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), to); await page.waitForTimeout(900); return y(); };
  const wheel = async (d, n = 1, ms = 16) => { for (let i = 0; i < n; i++) { await page.mouse.wheel(0, d); await page.waitForTimeout(ms); } };
  const rest = async () => { let a = await y(); for (let same = 0; same < 4;) { await page.waitForTimeout(120); const b = await y(); same = a === b ? same + 1 : 0; a = b; } return a; };
  const near = (a, b, by = 3) => Math.abs(a - b) <= by;
  await page.mouse.move(width / 2, height * 0.45);
  const swim = await top('swim'), birth = await top('birth');

  // A chapter lets go of the page at once, however little it is moved, and never takes it back.
  for (const d of [24, 60, 100, 180]) { await jump(swim); await wheel(d); const at = await rest(); say(size, `wheel ${d} from a chapter stays`, near(at, swim + d), `${at - swim}`); }
  await jump(swim); await wheel(3, 25, 12);
  say(size, 'trackpad, 25 steps of 3 px', near(await rest(), swim + 75), `${await y() - swim}`);
  // At rest a little before a chapter, or a little past it, the page settles on it.
  await jump(swim - height * 0.5); await wheel(height * 0.35); say(size, 'settles on what comes', near(await rest(), swim), `${await y() - swim}`);
  await jump(swim - height * 0.3); await wheel(height * 0.38); say(size, 'settles back when just past', near(await rest(), swim), `${await y() - swim}`);
  await jump(swim + height * 0.5); await wheel(-height * 0.35); say(size, 'settles upwards too', near(await rest(), swim), `${await y() - swim}`);
  // Far from any, it stays where it is.
  const mid = birth + height * 1.3; await jump(mid); await wheel(120); say(size, 'in a tall chapter it stays', near(await rest(), mid + 120), `${await y() - Math.round(mid)}`);
  // While it settles, one touch of the wheel and it is the visitor's again.
  await jump(swim - height * 0.5); await wheel(height * 0.35);
  for (let i = 0, a = await y(); i < 60; i++) { await page.waitForTimeout(16); const b = await y(); if (b > a + 4) break; }
  const held = await y(); await wheel(-90); const freed = await rest(); say(size, 'lets go while it settles', freed <= held + 30, `${held - swim} to ${freed - swim}`);
  // Safari's bar shrinks and takes its share of the first small scroll: the page still ends on its chapter.
  await jump(swim); await page.evaluate((h) => Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => h }), height + 60);
  await wheel(-14); say(size, 'settles after the bar has shrunk', near(await rest(), swim), `${await y() - swim}`);
  await page.evaluate((h) => Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => document.documentElement.clientHeight || h }), height);
  // Keys.
  await jump(0);
  for (const [key, least, most] of [['ArrowDown', 20, 190], ['PageDown', height * 0.6, height * 1.05], ['Space', height * 0.6, height * 1.1], ['End', 1e3, 1e6]]) {
    const a = await y(); await page.keyboard.press(key, { delay: 120 }); const b = await rest(); say(size, `key ${key}`, b - a >= least && b - a <= most, `${b - a}`);
  }
  await page.keyboard.press('Home'); say(size, 'key Home', near(await rest(), 0));
  // A finger, also when it starts on something that can be dragged sideways.
  if (touch && !safari) {
    const cdp = await context.newCDPSession(page);
    const swipe = async (sel, dy) => {
      const b = await page.locator(sel).first().boundingBox();
      await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(b.x + b.width / 2), y: Math.round(Math.max(60, Math.min(height - 60, b.y + b.height / 2))), yDistance: -dy, gestureSourceType: 'touch', speed: 900, preventFling: true });
    };
    for (const [id, sel] of [['number', '.digit:nth-child(4)'], ['number', '#number .foot p'], ['dials', '.dials input'], ['swim', '#swim .water'], ['school', '#school .water'], ['pulse', '#pulse .water']]) {
      const from = await top(id), dy = id === 'number' ? 90 : -90; await jump(from); await swipe(sel, dy); const at = await rest();
      say(size, `finger on ${sel}`, near(at, from + dy, 24), `${at - from}`);
    }
  }
  // A tablet is turned: the page stays in its chapter, and half way through a tall one.
  for (const [id, part] of [['swim', 0], ['birth', 0.5]]) {
    const through = () => page.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(); return -b.top / b.height; }, id);
    await jump(await top(id) + part * await page.evaluate((i) => document.getElementById(i).offsetHeight, id)); const was = await through();
    await page.setViewportSize({ width: height, height: width }); await page.waitForTimeout(600); const is = await through();
    await page.setViewportSize({ width, height }); await page.waitForTimeout(600); const again = await through();
    say(size, `turned at #${id}`, near(is, was, 0.01) && near(again, was, 0.01), [was, is, again].map((v) => v.toFixed(3)).join(' '));
  }
  for (const id of ['shell', 'dials', 'swim', 'school', 'pulse', 'light']) {
    await page.goto('about:blank'); await page.goto(`${site.url}how/#${id}`); await page.waitForTimeout(700);
    say(size, `link to #${id}`, near(await y(), await top(id)), `${await y() - await top(id)}`);
  }
  await context.close();
  const calm = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' }), quiet = await calm.newPage();
  await quiet.route(/cutout/, (r) => r.abort());
  await quiet.goto(`${site.url}how/`); await quiet.waitForTimeout(400); await quiet.mouse.move(width / 2, height / 2);
  const s = await quiet.evaluate(() => document.getElementById('swim').getBoundingClientRect().top + scrollY - innerHeight * 0.15);
  await quiet.evaluate((v) => scrollTo(0, v - 60), s); await quiet.waitForTimeout(400); await quiet.mouse.wheel(0, 60); await quiet.waitForTimeout(900);
  say(size, 'reduced motion: never by itself', Math.abs(await quiet.evaluate(() => scrollY) - s) < 4);
  await calm.close();
}
const SIZES = { desktop: [1440, 900, false], ipad: [1024, 1366, true], 'ipad-lying': [1180, 820, true], phone: [390, 844, true] };
try { await Promise.all((process.argv[4] ?? Object.keys(SIZES).join()).split(',').map((s) => act(s, ...SIZES[s]))); }
finally { await browser.close(); site.close(); }
if (failed.length) { console.log(`\n${failed.length} failed:\n${failed.join('\n')}`); process.exitCode = 1; } else console.log('\nall as it should be');

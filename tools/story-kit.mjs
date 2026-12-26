// What the tools of the story page (story-load, story-look, story-stills) share: a server that packs text as GitHub Pages does, and a Chrome.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

/** Serves a build at /ignota/ or at /, whichever it was built for. */
export function serve(root, port = 0) {
  const packed = new Map(), base = /(?:src|href)="\/ignota\//.test(readFileSync(join(root, 'index.html'), 'utf8')) ? '/ignota/' : '/';
  const server = createServer((request, reply) => {
    const { pathname } = new URL(request.url, 'http://x');
    let path = pathname.startsWith(base) ? join(root, normalize('/' + decodeURIComponent(pathname.slice(base.length)))) : '';
    if (path && existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path || !existsSync(path)) return reply.writeHead(404).end();
    const type = TYPES[extname(path)] ?? 'application/octet-stream', zip = /text|json|svg/.test(type);
    if (zip && !packed.has(path)) packed.set(path, gzipSync(readFileSync(path)));
    const body = zip ? packed.get(path) : readFileSync(path);
    reply.writeHead(200, { 'content-type': type, 'content-length': body.length, ...(zip && { 'content-encoding': 'gzip' }) }).end(body);
  });
  return new Promise((done) => server.listen(port, () => done({ url: `http://localhost:${server.address().port}${base}`, close: () => server.close() })));
}

export function chromiumPath() {
  const own = chromium.executablePath();
  if (existsSync(own)) return own;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  return readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()
    .map((n) => join(cache, n, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find((path) => existsSync(path));
}
export const FLAGS = ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--headless=new', '--use-mock-keychain', '--disable-features=MacAppCodeSignClone', '--hide-scrollbars'];

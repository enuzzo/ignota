import { defineConfig, type Plugin } from 'vite';
import { version } from './tools/version.mjs';

// One stamp in the markup, readable before any script or font arrives.
// The same text is served as version.txt, to check which build is live.
function stamp(): Plugin {
  return {
    name: 'ignota-version',
    transformIndexHtml: (html, ctx) => html.replaceAll('%VERSION%', version(!!ctx.server)),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.txt', source: version(false) + '\n' });
    },
  };
}

// The entry only chooses a door, so the files behind it would be asked for one round trip late.
// A line in the head reads the address and asks for them together with the entry.
function doors(): Plugin {
  return {
    name: 'ignota-doors',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle, path }) {
        if (!bundle || path !== '/index.html') return;
        const base = process.env.IGNOTA_BASE ?? '/', chunks = Object.values(bundle).filter((f) => f.type === 'chunk');
        const behind = (door: string) => {
          const files = new Set<string>(), walk = (name: string) => {
            const c = chunks.find((f) => f.fileName === name);
            if (!c || files.has(name)) return;
            files.add(name);
            c.imports.forEach(walk);
          };
          walk(chunks.find((f) => f.moduleIds.some((id) => id.endsWith(door)))!.fileName);
          return [...files];
        };
        const lists = [behind('/src/main.ts'), behind('/src/aquarium/tank.ts'), behind('/src/aquarium/atlas.ts')];
        const children = `{const q=new URLSearchParams(location.search),d=${JSON.stringify(lists)};for(const f of d[!q.has('aquarium')?0:q.has('gallery')||q.has('atlas')||q.has('screens')?2:1])document.head.append(Object.assign(document.createElement('link'),{rel:'modulepreload',href:'${base}'+f}))}`;
        return [{ tag: 'script', children, injectTo: 'head-prepend' }];
      },
    },
  };
}

// Base path: '/' for local dev and custom domains, '/ignota/' on GitHub Pages.
// Set it with the IGNOTA_BASE environment variable (the Pages workflow does).
export default defineConfig({
  base: process.env.IGNOTA_BASE ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'how/index.html'] } },
  server: { host: true },
  plugins: [stamp(), doors()],
});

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

// Base path: '/' for local dev and custom domains, '/ignota/' on GitHub Pages.
// Set it with the IGNOTA_BASE environment variable (the Pages workflow does).
export default defineConfig({
  base: process.env.IGNOTA_BASE ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { host: true },
  plugins: [stamp()],
});

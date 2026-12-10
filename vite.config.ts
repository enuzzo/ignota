import { defineConfig } from 'vite';

// Base path: '/' for local dev and custom domains, '/ignota/' on GitHub Pages.
// Set it with the IGNOTA_BASE environment variable (the Pages workflow does).
export default defineConfig({
  base: process.env.IGNOTA_BASE ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  server: { host: true },
});

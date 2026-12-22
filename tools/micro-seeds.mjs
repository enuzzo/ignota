// Prints the first seeds of each microscope family: node tools/micro-seeds.mjs [family] [count]
import { createServer } from 'vite';
const [, , family, count = '8'] = process.argv;
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const { fromSeed } = await server.ssrLoadModule('/src/genome/genome.ts');
  const { microForm } = await server.ssrLoadModule('/src/genome/collection.ts');
  const found = {};
  for (const first of [1000004821, 2100004821, 2120004821, 2130004821]) {
    for (let i = 0; i < 260; i++) {
      const g = fromSeed(first + i * 977);
      if (g.habitat.kind !== 'micro') break;
      const list = found[microForm(g)] ??= [];
      if (list.length < Number(count)) list.push(first + i * 977);
    }
  }
  for (const [form, list] of Object.entries(found)) if (!family || family === form) console.log(form + ' ' + list.join(','));
} finally { await server.close(); }

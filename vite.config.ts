import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const catalog = JSON.parse(
  readFileSync(new URL('./src/data/catalog.json', import.meta.url), 'utf-8')
);

function emitVersionJsonPlugin(): Plugin {
  const payload = JSON.stringify(
    {
      appVersion: pkg.version,
      dataVersion: catalog.meta?.dataVersion || '',
      builtAt: new Date().toISOString(),
    },
    null,
    2
  );

  return {
    name: 'emit-version-json',
    buildStart() {
      mkdirSync(resolve(process.cwd(), 'public'), { recursive: true });
      writeFileSync(resolve(process.cwd(), 'public/version.json'), payload, 'utf-8');
    },
    closeBundle() {
      mkdirSync(resolve(process.cwd(), 'dist'), { recursive: true });
      writeFileSync(resolve(process.cwd(), 'dist/version.json'), payload, 'utf-8');
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), tailwindcss(), emitVersionJsonPlugin()],
});

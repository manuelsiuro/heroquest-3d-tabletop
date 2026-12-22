import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { catalogueFiles, catalogueMb, serviceWorker } from './vite-sw.ts';
import { devDashboard } from './scripts/dev/devServer.ts';

const pub = fileURLToPath(new URL('./public', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker(), devDashboard()],
  define: {
    __CATALOGUE_MB__: catalogueMb(pub),
    __APP_VERSION__: JSON.stringify(pkg.version),
    // only a build is cached by the service worker (src/lib/catalogueUrl.ts)
    __CATALOGUE_FILES__: JSON.stringify(command === 'build' ? catalogueFiles(pub) : {}),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/three')) return 'three';
        },
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // the generator sweeps take a second or two here, several times that on a busy CI machine
    testTimeout: 60_000,
    setupFiles: ['tests/setup.ts'],
    environment: 'node',
  },
}));

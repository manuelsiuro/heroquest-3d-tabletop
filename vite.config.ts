import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { catalogueFiles, offlineMb, serviceWorker } from './vite-sw.ts';
import { devDashboard, LAN_PORT } from './scripts/dev/devServer.ts';

const pub = fileURLToPath(new URL('./public', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker(), devDashboard()],
  define: {
    __OFFLINE_MB__: offlineMb(pub),
    __APP_VERSION__: JSON.stringify(pkg.version),
    // only a build is cached by the service worker (src/lib/catalogueUrl.ts)
    __CATALOGUE_FILES__: JSON.stringify(command === 'build' ? catalogueFiles(pub) : {}),
  },
  // (/?lan: the game of a table of several, with the host that the dashboard's Table page starts)
  server: { proxy: { '/table': { target: `ws://localhost:${LAN_PORT}`, ws: true }, '/desk': { target: `http://localhost:${LAN_PORT}` } } },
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

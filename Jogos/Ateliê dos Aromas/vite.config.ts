import { defineConfig } from 'vite';
import { offline } from './tools/offline-plugin.mjs';

export default defineConfig({
  base: './',
  plugins: [offline()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'], rapier: ['@dimforge/rapier3d-compat'] },
      },
    },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// A UI compilada é embutida no binário da engine (go:embed ui/dist).
export default defineConfig({
  plugins: [react()],
  build: { outDir: '../engine/ui/dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:7777',
      '/ws': { target: 'ws://127.0.0.1:7777', ws: true },
    },
  },
});

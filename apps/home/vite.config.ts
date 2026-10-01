import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', assetsDir: 'assets/home' },
  server: {
    proxy: {
      '/market': 'http://127.0.0.1:8787',
      '/atlas': 'http://127.0.0.1:8787',
    },
  },
});

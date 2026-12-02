/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    env: { TZ: 'Europe/Berlin' },
  },
  server: {
    proxy: {
      '/api/': 'http://127.0.0.1:8000',
      '/api-auth/': 'http://127.0.0.1:8000',
      '/static/': 'http://127.0.0.1:8000',
    },
  },
});

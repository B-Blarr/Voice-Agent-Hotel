/// <reference types="vitest/config" />
import { sentryVitePlugin } from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Only the deploy job in CI has the token. Without it, no source maps are built.
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

export default defineConfig({
  build: {
    // Source maps without the comment that points browsers to them.
    sourcemap: sentryAuthToken ? 'hidden' : false,
  },
  plugins: [
    react(),
    tailwindcss(),
    // Uploads the source maps to Sentry, then deletes them so they never reach the server.
    sentryVitePlugin({
      org: 'benjamin-blarr',
      project: 'elmblick-web',
      authToken: sentryAuthToken,
      disable: !sentryAuthToken,
      sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
      telemetry: false,
    }),
  ],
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

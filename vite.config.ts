/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The Java server owns /api. In development the UI proxies it over loopback so
// the browser keeps a single origin (cookies + CSRF stay same-origin).
// Bind to 127.0.0.1 by default; override with `npm run dev -- --host <addr>`.
const apiTarget = 'http://127.0.0.1:8080';

const proxy = {
  '/api': { target: apiTarget, changeOrigin: false },
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
    proxy,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    proxy,
  },
  test: {
    include: ['src/**/*.test.ts'],
  },
});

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

export default defineConfig(({ mode }) => {
  const simulator = mode === 'simulator';
  const simulatorHostname = process.env.SIMULATOR_HOSTNAME
    ?? (process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).hostname : undefined);
  return {
    root: simulator ? 'simulator' : '.',
    publicDir: simulator ? '../public' : 'public',
    plugins: [react()],
    build: {
      outDir: simulator ? '../dist-simulator' : 'dist',
      emptyOutDir: true,
    },
    server: {
      host: '127.0.0.1',
      port: simulator ? 5174 : 5173,
      strictPort: simulator,
      proxy: simulator ? undefined : proxy,
    },
    preview: {
      host: '127.0.0.1',
      port: simulator ? 4174 : 4173,
      strictPort: simulator,
      allowedHosts: simulator && simulatorHostname ? [simulatorHostname] : undefined,
      proxy: simulator ? undefined : proxy,
    },
    test: {
      include: ['src/**/*.test.ts'],
    },
  };
});

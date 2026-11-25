import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` keeps the build relocatable: it can be served at /portfolio/ on the
// ReportPortal host or packaged later as a plugin remote without path rewrites.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Dev server for the marketing render page only (not part of the app build). */
export default defineConfig({
  root: 'tools/marketing',
  plugins: [react()],
  server: { fs: { allow: ['../..'] } },
});

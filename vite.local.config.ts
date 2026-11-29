/** Standalone local dev (no Reddit): `npm run dev:local`, open /game.html. API calls fail and the app falls back to offline practice. */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({ root: 'src/client', plugins: [react()], server: { port: 5199 } });

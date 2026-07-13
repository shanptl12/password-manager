import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base path — built dist/ assets use relative URLs (./assets/...)
  // This ensures the app works when served from any subpath (e.g. GitHub Pages user site)
  base: './',
});

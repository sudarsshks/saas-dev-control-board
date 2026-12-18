import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base ensures assets load cleanly on GitHub Pages (<user>.github.io/<repo>/)
  base: './',
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});

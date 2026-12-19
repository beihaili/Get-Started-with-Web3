import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createSwVersionPlugin } from './scripts/sw-version.mjs';

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  plugins: [react(), createSwVersionPlugin()],
  base: basePath,
  build: {
    sourcemap: false,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
    assetsDir: 'assets',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/react') ||
            id.includes('node_modules/react-dom') ||
            id.includes('node_modules/react-router-dom')
          ) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/i18next') || id.includes('node_modules/react-i18next')) {
            return 'i18n';
          }
          if (id.includes('node_modules/zustand')) {
            return 'store';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'ui';
          }
          if (
            id.includes('node_modules/react-markdown') ||
            id.includes('node_modules/remark') ||
            id.includes('node_modules/rehype') ||
            id.includes('node_modules/unified') ||
            id.includes('node_modules/mdast') ||
            id.includes('node_modules/hast') ||
            id.includes('node_modules/micromark') ||
            id.includes('node_modules/unist')
          ) {
            return 'markdown';
          }
        },
      },
    },
  },
  server: {
    hmr: {
      protocol: 'ws',
    },
  },
});

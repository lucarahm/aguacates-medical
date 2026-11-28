import tailwindcss from '@tailwindcss/vite';
import viteReact from '@vitejs/plugin-react';

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const sessionRoot = fileURLToPath(new URL('.', import.meta.url));
const webRoot = resolve(sessionRoot, '../..');

export default defineConfig({
  root: sessionRoot,
  plugins: [tailwindcss(), viteReact()],
  server: {
    port: 5174,
    strictPort: true,
    host: '127.0.0.1',
    fs: {
      allow: [webRoot],
    },
    proxy: {
      '/api': 'http://127.0.0.1:8788',
    },
  },
});

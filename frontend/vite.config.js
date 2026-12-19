import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';

// Kiểm tra xem file .env có ở root (../.env) hay ở frontend/ (.env)
const hasParentEnv = fs.existsSync(path.resolve(__dirname, '../.env'));

// https://vite.dev/config/
export default defineConfig({
  envDir: hasParentEnv ? '../' : '.',
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@design-system': path.resolve(__dirname, '../../design-system'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-charts': ['recharts'],
          'vendor-utils': ['axios', 'lucide-react', 'react-hot-toast'],
        },
      },
    },
  },
  server: {
    port: 3000,
    open: true,
    fs: {
      allow: ['../..'],
    },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

// eslint-disable-next-line no-undef
const root = resolve(__dirname, 'src');

// https://vite.dev/config/
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@images': resolve(root, 'assets/images'),
      '@styles': resolve(root, 'assets/styles'),
      '@assets': resolve(root, 'assets'),
      '@core': resolve(root, 'components/core'),
      '@components': resolve(root, 'components'),
      '@services': resolve(root, 'services'),
      '@layout': resolve(root, 'layout'),
      '@dashboards': resolve(root, 'pages/dashboards'),
      '@pages': resolve(root, 'pages'),
      '@hooks': resolve(root, 'hooks'),
      '@models': resolve(root, 'models'),
      '@utils': resolve(root, 'utils'),
      '@aliases': resolve(root, 'aliases'),
    },
  },
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
  },
});

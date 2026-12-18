import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const server = `http://localhost:${process.env.PORT ?? 7575}`;

export default defineConfig({
  root: 'src/web',
  publicDir: 'public',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../../dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 4000,
  },
  server: {
    host: true, // accesible desde los celulares en la red local
    port: Number(process.env.VITE_PORT ?? 5173),
    proxy: {
      '/api': { target: server, xfwd: true },
      '/socket.io': { target: server, ws: true, xfwd: true },
    },
  },
});

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/ws': {
        target: 'ws://localhost:3456',
        ws: true,
      },
      '/api': {
        target: 'http://localhost:3456',
      },
    },
  },
})

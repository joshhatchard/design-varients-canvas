import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Web build: same renderer, no Electron. The platform bridge falls back to
// browser implementations (IndexedDB storage, direct Anthropic API, mock AI).
export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer/src'),
    },
  },
  define: { 'import.meta.env.VITE_TARGET': JSON.stringify('web') },
  plugins: [react(), tailwindcss()],
  // See electron.vite.config.ts: ignore postcss configs in parent folders.
  css: { postcss: { plugins: [] } },
  build: { outDir: resolve(__dirname, 'dist-web'), emptyOutDir: true },
  server: { port: 5174 },
})

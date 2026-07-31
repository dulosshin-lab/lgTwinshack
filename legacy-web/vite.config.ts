import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: { outDir: 'dist', emptyOutDir: true },
  // 개발 중에는 python 서버(8765)로 API 를 넘긴다. 빌드본은 같은 서버가 서빙하므로 프록시가 필요 없다.
  server: { proxy: { '/api': 'http://127.0.0.1:8765' } },
})

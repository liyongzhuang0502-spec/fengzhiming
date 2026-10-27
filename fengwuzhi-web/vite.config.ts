import path from 'path'
import fs from 'fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Android WebView 使用 dist/client；同步一份到 dist 根目录供静态预览。
function dualOutput(): Plugin {
  return {
    name: 'fengwuzhi-dual-output',
    closeBundle() {
      const root = path.resolve(__dirname, 'dist')
      const client = path.join(root, 'client')
      if (!fs.existsSync(path.join(client, 'index.html'))) return
      for (const entry of fs.readdirSync(client)) {
        fs.cpSync(path.join(client, entry), path.join(root, entry), { recursive: true })
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), dualOutput()],
  build: { outDir: 'dist/client', emptyOutDir: true },
  server: { port: 3000 },
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
})

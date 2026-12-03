import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

// 三入口独立构建；产物落到 dist/，随 articles/ 挂载到远程，Python 只需 serve 静态文件。
// 开发时 /api 与 /files 直连远程 8731，本机不必起 Python 服务。
const API_ORIGIN = process.env.YIZHIMA_API_ORIGIN || 'http://192.168.1.11:8731'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  server: {
    port: 5180,
    proxy: {
      '/api': { target: API_ORIGIN, changeOrigin: true },
      '/files': { target: API_ORIGIN, changeOrigin: true }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        manage: resolve(__dirname, 'manage.html'),
        settings: resolve(__dirname, 'settings.html'),
        login: resolve(__dirname, 'login.html')
      },
      output: {
        entryFileNames: 'assets/[name].[hash].js',
        chunkFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash][extname]'
      }
    }
  }
})

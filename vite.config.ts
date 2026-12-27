import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifest: {
        name: '恋屿 · 我们的两人世界',
        short_name: '恋屿',
        lang: 'zh-CN',
        display: 'standalone',
        start_url: '/',
        background_color: '#faf9f6',
        theme_color: '#faf9f6',
        icons: [192, 512].map((size) => ({
          src: '/app-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
      workbox: {
        globPatterns: ['**/*.{html,css,js,svg,png,woff2,webp,bin,json,txt,webmanifest}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 8787) },
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/server/**',
        '**/*.sqlite*',
        '**/test-output/**',
      ],
    },
  },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
})

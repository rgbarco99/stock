/// <reference types="vitest/config" />
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Actions says which repository it is building, and Pages serves it at https://<owner>.github.io/<name>/
const sRepository = process.env.GITHUB_REPOSITORY ?? 'rgbarco99/stock'

export default defineConfig({
  base: `/${sRepository.split('/')[1]}/`,
  define: { __REPOSITORY__: JSON.stringify(sRepository) },
  plugins: [
    vue(),
    VitePWA({
      // A new version waits until it is accepted: an open form is never reloaded under the user
      registerType: 'prompt',
      includeAssets: ['icons/favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Stock',
        short_name: 'Stock',
        description: 'Stock y ventas, cifrado y sin servidor',
        lang: 'es',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        background_color: '#E6E8EB',
        theme_color: '#E6E8EB',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Data always comes from the GitHub API, never from the service worker
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})

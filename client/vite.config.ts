import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { visualizer } from 'rollup-plugin-visualizer'
import { seo } from './config/seo'

const envDir = fileURLToPath(new URL('../', import.meta.url))
const deployment = process.env.VERCEL_ENV

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => ({
  envDir,
  plugins: [
    react(),
    seo(loadEnv(mode, envDir, 'SITE_URL').SITE_URL,
      command === 'build' && mode === 'production' && (!deployment || deployment === 'production')),
    VitePWA({
      registerType: 'autoUpdate',
      filename: 'sw.js',
      injectRegister: null, // pwaUpdater owns registration and protects active sessions.
      manifest: {
        id: '/',
        name: 'Quiz Platform',
        short_name: 'Quiz Platform',
        description: 'Competitive programming quiz platform with focused track quizzes, daily coding challenges, tournaments, live arena battles, and global leaderboards.',
        theme_color: '#f5f3ec',
        background_color: '#f5f3ec',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
        launch_handler: {
          client_mode: ['navigate-existing', 'auto']
        },
        prefer_related_applications: false,
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        lang: 'en',
        dir: 'ltr',
        categories: ['education', 'games', 'productivity'],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          {
            name: 'My Track & Quizzes',
            short_name: 'Quizzes',
            description: 'Jump straight into your active track quizzes',
            url: '/',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
          },
          {
            name: 'Daily Challenge',
            short_name: 'Daily',
            description: 'Solve today’s daily coding challenge',
            url: '/daily',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
          },
          {
            name: 'Tournaments',
            short_name: 'Tournaments',
            description: 'Join competitive quiz tournaments',
            url: '/tournaments',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
          },
          {
            name: 'Live Arena',
            short_name: 'Live Arena',
            description: 'Compete in real-time multiplayer quiz rooms',
            url: '/live-arena',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
          },
          {
            name: 'Leaderboard',
            short_name: 'Leaderboard',
            description: 'Check your rank on the global leaderboard',
            url: '/leaderboard',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }]
          }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6000000,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{js,css,ico,png,svg,webmanifest,wasm}'],
        globIgnores: ['**/og-image.png'],
        navigateFallback: null,
        navigateFallbackDenylist: [/^\/api/, /^\/socket\.io/, /^\/t\//],
        // Cache strategies for optimal performance
        runtimeCaching: [
          {
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' &&
              !url.pathname.startsWith('/api') &&
              !url.pathname.startsWith('/socket.io') &&
              !url.pathname.startsWith('/t/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-navigation-cache-v2',
              networkTimeoutSeconds: 4,
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 // 1 day
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 15,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico|woff2?)$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'static-assets-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
              }
            }
          },
          {
            urlPattern: /\/api\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache-v2',
              networkTimeoutSeconds: 8,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 5 * 60 // 5 minutes
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    }),
    // Bundle analyzer (only in analyze mode)
    ...(process.env.ANALYZE ? [visualizer({
      open: true,
      filename: 'dist/stats.html',
      gzipSize: true,
      brotliSize: true,
    })] : [])
  ],

  build: {
    // Target modern browsers for clean ES modules
    target: 'es2020',
    emptyOutDir: true,

    // Disable HTML modulepreload injection to eliminate Chromium Service Worker cross-world mismatch warnings
    modulePreload: false,

    // Enable minification
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true, // Remove console.logs in production
        drop_debugger: true,
        pure_funcs: ['console.log', 'console.info', 'console.debug'],
      },
      format: {
        comments: false, // Remove comments
      },
    },

    // Chunk size warnings
    chunkSizeWarningLimit: 600,

    // CSS code splitting
    cssCodeSplit: true,

    // Source maps for production debugging (disable for smaller builds)
    sourcemap: false,

    rollupOptions: {
      output: {
        // Manual chunk splitting strategy
        manualChunks: {
          // React core
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],

          // UI libraries
          'ui-vendor': ['lucide-react', 'canvas-confetti', 'qrcode.react'],

          // Heavy editors (lazy loaded but separated when loaded)
          'monaco-editor': ['@monaco-editor/react'],

          // Socket and real-time
          'socket': ['socket.io-client'],

          // PDF and document processing
          'document-processing': ['jspdf', 'html2canvas'],

          // Auth
          'auth': ['@react-oauth/google'],

          // Utilities
          'utils': ['axios', 'zod'],
        },

        // Optimize chunk file names
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },

    // Optimize dependencies
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },

  // Optimize dependencies pre-bundling
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-router-dom',
      'axios',
      'lucide-react',
    ],
  },

  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
        // Timeout adapted for both development and production
        // In production (Vercel), API calls are handled serverlessly with enforced timeouts
        // In development, we allow up to 5 minutes for AI generation
        timeout: process.env.NODE_ENV === 'production' ? 120000 : 300000,  // 2 min prod, 5 min dev
        proxyTimeout: process.env.NODE_ENV === 'production' ? 120000 : 300000,
      },
    },
  },
}))

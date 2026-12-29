import react from '@vitejs/plugin-react'
import process from 'node:process'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    // OTM checks the browser origin against CORS_ALLOWED_ORIGINS.
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.OTM_API_ORIGIN || 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
})

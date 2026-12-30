/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/testSetup.ts',
    globals: true,
  },
  server: {
    port: 5173,
    proxy: {
      ...(mode === 'iot' ? { '^/iot-preview/readings$': 'http://127.0.0.1:5196' } : {}),
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
}))

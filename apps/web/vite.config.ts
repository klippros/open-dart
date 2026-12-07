/// <reference types="vitest/config" />

import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** LAN IPs are not secure contexts over HTTP, so getUserMedia / SpeechRecognition fail on phones. */
const exposeOnLan =
  process.argv.includes('--host') || process.argv.some((arg) => arg.startsWith('--host='))

// https://vite.dev/config/
export default defineConfig({
  envDir: '../..',
  base: '/',
  plugins: [react(), ...(exposeOnLan ? [basicSsl()] : [])],
  // When exposing on the LAN, proxy local backends through Vite's HTTPS origin
  // so phones only trust one self-signed cert (camera needs a secure context;
  // mixed-content to http://127.0.0.1:* would be blocked / unreachable).
  server: exposeOnLan
    ? {
        host: true,
        proxy: {
          '/v1': {
            target: 'http://127.0.0.1:8787',
            changeOrigin: true,
            ws: true,
          },
          '/auth/v1': {
            target: 'http://127.0.0.1:54321',
            changeOrigin: true,
          },
          '/rest/v1': {
            target: 'http://127.0.0.1:54321',
            changeOrigin: true,
          },
          '/realtime/v1': {
            target: 'http://127.0.0.1:54321',
            changeOrigin: true,
            ws: true,
          },
          '/functions/v1': {
            target: 'http://127.0.0.1:54321',
            changeOrigin: true,
          },
          '/storage/v1': {
            target: 'http://127.0.0.1:54321',
            changeOrigin: true,
          },
        },
      }
    : undefined,
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Agent as HttpsAgent } from 'node:https'

export default defineConfig(({ command }) => {
  const plugins = [react()]

  if (command === 'build') {
    return { plugins }
  }

  const localAppData = process.env.LOCALAPPDATA

  if (!localAppData) {
    throw new Error('LOCALAPPDATA is not set.')
  }

  const certDirectory = join(
    localAppData,
    'HesabMan',
    'certificates',
  )

  const certificate = readFileSync(
    join(certDirectory, 'localhost.pem'),
  )

  const privateKey = readFileSync(
    join(certDirectory, 'localhost.key'),
  )

  return {
    plugins,
    server: {
      host: 'localhost',
      port: 5173,
      strictPort: true,
      https: {
        cert: certificate,
        key: privateKey,
      },
      proxy: {
        '/api': {
          target: 'https://localhost:7080',
          changeOrigin: true,
          secure: true,
          agent: new HttpsAgent({
            ca: certificate,
          }),
        },
      },
    },
  }
})
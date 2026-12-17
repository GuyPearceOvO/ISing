import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// `pnpm dev:phone` runs with mode "phone": self-signed HTTPS + LAN host,
// because mobile browsers only allow getUserMedia on HTTPS or localhost.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'phone' ? [basicSsl()] : [])],
  server: mode === 'phone' ? { host: true } : undefined,
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}))

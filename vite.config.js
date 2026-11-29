import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // PGlite (Postgres em WebAssembly) só é usado no build de teste "e2e"
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    include: ['tests/unit/**/*.test.{js,jsx}', 'tests/integration/**/*.test.{js,jsx}', 'tests/components/**/*.test.{js,jsx}'],
    restoreMocks: true,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
})

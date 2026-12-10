/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/models/',
  plugins: [react()],
  test: {
    setupFiles: ['src/test/setupCsg.ts'],
  },
})

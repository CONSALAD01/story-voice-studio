import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Using relative base './' ensures the PWA works identically on localhost and GitHub Pages subpaths
export default defineConfig({
  base: './',
  plugins: [react()],
})

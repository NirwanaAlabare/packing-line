import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // awalan alamat aplikasi: http://server:8080/packing-line/... (harus sama dengan basePath di backend router.go)
  base: '/packing-line/',
  plugins: [react(), tailwindcss()],
  server: {
    // Request /packing-line/api/... diteruskan ke backend Go (jalan di port 8080)
    proxy: {
      '/packing-line/api': 'http://localhost:8080',
    },
  },
})

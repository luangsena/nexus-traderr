import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // GitHub Pages (repo: nexus-trader). Se mudar o nome do repo, ajuste aqui.
  base: '/nexus-trader/',
  plugins: [react(), tailwindcss()],
})

import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// Chemins relatifs : le site marche tel quel sous https://<compte>.github.io/<repo>/
export default defineConfig({
  base: './',
  plugins: [svelte()],
  build: { chunkSizeWarningLimit: 900 },
})

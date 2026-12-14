import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { copyFileSync, mkdirSync } from 'node:fs'

// Keep the worker and its matching WASM together, without Vite hashing either name.
mkdirSync('public/engine', { recursive: true })
for (const ext of ['js', 'wasm']) {
  const file = `stockfish-18-lite-single.${ext}`
  copyFileSync(`node_modules/stockfish/bin/${file}`, `public/engine/${file}`)
}
copyFileSync('node_modules/stockfish/Copying.txt', 'public/engine/Copying.txt')

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
})

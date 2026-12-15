import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// The engine ships as a classic worker plus a matching WASM file. Both need the
// same basename, because the Emscripten loader derives the WASM path from its own
// script URL. A content hash in that basename lets `_headers` cache both forever
// without ever mixing an old worker with a new WASM.
const engineDir = 'public/engine'
const source = (ext: string) => `node_modules/stockfish/bin/stockfish-18-lite-single.${ext}`
const worker = readFileSync(source('js'))
const wasm = readFileSync(source('wasm'))
const engine = `stockfish-18-lite-single.${createHash('sha256').update(worker).update(wasm).digest('hex').slice(0, 8)}`

rmSync(engineDir, { recursive: true, force: true })
mkdirSync(engineDir, { recursive: true })
writeFileSync(`${engineDir}/${engine}.js`, worker)
writeFileSync(`${engineDir}/${engine}.wasm`, wasm)
copyFileSync('node_modules/stockfish/Copying.txt', `${engineDir}/Copying.txt`)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { __ENGINE__: JSON.stringify(engine) },
})

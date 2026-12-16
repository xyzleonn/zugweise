// Serves the production build with the headers from `public/_headers` and runs all checks.
// Set ZUGWEISE_URL to run the browser checks against a deployment instead.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { preview } from 'vite'

const block = readFileSync('public/_headers', 'utf8').split('\n/*\n')[1]
const headers = Object.fromEntries([...block.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map(match => [match[1], match[2]]))
const server = process.env.ZUGWEISE_URL ? undefined : await preview({ preview: { headers } })
const env = { ...process.env, ZUGWEISE_URL: process.env.ZUGWEISE_URL ?? server.resolvedUrls.local[0] }
const checks = [['unit'], ['study'], ['daily'], ['coach'], ['archive'], ['archive', 'coach'], ['session'], ['ui']]
let failed = 0
for (const [name, ...args] of checks) {
  console.log(`--- ${name} ${args.join(' ')}`)
  const code = await new Promise(done => spawn(process.execPath, [`tests/${name}.mjs`, ...args], { stdio: 'inherit', env }).on('close', done))
  if (code !== 0) failed++
}
await server?.close()
console.log(failed ? `${failed} check(s) failed` : 'All checks passed')
process.exitCode = failed ? 1 : 0

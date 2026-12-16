import { Chess } from 'chess.js'
import { freeCapture } from './beginner'

export const levels = [400, 600, 800, 1000, 1200] as const
export type Level = typeof levels[number]

// Fitted to human move loss at depth 3, MultiPV 48 (see README).
const exponent = { 600: 1.250, 800: 1.406, 1000: 1.534, 1200: 1.629 }

function choose(moves: string[], level: Level, history: string[]) {
  if (level === 400) {
    const board = new Chess()
    for (const move of history) board.move(move)
    const candidates = new Set(moves)
    const opportunities = board.moves({ verbose: true }).filter(m =>
      candidates.has(m.lan) && freeCapture(new Chess(m.after), 3))
    if (opportunities.length && Math.random() < .38)
      return opportunities[Math.floor(Math.random() * opportunities.length)].lan
    return moves[Math.floor(Math.random() * moves.length)]
  }
  const weights = moves.map((_, i) => (i + 1) ** -exponent[level])
  let draw = Math.random() * weights.reduce((a, b) => a + b, 0)
  return moves.find((_, i) => (draw -= weights[i]) < 0) ?? moves[0]
}

export interface Evaluation { move: string, cp: number, mate?: number, pv?: string[] }
type Search = { moves: string[], fen?: string, only?: string, level?: Level, done: (result: Evaluation) => void }

export function createEngine(status: (state: 'ready' | 'error') => void) {
  const worker = new Worker(`${import.meta.env.BASE_URL}engine/${__ENGINE__}.js`)
  const send = (line: string) => worker.postMessage(line)
  let ready = false
  let active: Partial<Search> | undefined
  let pending: Search | undefined
  const candidates = new Map<number, string>()
  let score: Omit<Evaluation, 'move'> | undefined
  const timeout = setTimeout(fail, 30000)

  function fail() {
    clearTimeout(timeout)
    worker.terminate()
    status('error')
  }

  // Only start the next search after the previous bestmove (including a stopped one).
  function start() {
    if (!ready || active || !pending) return
    const request = pending
    active = request
    pending = undefined
    candidates.clear()
    score = undefined
    // Keep retries reproducible and isolate shallow opponent searches from coach analysis.
    send('ucinewgame')
    send(`setoption name MultiPV value ${request.level ? 48 : 1}`)
    send(request.fen ? `position fen ${request.fen}` : `position startpos moves ${request.moves.join(' ')}`)
    send(`go depth ${request.level === 400 ? 2 : request.level ? 3 : 10}${request.only ? ' searchmoves ' + request.only : ''}`)
  }

  worker.onerror = fail
  worker.onmessage = ({ data }: MessageEvent<string>) => {
    if (data === 'uciok') send('isready')
    if (data === 'readyok') {
      clearTimeout(timeout)
      ready = true
      status('ready')
      start()
    }
    if (!active) return
    const pv = data.match(/\bmultipv (\d+) score (cp|mate) (-?\d+).*?\bpv (.+)/)
    if (pv) {
      const line = pv[4].trim().split(/\s+/)
      candidates.set(Number(pv[1]), line[0])
      if (pv[1] === '1') {
        const n = Number(pv[3])
        score = pv[2] === 'cp' ? { cp: n, pv: line } : { cp: Math.sign(n) * 100000, mate: n, pv: line }
      }
    }
    if (data.startsWith('bestmove ')) {
      const { level, done, moves: history } = active
      active = undefined
      const best = data.split(' ')[1]
      const moves = [...new Set([best, ...candidates.values()])]
      if (done && !score) return fail()
      if (score) done?.({ ...score, move: level ? choose(moves, level, history!) : best })
      start()
    }
  }
  send('uci')
  return {
    search(request: Search) {
      pending = request
      start()
      return () => {
        if (pending === request) pending = undefined
        if (active === request) {
          active = {}
          send('stop')
        }
      }
    },
    destroy() {
      clearTimeout(timeout)
      worker.terminate()
    },
  }
}

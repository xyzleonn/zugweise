import type { Plan } from './daily'
import { Chess, type Color, type Move } from 'chess.js'
import type { Review } from './coach'

interface MistakeMove {
  played: string
  best: string
  reason: string
  reasonEn?: string
}

export interface Mistake extends MistakeMove {
  fen: string
  color: Color
  count: number
  attempts: number
  solved: boolean
  streak?: number
  due?: number
  wait?: number
  assisted?: boolean
  event: string
  // Older saves recorded only the last game for a position.
  game?: string
  games?: Record<string, MistakeMove>
}

export interface Personal {
  fen: string
  best: string
  source: 'analysis' | 'Fehler' | 'Ungenau'
  solved: boolean
}

export function savePuzzle(progress: Progress, task: Personal): Progress {
  const prior = progress.personal ?? []
  const key = positionKey(task.fen)
  if (prior.some(item => positionKey(item.fen) === key)) return progress
  return { ...progress, personal: [task, ...prior] }
}

function validPuzzle(task: Personal) {
  try {
    const chess = new Chess(task.fen)
    return typeof task.solved === 'boolean' && ['analysis', 'Fehler', 'Ungenau'].includes(task.source)
      && !chess.isGameOver() && chess.moves({ verbose: true }).some(move => move.lan === task.best)
  } catch { return false }
}

export interface Progress {
  personal?: Personal[]
  daily?: Plan
  mistakes: Mistake[]
  completed: string[]
  learned: string[]
}

const storageKey = 'zugweise:training:v1'

// Keep side to move, castling and en passant, but ignore the move clocks.
export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
export const mastered = (entry: Mistake) => entry.solved && (entry.streak ?? 3) >= 3
const day = 86_400_000

// Old solved entries keep their checkmark and become eligible for a review.
export function dueNow(m: Mistake, now = Date.now()) {
  return (m.due ?? 0) <= now || m.wait === 0
}

export function nextReview(entries: Mistake[], current?: string, now = Date.now()) {
  const others = entries.filter(m => m.fen !== current)
  const due = others.find(m => m.wait === 0) ?? others.find(m => dueNow(m, now))
  if (due) return due
  // In a short queue, fill the gap with optional practice of other positions.
  const waiting = entries.find(m => m.wait)
  if (waiting) return others.find(m => m.wait === undefined) ?? others[0]
}

export function practice(prev: Progress, fen: string, result: 'hint' | 'wrong' | 'correct', now = Date.now()): Progress {
  const target = prev.mistakes.find(m => m.fen === fen)
  if (!target) return prev
  return { ...prev, mistakes: prev.mistakes.map(m => {
    if (m !== target) {
      return result === 'correct' && m.wait ? { ...m, wait: m.wait - 1 } : m
    }
    if (result === 'hint') return { ...m, assisted: true }
    const attempts = m.attempts + 1
    if (result === 'wrong') {
      const wait = Math.min(3, prev.mistakes.length - 1)
      return { ...m, attempts, solved: false, streak: 0, wait: wait || undefined,
        due: now + day, assisted: !wait }
    }
    // A correction immediately after an error is still part of the same attempt.
    if (m.wait && !dueNow(m, now)) return { ...m, attempts, assisted: false }
    if (m.assisted) {
      return { ...m, attempts, assisted: false, solved: true, streak: 0, due: now + day, wait: undefined }
    }
    if (!dueNow(m, now)) return { ...m, attempts }
    const streak = Math.min(3, (m.streak ?? (m.solved ? 3 : 0)) + 1)
    return { ...m, attempts, solved: true, streak, wait: undefined, due: now + [0, 3, 7, 30][streak] * day }
  }) }
}

export function mistakeInGame(entry: Mistake, game: string): Mistake[] {
  if (entry.games && Object.hasOwn(entry.games, game)) {
    const { played, best, reason, reasonEn } = entry.games[game]
    return [{ ...entry, played, best, reason, reasonEn }]
  }
  return entry.game === game ? [entry] : []
}

function validMove(move: MistakeMove, legal: string[]) {
  return !!move && legal.includes(move.best) && legal.includes(move.played) &&
    typeof move.reason === 'string' && (move.reasonEn === undefined || typeof move.reasonEn === 'string')
}

function validMistake(entry: Mistake) {
  try {
    const game = new Chess(entry.fen)
    if (game.turn() !== entry.color || game.isGameOver()) return false
    const legal = game.moves({ verbose: true }).map(m => m.lan)
    return validMove(entry, legal) && typeof entry.solved === 'boolean' &&
      (entry.game === undefined || typeof entry.game === 'string') &&
      (entry.games === undefined || (!!entry.games && typeof entry.games === 'object' &&
        !Array.isArray(entry.games) && Object.values(entry.games).every(move => validMove(move, legal)))) &&
      (entry.due === undefined || (Number.isSafeInteger(entry.due) && entry.due >= 0 && entry.due <= 8.64e15)) &&
      [entry.wait, entry.streak].every(n => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 3)) &&
      (entry.assisted === undefined || typeof entry.assisted === 'boolean') &&
      Number.isSafeInteger(entry.count) && entry.count > 0 &&
      Number.isSafeInteger(entry.attempts) && entry.attempts >= 0
  } catch {
    return false
  }
}

function validPlan(plan: Plan) {
  return plan && typeof plan.date === 'string' && Array.isArray(plan.keys) &&
    plan.keys.length > 0 && plan.keys.length <= 8 && plan.keys.every(key => typeof key === 'string') &&
    [plan.keys, plan.done, plan.helped].every(list => Array.isArray(list) &&
      new Set(list).size === list.length && list.every(key => plan.keys.includes(key)))
}

export function loadProgress(): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const mistakes: Mistake[] = Array.isArray(data.mistakes) ? data.mistakes.filter(validMistake) : []
    return {
      personal: Array.isArray(data.personal) ? data.personal.filter(validPuzzle)
        : mistakes.map(({ fen, best }) => ({ fen, best, source: 'Fehler', solved: false })),
      daily: validPlan(data.daily) ? data.daily : undefined,
      mistakes,
      completed: drills.filter(d => Array.isArray(data.completed) && data.completed.includes(d.fen)).map(d => d.fen),
      learned: Array.isArray(data.learned) ? data.learned.filter((id: unknown) => typeof id === 'string') : [],
    }
  } catch {
    return { mistakes: [], completed: [], learned: [] }
  }
}

export function saveProgress(progress: Progress) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress))
    return true
  } catch {
    return false
  }
}

export function archive(progress: Progress, review: Review, event: string, game: string): Progress {
  const { played, best, text } = review
  const id = positionKey(played.before)
  const old = progress.mistakes.find(m => positionKey(m.fen) === id)
  if (old?.event === event) return progress
  const games = { ...old?.games }
  if (old?.game && !Object.hasOwn(games, old.game)) {
    games[old.game] = { played: old.played, best: old.best, reason: old.reason, reasonEn: old.reasonEn }
  }
  const move = { played: played.lan, best: best.lan, reason: text, reasonEn: review.textEn }
  const entry: Mistake = {
    ...move, fen: played.before, color: played.color, event,
    games: { ...games, [game]: move }, count: (old?.count ?? 0) + 1,
    // Repeating the mistake in a game reopens the position.
    attempts: old?.attempts ?? 0, solved: false,
  }
  return { ...progress, mistakes: [entry, ...progress.mistakes.filter(m => m !== old)] }
}

export const drills = [
  {
    title: 'Treppenmatt', fen: '8/6k1/R7/1R6/8/8/8/6K1 w - - 0 1',
    goal: 'Matt in 2', tip: 'Ein Turm schneidet dem König den Rückweg ab. Der andere gibt Schach.',
    titleEn: 'Ladder mate', tipEn: 'One rook cuts off the king. The other gives check.',
  },
  {
    title: 'Dame und König', fen: '6k1/8/5K2/8/8/8/8/3Q4 w - - 0 1',
    goal: 'Matt in 2', tip: 'Nimm dem König die Fluchtfelder am Rand. Lass ihm bis zum letzten Schach einen legalen Zug.',
    titleEn: 'Queen and king', tipEn: 'Take away the king’s escape squares along the edge. Leave it a legal move until the final check.',
  },
  {
    title: 'Turm und König', fen: '6k1/8/5K2/8/8/8/8/R7 w - - 0 1',
    goal: 'Matt in 2', tip: 'Sperre eine Fluchtlinie mit dem Turm. Dein König soll dem anderen direkt gegenüberstehen.',
    titleEn: 'Rook and king', tipEn: 'Cut off an escape route with the rook. Place your king directly opposite the other king.',
  },
  {
    title: 'Grundreihenmatt', fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    goal: 'Matt in 1', tip: 'Die eigenen Bauern versperren dem schwarzen König den Weg. Nutze die offene Linie.',
    titleEn: 'Back-rank mate', tipEn: 'The black king’s own pawns block its escape. Use the open line.',
  },
  {
    title: 'Springer-Gabel', fen: '3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1',
    goal: 'Gabel in 1', tip: 'Greife mit deinem Springer gleichzeitig den König und die Dame an.',
    titleEn: 'Knight fork', tipEn: 'Use your knight to attack the king and queen at the same time.',
  },
] as const

export type Drill = typeof drills[number]

// Accept every forced solution, not just one memorized line.
export function checkDrill(drill: Drill, move: Move, second: boolean) {
  const board = new Chess(move.after)
  if (drill.goal === 'Gabel in 1') {
    const queen = board.board().flat().find(p => p?.type === 'q' && p.color === 'b')
    return queen && move.piece === 'n' && board.inCheck() && board.attackers(queen.square, 'w').includes(move.to)
      ? 'solved' : 'wrong'
  }
  if (board.isCheckmate()) return 'solved'
  if (board.isStalemate()) return 'stalemate'
  if (second || drill.goal === 'Matt in 1' || board.isDraw()) return 'wrong'
  const replies = board.moves({ verbose: true })
  for (const reply of replies) {
    const next = new Chess(reply.after)
    if (!next.moves().some(san => san.endsWith('#'))) return 'wrong'
  }
  return replies[0]
}

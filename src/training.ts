import { Chess, type Color, type Move } from 'chess.js'
import type { Review } from './coach'

export interface Mistake {
  fen: string
  color: Color
  played: string
  best: string
  reason: string
  reasonEn?: string
  count: number
  attempts: number
  solved: boolean
  event: string
  // Identifies the game the mistake came from, so the fazit can open just that game.
  game?: string
}

export interface Progress {
  mistakes: Mistake[]
  completed: string[]
  learned: string[]
}

const storageKey = 'zugweise:training:v1'

// Keep side to move, castling and en passant, but ignore the move clocks.
export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
export const mastered = (entry: Mistake) => entry.solved || entry.attempts >= 3

function validMistake(entry: Mistake) {
  try {
    const game = new Chess(entry.fen)
    if (game.turn() !== entry.color || game.isGameOver()) return false
    const legal = game.moves({ verbose: true }).map(m => m.lan)
    return legal.includes(entry.best) && legal.includes(entry.played) &&
      typeof entry.reason === 'string' && typeof entry.solved === 'boolean' &&
      (entry.reasonEn === undefined || typeof entry.reasonEn === 'string') &&
      (entry.game === undefined || typeof entry.game === 'string') &&
      Number.isSafeInteger(entry.count) && entry.count > 0 &&
      Number.isSafeInteger(entry.attempts) && entry.attempts >= 0
  } catch {
    return false
  }
}

export function loadProgress(): Progress {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    return {
      mistakes: Array.isArray(data.mistakes) ? data.mistakes.filter(validMistake) : [],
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

export function archive(progress: Progress, review: Review, event: string, game?: string): Progress {
  const { played, best, text } = review
  const id = positionKey(played.before)
  const old = progress.mistakes.find(m => positionKey(m.fen) === id)
  if (old?.event === event) return progress
  const entry: Mistake = {
    fen: played.before, color: played.color, played: played.lan, best: best.lan,
    reason: text, reasonEn: review.textEn, event, game, count: (old?.count ?? 0) + 1,
    attempts: old?.attempts ?? 0, solved: old?.solved ?? false,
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

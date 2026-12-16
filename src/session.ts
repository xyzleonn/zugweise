import type { Pace } from './daily'
import { Chess, type Color, type Move } from 'chess.js'
import { levels, type Level } from './engine'
import { helpLabels, type BoardHelp } from './beginner'
import type { Review } from './coach'

const key = 'zugweise:session:v1'

// Compact version of a finished coach review, kept so the game summary survives a reload.
export interface MoveNote {
  grade: Review['grade']
  loss: number
  // Player's evaluation after the move. Kept so a won game can ignore moves that
  // never gave the advantage away.
  eval?: number
  san: string
  sanEn?: string
  text: string
  textEn?: string
}

interface Session {
  thinking: boolean
  pace: Pace
  moves: Move[]
  level: Level
  flipped: boolean
  coach: boolean
  color: Color
  choice: Color | 'random'
  event?: string
  game?: string
  help: BoardHelp
  notes: Record<string, MoveNote>
}

const grades: Review['grade'][] = ['Stark', 'Okay', 'Ungenau', 'Fehler']
const validNote = (value: unknown): value is MoveNote => {
  if (!value || typeof value !== 'object') return false
  const note = value as Partial<MoveNote>
  return typeof note.san === 'string' && typeof note.text === 'string' &&
    (note.sanEn === undefined || typeof note.sanEn === 'string') &&
    (note.textEn === undefined || typeof note.textEn === 'string') &&
    typeof note.loss === 'number' && Number.isFinite(note.loss) &&
    (note.eval === undefined || (typeof note.eval === 'number' && Number.isFinite(note.eval))) &&
    grades.includes(note.grade as Review['grade'])
}

export function loadSession(): Session {
  const session: Session = {
    thinking: false, pace: { auto: false, grades: '' }, moves: [], level: 800, flipped: false, coach: true, color: 'w', choice: 'w',
    help: { radar: false, safe: false, intent: false }, notes: {},
  }
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return session
    const saved = JSON.parse(raw)
    session.thinking = saved.thinking === true
    if (typeof saved.pace?.grades === 'string' && /^[+x-]{0,20}$/.test(saved.pace.grades)) {
      session.pace = { auto: saved.pace.auto === true, grades: saved.pace.grades,
        last: typeof saved.pace.last === 'string' ? saved.pace.last : undefined }
    }
    if (levels.includes(saved.level)) session.level = saved.level
    if (typeof saved.flipped === 'boolean') session.flipped = saved.flipped
    if (typeof saved.coach === 'boolean') session.coach = saved.coach
    if (saved.color === 'b') session.color = 'b'
    if (['w', 'b', 'random'].includes(saved.choice)) session.choice = saved.choice
    if (typeof saved.event === 'string') session.event = saved.event
    if (typeof saved.game === 'string' && saved.game) session.game = saved.game
    for (const aid of Object.keys(helpLabels) as (keyof BoardHelp)[]) {
      if (typeof saved.help?.[aid] === 'boolean') session.help[aid] = saved.help[aid]
    }
    if (saved.notes && typeof saved.notes === 'object' && !Array.isArray(saved.notes)) {
      for (const [id, value] of Object.entries(saved.notes).slice(-500)) {
        if (validNote(value)) session.notes[id] = value
      }
    }
    if (!Array.isArray(saved.moves)) return session

    // Replay the whole game to preserve castling, en passant and repetition counts.
    const game = new Chess()
    const moves: Move[] = []
    for (const lan of saved.moves) {
      if (typeof lan !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(lan)
        || game.isGameOver()) return session
      const move = game.move({ from: lan.slice(0, 2), to: lan.slice(2, 4), promotion: lan[4] })
      if (move.lan !== lan) return session
      moves.push(move)
    }
    session.moves = moves
  } catch {
    // Storage can be blocked or the saved game invalid. Keep the valid preferences.
  }
  return session
}

export function saveSession({ moves, ...settings }: Session) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...settings, moves: moves.map(move => move.lan) }))
  } catch {
    // Continue in memory when the browser denies storage or its quota is exhausted.
  }
}

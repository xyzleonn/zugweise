import { Chess, type Color, type Move, type Square } from 'chess.js'
import { englishPieces, notation, pieces, values } from './coach'
import { translate, type Language } from './language'

export const helpLabels = {
  radar: ['Gefahren-Radar', 'Danger radar'],
  safe: ['Sichere Züge', 'Safe moves'],
  intent: ['Gegner-Absicht', 'Opponent threats'],
} as const
export const helpTips = {
  radar: ['Markiert eigene Figuren, die der Gegner mit Materialgewinn schlagen kann.', 'Marks your pieces that the opponent can capture for a material gain.'],
  safe: ['Zeigt beim Auswählen Warnringe auf Feldern, wo die Figur verloren gehen kann.', 'Marks squares where the selected piece could be lost.'],
  intent: ['Erklärt nach jedem Stockfish-Zug, was er angreift oder droht.', 'Explains what Stockfish attacks or threatens after each move.'],
} as const
export type BoardHelp = Record<keyof typeof helpLabels, boolean>

const opposite = (color: Color): Color => color === 'w' ? 'b' : 'w'
const own = { p: 'deinen Bauern', n: 'deinen Springer', b: 'deinen Läufer', r: 'deinen Turm', q: 'deine Dame', k: 'deinen König' }
const freePiece = { p: 'den ungedeckten Bauern', n: 'den ungedeckten Springer', b: 'den ungedeckten Läufer', r: 'den ungedeckten Turm', q: 'die ungedeckte Dame', k: 'den König' }

function cheapestAttacker(game: Chess, square: Square, color: Color) {
  return game.attackers(square, color).reduce((min, from) => {
    const piece = game.get(from)
    // A king cannot win material on a defended square, so it is no cheap attacker.
    return piece && piece.type !== 'k' ? Math.min(min, values[piece.type]) : min
  }, Infinity)
}

// Gefahr heißt: Der Gegner kann die Figur mit Materialgewinn schlagen – ungedeckt
// oder mit einer billigeren Figur, selbst wenn die eigene Figur gedeckt ist.
export function endangered(game: Chess, color: Color) {
  const opponent = opposite(color)
  return game.board().flat().filter(p => {
    if (p?.color !== color || p.type === 'k') return false
    if (!game.isAttacked(p.square, opponent)) return false
    if (!game.isAttacked(p.square, color)) return true
    return cheapestAttacker(game, p.square, opponent) < values[p.type]
  }).map(p => p!.square)
}

function gain(move: Move) {
  return (move.captured ? values[move.captured] : 0) + (move.promotion ? values[move.promotion] - 1 : 0)
}

const maxExchangeDepth = 8
type ExchangeCache = Map<string, number>

// Apply one capture on the same square without generating every legal move. Only the
// piece placement and the side to move matter for the swap list; castling and en
// passant rights play no role in captures on one fixed square.
function afterCapture(game: Chess, from: Square, to: Square, promote: boolean) {
  const board = game.board().map(row => row.slice())
  const row = (square: Square) => 8 - Number(square[1])
  const file = (square: Square) => square.charCodeAt(0) - 97
  const piece = board[row(from)][file(from)]!
  board[row(from)][file(from)] = null
  board[row(to)][file(to)] = promote ? { ...piece, type: 'q' } : piece
  const placement = board.map(line => {
    let out = ''
    let empty = 0
    for (const square of line) {
      if (!square) { empty++; continue }
      if (empty) { out += empty; empty = 0 }
      out += square.color === 'w' ? square.type.toUpperCase() : square.type
    }
    return out + (empty || '')
  }).join('/')
  return new Chess(`${placement} ${game.turn() === 'w' ? 'b' : 'w'} - - 0 1`)
}

// Material the side to move can win by capturing on `square`, with either side allowed
// to decline. Standard swap list: always use the least valuable attacker, then let the
// opponent decide whether recapturing pays off. Pins are ignored on purpose; a depth cap
// and memoization keep even crowded squares fast.
function exchange(game: Chess, square: Square, depth = maxExchangeDepth, cache: ExchangeCache = new Map()): number {
  if (depth <= 0) return 0
  const target = game.get(square)
  if (!target) return 0
  const key = `${game.fen().split(' ').slice(0, 4).join(' ')}|${square}|${depth}`
  const known = cache.get(key)
  if (known !== undefined) return known
  const side = game.turn()
  // A king may only capture if the square is not defended by the other side.
  const defended = game.attackers(square, opposite(side)).length > 0
  let attacker: Square | undefined
  let cheapest = Infinity
  for (const from of game.attackers(square, side)) {
    const piece = game.get(from)
    if (!piece || (piece.type === 'k' && defended)) continue
    if (values[piece.type] < cheapest) { cheapest = values[piece.type]; attacker = from }
  }
  let best = 0
  if (attacker) {
    const piece = game.get(attacker)!
    const promote = piece.type === 'p' && square[1] === (side === 'w' ? '8' : '1')
    const bonus = promote ? values.q - values.p : 0
    const next = afterCapture(game, attacker, square, promote)
    best = Math.max(0, values[target.type] + bonus - exchange(next, square, depth - 1, cache))
  }
  cache.set(key, best)
  return best
}

export function losesMaterial(move: Move) {
  const after = new Chess(move.after)
  if (after.isGameOver()) return false
  const cache: ExchangeCache = new Map()
  if (exchange(after, move.to, maxExchangeDepth, cache) > gain(move)) return true
  // En passant captures the moved pawn on the neighbouring rank, not on its own square.
  return move.isBigPawn() && after.moves({ verbose: true }).some(reply =>
    reply.isEnPassant() && reply.to[0] === move.to[0] &&
    gain(reply) - exchange(new Chess(reply.after), reply.to, maxExchangeDepth, cache) > gain(move))
}

export function freeCapture(game: Chess, minimum = 1) {
  const cache: ExchangeCache = new Map()
  return game.moves({ verbose: true }).filter(m => {
    if (!m.captured || values[m.captured] < minimum) return false
    const enemy = opposite(m.color)
    const target = m.isEnPassant() ? `${m.to[0]}${m.from[1]}` as Square : m.to
    return !game.isAttacked(target, enemy) && !exchange(new Chess(m.after), m.to, maxExchangeDepth, cache)
  }).sort((a, b) => gain(b) - gain(a))[0]
}

export function freeCaptureText(move: Move, language: Language) {
  const square = move.isEnPassant() ? `${move.to[0]}${move.from[1]}` : move.to
  const piece = move.captured ?? 'p'
  return translate(language)(`Mit ${notation(move)} schlägst du ${freePiece[piece]} auf ${square}.`,
    `With ${move.san}, you can capture the undefended ${englishPieces[piece]} on ${square}.`)
}

export function opponentIntent(game: Chess, last: Move, language: Language) {
  const t = translate(language)
  const side = last.color
  const name = side === 'b' ? 'schwarz' : 'weiß'
  if (game.inCheck()) {
    const king = game.findPiece({ type: 'k', color: game.turn() })[0]
    return t(`Achtung: Dein König auf ${king} steht im Schach.`, `Watch out: your king on ${king} is in check.`)
  }

  // Ask what the opponent could do if the player made no move.
  const threat = new Chess(last.after)
  threat.move(null)
  const replies = threat.moves({ verbose: true })
  const mate = replies.find(m => m.san.endsWith('#'))
  if (mate) return t(`Achtung: Auf ${mate.to} droht Schachmatt.`, `Watch out: your opponent threatens checkmate on ${mate.to}.`)

  const before = new Chess(last.before)
  const oldMoves = new Set(before.moves({ verbose: true }).map(m => m.lan))
  const capture = replies.filter(m => m.captured && (m.from === last.to || !oldMoves.has(m.lan)))
    .sort((a,b) => gain(b) - gain(a))[0]
  if (capture?.captured) return t(`Achtung: ${capture.piece === 'q' ? 'Die' : 'Der'} ${name}e ${pieces[capture.piece]} auf ${capture.from} greift ${own[capture.captured]} auf ${capture.to} an.`,
    `Watch out: the ${side === 'b' ? 'black' : 'white'} ${englishPieces[capture.piece]} on ${capture.from} attacks your ${englishPieces[capture.captured]} on ${capture.to}.`)
  const check = replies.find(m => m.san.endsWith('+') && (m.from === last.to || !oldMoves.has(m.lan)))
  return check ? t(`Achtung: Auf ${check.to} droht ein Schachgebot.`, `Watch out: your opponent threatens to give check on ${check.to}.`)
    : t('Kein neuer direkter Angriff – prüfe trotzdem, was sich verändert hat.', 'No new direct threat. Still, look at what changed.')
}

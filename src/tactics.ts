import { Chess, type Move, type Square, type PieceSymbol } from 'chess.js'
import type { LessonTask } from './lessons'

export function forkWinsQueen(move: Move) {
  if (move.piece !== 'n' || !move.san.endsWith('+')) return false
  const board = new Chess(move.after)
  const queen = board.board().flat().find(p => p && p.color !== move.color && p.type === 'q')
  if (!queen || !board.attackers(queen.square, move.color).includes(move.to)) return false
  return board.moves({ verbose: true }).every(reply =>
    new Chess(reply.after).moves({ verbose: true, square: move.to }).some(m => m.captured === 'q'))
}

type Piece = [PieceSymbol, number, number, boolean?]
// Build fresh positions in coordinates relative to the attacking side.
export function generateTask(round: number, random = Math.random): LessonTask {
  const black = round % 2 === 1
  const mirror = random() < .5
  const kind = round % 3
  const pick = (n: number) => Math.floor(random() * n)
  const pieces: Piece[] = []
  if (kind === 0) {
    // The pawns close the eighth rank. The rook can enter on any open file.
    pieces.push(['k', 6, 8, true], ['k', 6, 1], ['r', pick(5), 1 + pick(6)])
    for (const file of [5,6,7]) pieces.push(['p', file, 7, true])
  } else if (kind === 1) {
    const file = 2 + pick(4)
    const rank = 3 + pick(3)
    pieces.push(['k', file-1, rank+2, true], ['q', file+1, rank+2, true],
      ['n', file-1, rank-2], ['k', file === rank ? 1 : 0, 1])
  } else {
    pieces.push(['k', 7, 8, true], ['k', 5, 6], ['q', 6, 1 + pick(5)])
  }
  const board = new Chess()
  board.clear()
  for (const [type,x,y,enemy] of pieces) {
    const square = ('abcdefgh'[mirror ? 7-x : x] + (black ? 9-y : y)) as Square
    board.put({ type, color: black !== !!enemy ? 'b' : 'w' }, square)
  }
  const fen = board.fen().split(' ')[0] + (black ? ' b' : ' w') + ' - - 0 1'
  const fork = kind === 1
  const check = (move: Move) => fork ? forkWinsQueen(move) : move.san.endsWith('#')
  return {
    id: fork ? 'knight-fork' : 'mate', fen,
    title: fork ? 'Springergabel' : 'Matt in einem Zug', titleEn: fork ? 'Knight fork' : 'Mate in one',
    tip: fork ? 'Gib mit dem Springer Schach und greife gleichzeitig die Dame an.' : 'Setze matt. Welche Fluchtfelder sind bereits versperrt?',
    tipEn: fork ? 'Give check with your knight while attacking the queen.' : 'Deliver mate. Which escape squares are already blocked?',
    success: fork ? 'Der König muss ausweichen. Danach kannst du die Dame schlagen.' : kind === 0
      ? 'Die eigenen Bauern versperren dem König den Ausweg.' : 'Dein König deckt die Dame. Der andere König kann sie nicht schlagen.',
    successEn: fork ? 'The king must move. Next you can take the queen.' : kind === 0
      ? 'The king’s own pawns block its escape.' : 'Your king protects the queen, so the other king cannot capture it.',
    check: move => check(move) ? 'solved' : 'wrong',
  }
}

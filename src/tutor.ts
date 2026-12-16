import { Chess, type Move } from 'chess.js'
import { englishPieces, notation, pieces, values } from './coach'
import type { Evaluation } from './engine'
import type { Mistake } from './training'

type Pair = [string, string]
export const themes = {
  mate: ['Mattchance', 'Mating chance'],
  fork: ['Gabel', 'Fork'],
  check: ['Schachgebot', 'Check'],
  capture: ['Schlagchance', 'Capture'],
  protect: ['Figur in Gefahr', 'Piece in danger'],
  king: ['Königssicherheit', 'King safety'],
  promotion: ['Umwandlung', 'Promotion'],
  position: ['Figur verbessern', 'Piece placement'],
} as const

export function theme(move: Move) {
  if (move.san.endsWith('#')) return 'mate'
  if (move.promotion) return 'promotion'
  const before = new Chess(move.before)
  if (before.inCheck() || move.isKingsideCastle() || move.isQueensideCastle()) return 'king'
  const after = new Chess(move.after)
  const targets = after.board().flat().filter(p => p && p.color !== move.color &&
    (p.type === 'k' || values[p.type] >= 3) && after.attackers(p.square, move.color).includes(move.to))
  if (targets.length >= 2) return 'fork'
  if (move.captured) return 'capture'
  if (after.inCheck()) return 'check'
  if (before.isAttacked(move.from, after.turn()) && !after.isAttacked(move.to, after.turn())) return 'protect'
  return 'position'
}

export function solution(task: Pick<Mistake, 'fen' | 'best'>) {
  return new Chess(task.fen).move(task.best)
}

export function category(task: Mistake) {
  return themes[theme(solution(task))]
}

// Keep the full instruction available as a second hint in guided lessons.
export const prompts: Record<string, Pair> = {
  center: ['Besetze das Zentrum mit einem Bauern.', 'Occupy the center with a pawn.'],
  castle: ['Bringe deinen König mit der kurzen Rochade in Sicherheit.', 'Castle kingside to protect your king.'],
  loose: ['Welche gegnerische Figur kannst du gefahrlos schlagen?', 'Which enemy piece can you take safely?'],
  protect: ['Decke den bedrohten Springer mit einem Bauern.', 'Defend the threatened knight with a pawn.'],
  escape: ['Rette den Springer, indem du ihn auf ein sicheres Feld ziehst.', 'Move the knight to safety.'],
  'pawn-fork': ['Greife beide Türme mit einem einzigen Zug an.', 'Attack both rooks in a single move.'],
  'win-queen': ['Der König ist ausgewichen. Wie gewinnst du jetzt Material?', 'The king moved away. How can you win material now?'],
}

export function clue(move: Move, level: number): Pair {
  if (level >= 4) return [`Spiele ${notation(move)} von ${move.from} nach ${move.to}.`, `Play ${move.san} from ${move.from} to ${move.to}.`]
  if (level === 3) return [`Prüfe die Figur auf ${move.from} (${pieces[move.piece]}).`, `Look at the ${englishPieces[move.piece]} on ${move.from}.`]
  const first = level === 1
  switch (theme(move)) {
    case 'mate': return first ? ['Welche Fluchtfelder bleiben dem König?', 'Which escape squares does the king have?']
      : ['Suche ein Schach, das sich weder blocken noch abwehren lässt.', 'Find a check that cannot be blocked, escaped or captured.']
    case 'fork': return first ? ['Welche zwei Ziele sind wertvoll?', 'Which two targets are valuable?']
      : ['Greife beide Ziele mit derselben Figur an.', 'Attack both targets with one piece.']
    case 'capture': return first ? ['Welche gegnerischen Figuren kannst du schlagen?', 'Which enemy pieces can you capture?']
      : [`Prüfe den Schlag auf ${move.to}. Wer kann zurückschlagen?`, `Consider a capture on ${move.to}. Who can recapture?`]
    case 'check': return first ? ['Wie kannst du eine Antwort erzwingen?', 'How can you force a reply?']
      : ['Prüfe alle Schachgebote.', 'Consider every check.']
    case 'king': return first ? ['Wie sicher steht dein König?', 'How safe is your king?']
      : new Chess(move.before).inCheck() ? ['Prüfe Wegziehen, Blocken und Schlagen.', 'Consider moving, blocking and capturing.']
        : ['Prüfe die Rochade.', 'Consider castling.']
    case 'promotion': return first ? ['Welcher Bauer ist fast am Ziel?', 'Which pawn is close to promotion?']
      : ['Vergleiche die möglichen Umwandlungen.', 'Compare the promotion choices.']
    case 'protect': return first ? ['Was greift der Gegner an?', 'What is under attack?']
      : ['Suche ein sicheres Feld für die bedrohte Figur.', 'Find a safe square for the threatened piece.']
    case 'position': return first ? ['Welche Figur könnte mehr leisten?', 'Which piece could do more?']
      : [`Welche Figur kann das Feld ${move.to} erreichen?`, `Which piece can reach ${move.to}?`]
  }
}

// Both searches start at the same root and restrict Stockfish to one candidate.
export function equivalent(reference: Evaluation, candidate: Evaluation) {
  if (reference.mate !== undefined || candidate.mate !== undefined) {
    if (candidate.mate === undefined) return reference.mate! < 0
    if (reference.mate === undefined) return candidate.mate > 0
    return Math.sign(candidate.mate) === Math.sign(reference.mate)
      ? candidate.mate <= reference.mate : candidate.mate > 0
  }
  return candidate.cp >= reference.cp - 20
}

export function explainAttempt(move: Move, id?: string, reply?: string): Pair {
  const board = new Chess(move.after)
  const line = board.moves({ verbose: true }).find(m => m.lan === reply)
  function reason(): Pair {
    if (board.isStalemate()) return ['Patt! Der König hat keinen Zug, steht aber nicht im Schach.', 'Stalemate! The king has no legal move and is not in check.']
    if (line?.san.endsWith('#')) return [`Mit ${notation(line)} setzt dich der Gegner matt.`, `${line.san} delivers mate against you.`]
    if (line?.captured) return [`Mit ${notation(line)} schlägt der Gegner auf ${line.to} (${pieces[line.captured]}). Prüfe, ob du zurückschlagen kannst.`,
      `After ${line.san} your ${englishPieces[line.captured]} is captured. Can you recapture?`]
    if (line) return [`Prüfe die Antwort ${notation(line)}. Was droht danach?`, `Consider the reply ${line.san}. What does it threaten?`]
    if (id?.startsWith('pin-')) return ['Suche die Linie zwischen König und Springer. Ein gefesselter Springer darf sie nicht verlassen.', 'Find the line between king and knight. A pinned knight cannot leave it.']
    if (id?.startsWith('skewer')) return ['Die angreifende Figur, der König und die Dame müssen auf einer Linie stehen.', 'The attacking piece, king and queen must line up.']
    switch (id) {
      case 'discovery': return ['Ziehe den Läufer so, dass er die Dame auf d3 angreift und die a-Linie räumt.', 'Move the bishop to attack d3 and clear the a-file.']
      case 'opposition': return ['Zwischen den Königen soll nur e6 frei bleiben.', 'Only e6 should separate the kings.']
      case 'square': return ['Das Quadrat des Bauern reicht bis zur d-Linie und von Reihe 5 bis 8.', 'The pawn’s square extends to the d-file, from rank 5 to rank 8.']
      case 'race': return ['Wandle den Bauern auf a1 in eine Dame um.', 'Promote the pawn on a1 to a queen.']
      case 'center':
        if (move.lan === 'g1f3' || move.lan === 'b1c3') return ['Das ist ein guter Entwicklungszug. Hier soll ein Bauer selbst im Zentrum stehen.',
          'That develops a knight well. Here a pawn should occupy the center itself.']
        return ['Hier geht es darum, mit einem Bauern d4 oder e4 zu besetzen.', 'The goal here is to occupy d4 or e4 with a pawn.']
      case 'develop': return ['Entwickle einen Springer so, dass er ein Feld im Zentrum kontrolliert.', 'Develop a knight so that it controls a central square.']
      case 'castle': return ['Bei der kurzen Rochade zieht der König zwei Felder zum Turm auf h1.', 'To castle short, move the king two squares toward the rook on h1.']
      case 'protect': return ['Der Springer auf d4 braucht Deckung durch einen Bauern. Bauern decken diagonal.', 'The knight on d4 needs pawn support. Pawns defend diagonally.']
      case 'escape': return ['Der Springer auf d4 steht in der Turmlinie. Ziehe ihn aus der Linie.', 'Move the knight on d4 out of the rook’s line.']
      case 'pawn-fork': case 'knight-fork': return ['Für eine Gabel muss dieselbe Figur beide Ziele gleichzeitig angreifen.', 'For a fork, one piece must attack both targets at once.']
      case 'promotion': return ['Das ist eine legale Wahl. Hier übst du die Umwandlung zur Dame.', 'That is legal. This exercise asks for a queen.']
      case 'en-passant': return ['Der Doppelschritt erlaubt nur jetzt einen diagonalen Schlag auf das übersprungene Feld.', 'Only now can you capture diagonally on the square the pawn skipped.']
      case 'give-check': return ['Der König steht noch nicht im Schach. Suche eine offene Reihe oder Linie zum König.', 'The king is not in check yet. Find an open rank or file to the king.']
      case 'pawn': case 'rook': case 'bishop': case 'knight': case 'queen': case 'loose': case 'win-queen':
        return ['Die gegnerische Figur bleibt stehen. Ziehe direkt auf ihr Feld, um sie zu schlagen.', 'The target is still there. Land on its square to capture it.']
    }
    if (id === 'mate-two') {
      const defense = board.moves({ verbose: true }).find(m => !new Chess(m.after).moves().some(san => san.endsWith('#')))
      if (defense) return [`Nach ${notation(defense)} hast du kein Matt in einem Zug. Welche Fluchtfelder kannst du vorher sperren?`,
        `After ${defense.san} you have no mate in one. Which escape squares can you cut off first?`]
    }
    if (id && !board.inCheck()) return ['Der König steht noch nicht im Schach. Prüfe zuerst die Schachgebote.',
      'The king is not in check yet. Look for checks first.']
    const escape = board.moves({ verbose: true }).find(m => m.piece === 'k')
    if (escape && board.inCheck()) return [`Der König entkommt mit ${notation(escape)}. Decke auch dieses Fluchtfeld.`, `The king escapes with ${escape.san}. Cover that square too.`]
    return ['Prüfe, welche Antworten dem Gegner bleiben.', 'Check which replies your opponent still has.']
  }
  const [de, en] = reason()
  return [`${notation(move)} · ${de}`, `${move.san} · ${en}`]
}

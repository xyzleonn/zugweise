import { Chess, type Move, type Square } from 'chess.js'
import type { Evaluation } from './engine'

export const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
export const pieces = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' }
const own = { p: 'deinen Bauern', n: 'deinen Springer', b: 'deinen Läufer', r: 'deinen Turm', q: 'deine Dame', k: 'deinen König' }
const center: Square[] = ['d4', 'e4', 'd5', 'e5']

export function notation(move: Move) {
  return move.san.replace(/[NBRQK]/g, c => ({ N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' })[c]!)
}

export interface Review {
  played: Move
  best: Move
  grade: 'Stark' | 'Okay' | 'Ungenau' | 'Fehler'
  loss: number
  // Evaluation after the move from the player's point of view (centipawns).
  eval: number
  text: string
  retry: boolean
}

export function assess(played: Move, before: Evaluation, after: Evaluation): Review {
  const position = new Chess(played.before)
  const best = position.moves({ verbose: true }).find(m => m.lan === before.move) ?? played
  // Both UCI scores are relative to the side to move. After the move this is the opponent.
  const loss = played.lan === best.lan ? 0 : Math.max(0, before.cp + after.cp)
  const evaluation = -after.cp
  const grade = loss <= 20 ? 'Stark' : loss <= 60 ? 'Okay' : loss <= 150 ? 'Ungenau' : 'Fehler'
  const retry = loss > 60
  const board = new Chess(played.after)
  const replies = board.moves({ verbose: true })
  const reply = replies.find(m => m.lan === after.pv?.[0]) ?? replies.find(m => m.lan === after.move)
  const { piece, from, to, color } = played
  const opponent = board.turn()
  const gained = center.filter(s => board.attackers(s, color).includes(to) && !position.attackers(s, color).includes(from))
  const lost = center.filter(s => position.isAttacked(s, color) && !board.isAttacked(s, color))

  function explain() {
    if (board.isCheckmate()) return 'Der König hat kein Fluchtfeld. Dein Gegner kann das Schach weder blockieren noch die angreifende Figur schlagen.'
    if (after.mate && after.mate < 0) return `Du erzwingst ein Matt in ${-after.mate} ${after.mate === -1 ? 'Zug' : 'Zügen'}. Dein Gegner kann es nicht mehr verhindern.`
    if (retry) {
      if (!reply) return 'Du hast ein Remis zugelassen, obwohl du im Vorteil warst.'
      const move = notation(reply)
      const check = reply.san.endsWith('+')
      const square = reply.isEnPassant() ? reply.to[0] + reply.from[1] : reply.to
      const capture = reply.captured ? `Mit ${move} schlägt dein Gegner ${own[reply.captured]} auf ${square}` : ''
      if (reply.san.endsWith('#')) return capture
        ? `${capture} und setzt dich sofort matt.`
        : `Mit ${move} kann dich dein Gegner sofort mattsetzen. Dein König hat kein Fluchtfeld mehr.`
      const consequence = capture ? `${capture}${check ? ' und gibt Schach' : ''}.`
        : check ? `Mit ${move} gibt dein Gegner Schach.` : `Dein Gegner kann mit ${move} antworten.`
      if (after.mate && after.mate > 0) return `${consequence} Damit erzwingt dein Gegner Matt in ${after.mate} Zügen.`
      if (before.mate && before.mate > 0) return before.mate === 1
        ? `Du hast ein Matt in einem Zug übersehen. ${consequence}`
        : `Du hast eine erzwungene Mattfolge verpasst. ${consequence}`
      if (reply.captured && !board.isAttacked(reply.to, color) && !reply.isEnPassant())
        return `${consequence} Keine deiner Figuren deckt dieses Feld.`
      if (reply.captured && reply.piece !== 'k' && values[reply.captured] > values[reply.piece])
        return `${consequence} Die angreifende Figur ist weniger wert als deine.`
      if (check) return `${consequence} Du musst jetzt zuerst deinen König schützen.`
      if (reply.captured) return `${consequence} Rechne den Tausch bis zum letzten Schlag durch.`
      if (best.captured && !played.captured) return `Du hast eine günstige Schlagmöglichkeit verpasst. ${consequence}`
      if (lost.length) return `Du kontrollierst ${lost.join(' und ')} nicht mehr. ${consequence}`
      if (best.isKingsideCastle() || best.isQueensideCastle()) return `Dein König bleibt in der Mitte angreifbar. ${consequence}`
      const next = new Chess(reply.after)
      const attack = next.board().flat().find(p => p?.color === color && values[p.type] >= 3 &&
        next.attackers(p.square, opponent).includes(reply.to))
      if (attack) return `Mit ${notation(reply)} kann dein Gegner ${own[attack.type]} auf ${attack.square} angreifen.`
      const targets = center.filter(s => next.attackers(s, opponent).includes(reply.to))
      if (targets.length) return `Mit ${notation(reply)} kann dein Gegner Druck auf ${targets.join(' und ')} ausüben. Achte auf die Kontrolle des Zentrums.`
      return `Dein Gegner kann mit ${notation(reply)} seine Stellung verbessern. Welche Felder kontrolliert die Figur auf ${reply.to} dann?`
    }
    if (!reply) return before.cp < -60 ? 'Du rettest dich aus einer schlechteren Stellung ins Remis.' : 'Du sicherst dir mit diesem Zug ein Remis.'
    if (!position.inCheck() && !after.mate) {
      // Identify an immediate mate threat by giving the opponent the move on the old board.
      const threat = new Chess(played.before)
      threat.move(null)
      const mate = threat.moves({ verbose: true }).find(m => m.san.endsWith('#'))
      if (mate) return `Auf ${mate.to} drohte dir ein Matt in einem Zug. Mit ${notation(played)} wehrst du diese Gefahr ab.`
    }
    if (played.promotion) return `Dein Bauer erreicht die letzte Reihe. Durch die Umwandlung gewinnst du ${values[played.promotion] - 1} Materialpunkte.`
    if (played.isKingsideCastle() || played.isQueensideCastle()) return 'Mit der Rochade bringst du deinen König aus der Mitte und aktivierst den Turm.'
    if (position.inCheck()) return piece === 'k' ? `Auf ${to} entkommt dein König dem Schach.` : played.captured
      ? 'Du schlägst die angreifende Figur und befreist deinen König aus dem Schach.'
      : `Auf ${to} blockierst du den Angriff auf deinen König.`
    if (played.captured) {
      if (reply.to === to && reply.captured) return `Du tauschst auf ${to}. Auch nach dem Zurückschlagen ist die Stellung ähnlich gut wie nach dem besten Zug.`
      if (!board.isAttacked(to, opponent)) return `Du schlägst auf ${to}. Dort kann dein Gegner nicht sofort zurückschlagen.`
      return `Du schlägst auf ${to}. Für deinen Gegner ist ${notation(reply)} jetzt besser als direktes Zurückschlagen.`
    }
    if (played.san.endsWith('+')) return 'Du gibst Schach. Dein Gegner muss den Angriff auf seinen König sofort abwehren.'
    if (piece === 'p' && center.includes(to)) return `Dein Bauer besetzt ${to} und nimmt deinem Gegner Platz im Zentrum.`
    if (gained.length) return `Von ${to} aus kontrollierst du jetzt ${gained.join(' und ')}. Das schränkt die gegnerischen Züge im Zentrum ein.`
    if ('nb'.includes(piece) && from.endsWith(color === 'w' ? '1' : '8')) return `Du entwickelst ${own[piece]}. Von ${to} aus kann die Figur ins Spiel eingreifen.`
    if (position.isAttacked(from, opponent) && !board.isAttacked(to, opponent)) return `Du ziehst ${own[piece]} aus dem Angriff. Auf ${to} ist die Figur nicht bedroht.`
    if (board.isAttacked(to, color)) return `Auf ${to} ist deine Figur durch eine andere Figur gedeckt.`
    if (board.isAttacked(to, opponent)) return `Deine Figur auf ${to} ist angegriffen. Trotzdem ist die Stellung nach ${notation(played)} fast so gut wie nach dem besten Zug.`
    return `Auf ${to} ist deine Figur nicht direkt angegriffen. Du erreichst eine ähnlich gute Stellung wie mit dem besten Zug.`
  }
  return { played, best, grade, loss, eval: evaluation, retry, text: explain() }
}

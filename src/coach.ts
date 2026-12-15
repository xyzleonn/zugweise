import { Chess, type Move, type Square } from 'chess.js'
import type { Evaluation } from './engine'
import { translate, type Language } from './language'

export const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
export const pieces = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' }
const own = { p: 'deinen Bauern', n: 'deinen Springer', b: 'deinen Läufer', r: 'deinen Turm', q: 'deine Dame', k: 'deinen König' }
export const englishPieces = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const englishGrades = { Stark: 'Strong', Okay: 'Okay', Ungenau: 'Inaccuracy', Fehler: 'Mistake' }
export const gradeLabel = (grade: Review['grade'], language: Language) =>
  language === 'en' ? englishGrades[grade] : grade
const center: Square[] = ['d4', 'e4', 'd5', 'e5']

export function notation(move: Move, language: Language = 'de') {
  return language === 'en' ? move.san : move.san.replace(/[NBRQK]/g, c => ({ N: 'S', B: 'L', R: 'T', Q: 'D', K: 'K' })[c]!)
}

export interface Review {
  played: Move
  best: Move
  grade: 'Stark' | 'Okay' | 'Ungenau' | 'Fehler'
  loss: number
  // Evaluation after the move from the player's point of view (centipawns).
  eval: number
  text: string
  textEn: string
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

  function explain(language: Language) {
    const t = translate(language)
    if (board.isCheckmate()) return t('Der König hat kein Fluchtfeld. Dein Gegner kann das Schach weder blockieren noch die angreifende Figur schlagen.',
      'The king has no escape. Your opponent cannot block the check or capture the attacking piece.')
    if (after.mate && after.mate < 0) return t(`Du erzwingst ein Matt in ${-after.mate} ${after.mate === -1 ? 'Zug' : 'Zügen'}. Dein Gegner kann es nicht mehr verhindern.`,
      `You force mate in ${-after.mate}. Your opponent cannot prevent it.`)
    if (retry) {
      if (!reply) return t('Du hast ein Remis zugelassen, obwohl du im Vorteil warst.', 'You allowed a draw from a better position.')
      const move = notation(reply, language)
      const check = reply.san.endsWith('+')
      const square = reply.isEnPassant() ? reply.to[0] + reply.from[1] : reply.to
      const capture = reply.captured ? t(`Mit ${move} schlägt dein Gegner ${own[reply.captured]} auf ${square}`,
        `With ${move}, your opponent captures your ${englishPieces[reply.captured]} on ${square}`) : ''
      if (reply.san.endsWith('#')) return capture
        ? `${capture}${t(' und setzt dich sofort matt.', ' and delivers checkmate.')}`
        : t(`Mit ${move} kann dich dein Gegner sofort mattsetzen. Dein König hat kein Fluchtfeld mehr.`,
          `Your opponent can checkmate you immediately with ${move}.`)
      const consequence = capture ? `${capture}${check ? t(' und gibt Schach', ' with check') : ''}.`
        : check ? t(`Mit ${move} gibt dein Gegner Schach.`, `Your opponent gives check with ${move}.`)
          : t(`Dein Gegner kann mit ${move} antworten.`, `Your opponent can reply with ${move}.`)
      if (after.mate && after.mate > 0) return `${consequence} ${t(`Damit erzwingt dein Gegner Matt in ${after.mate} ${after.mate === 1 ? 'Zug' : 'Zügen'}.`, `Your opponent now forces mate in ${after.mate}.`)}`
      if (before.mate && before.mate > 0) return before.mate === 1
        ? `${t('Du hast ein Matt in einem Zug übersehen.', 'You missed a mate in one.')} ${consequence}`
        : `${t('Du hast eine erzwungene Mattfolge verpasst.', 'You missed a forced checkmate.')} ${consequence}`
      if (reply.captured && !board.isAttacked(reply.to, color) && !reply.isEnPassant())
        return `${consequence} ${t('Keine deiner Figuren deckt dieses Feld.', 'None of your pieces defends that square.')}`
      if (reply.captured && reply.piece !== 'k' && values[reply.captured] > values[reply.piece])
        return `${consequence} ${t('Die angreifende Figur ist weniger wert als deine.', 'The attacking piece is worth less than yours.')}`
      if (check) return `${consequence} ${t('Du musst jetzt zuerst deinen König schützen.', 'Your first priority is to protect your king.')}`
      if (reply.captured) return `${consequence} ${t('Rechne den Tausch bis zum letzten Schlag durch.', 'Calculate the exchange through to the last capture.')}`
      if (best.captured && !played.captured) return `${t('Du hast eine günstige Schlagmöglichkeit verpasst.', 'You missed a favorable capture.')} ${consequence}`
      if (lost.length) return `${t(`Du kontrollierst ${lost.join(' und ')} nicht mehr.`, `You no longer control ${lost.join(' and ')}.`)} ${consequence}`
      if (best.isKingsideCastle() || best.isQueensideCastle()) return `${t('Dein König bleibt in der Mitte angreifbar.', 'Your king remains exposed in the center.')} ${consequence}`
      const next = new Chess(reply.after)
      const attack = next.board().flat().find(p => p?.color === color && values[p.type] >= 3 &&
        next.attackers(p.square, opponent).includes(reply.to))
      if (attack) return t(`Mit ${move} kann dein Gegner ${own[attack.type]} auf ${attack.square} angreifen.`,
        `With ${move}, your opponent can attack your ${englishPieces[attack.type]} on ${attack.square}.`)
      const targets = center.filter(s => next.attackers(s, opponent).includes(reply.to))
      if (targets.length) return t(`Mit ${move} kann dein Gegner Druck auf ${targets.join(' und ')} ausüben. Achte auf die Kontrolle des Zentrums.`,
        `With ${move}, your opponent can put pressure on ${targets.join(' and ')}. Pay attention to who controls the center.`)
      return t(`Dein Gegner kann mit ${move} seine Stellung verbessern. Welche Felder kontrolliert die Figur auf ${reply.to} dann?`,
        `Your opponent can improve their position with ${move}. Which squares does the piece control from ${reply.to}?`)
    }
    if (!reply) return before.cp < -60 ? t('Du rettest dich aus einer schlechteren Stellung ins Remis.', 'You salvage a draw from a worse position.')
      : t('Du sicherst dir mit diesem Zug ein Remis.', 'This move secures a draw.')
    if (!position.inCheck() && !after.mate) {
      // Identify an immediate mate threat by giving the opponent the move on the old board.
      const threat = new Chess(played.before)
      threat.move(null)
      const mate = threat.moves({ verbose: true }).find(m => m.san.endsWith('#'))
      if (mate) return t(`Auf ${mate.to} drohte dir ein Matt in einem Zug. Mit ${notation(played, language)} wehrst du diese Gefahr ab.`,
        `Your opponent threatened mate in one on ${mate.to}. ${notation(played, language)} stops it.`)
    }
    if (played.promotion) return t(`Dein Bauer erreicht die letzte Reihe. Durch die Umwandlung gewinnst du ${values[played.promotion] - 1} Materialpunkte.`,
      `Your pawn reaches the last rank. Promoting it gains ${values[played.promotion] - 1} points of material.`)
    if (played.isKingsideCastle() || played.isQueensideCastle()) return t('Mit der Rochade bringst du deinen König aus der Mitte und aktivierst den Turm.',
      'Castling moves your king out of the center and brings your rook into play.')
    if (position.inCheck()) return piece === 'k' ? t(`Auf ${to} entkommt dein König dem Schach.`, `Your king escapes check on ${to}.`) : played.captured
      ? t('Du schlägst die angreifende Figur und befreist deinen König aus dem Schach.', 'You capture the attacking piece and get your king out of check.')
      : t(`Auf ${to} blockierst du den Angriff auf deinen König.`, `You block the attack on your king with a move to ${to}.`)
    if (played.captured) {
      if (reply.to === to && reply.captured) return t(`Du tauschst auf ${to}. Auch nach dem Zurückschlagen ist die Stellung ähnlich gut wie nach dem besten Zug.`,
        `You trade on ${to}. Even after the recapture, the position is almost as good as after the best move.`)
      if (!board.isAttacked(to, opponent)) return t(`Du schlägst auf ${to}. Dort kann dein Gegner nicht sofort zurückschlagen.`,
        `You capture on ${to}. Your opponent cannot recapture immediately.`)
      return t(`Du schlägst auf ${to}. Für deinen Gegner ist ${notation(reply, language)} jetzt besser als direktes Zurückschlagen.`,
        `You capture on ${to}. Your opponent is better off playing ${notation(reply, language)} than recapturing immediately.`)
    }
    if (played.san.endsWith('+')) return t('Du gibst Schach. Dein Gegner muss den Angriff auf seinen König sofort abwehren.', 'You give check. Your opponent must respond to the threat to their king.')
    if (piece === 'p' && center.includes(to)) return t(`Dein Bauer besetzt ${to} und nimmt deinem Gegner Platz im Zentrum.`, `Your pawn occupies ${to} and takes space away from your opponent in the center.`)
    if (gained.length) return t(`Von ${to} aus kontrollierst du jetzt ${gained.join(' und ')}. Das schränkt die gegnerischen Züge im Zentrum ein.`,
      `From ${to} you now control ${gained.join(' and ')}, limiting your opponent's options in the center.`)
    if ('nb'.includes(piece) && from.endsWith(color === 'w' ? '1' : '8')) return t(`Du entwickelst ${own[piece]}. Von ${to} aus kann die Figur ins Spiel eingreifen.`,
      `You develop your ${englishPieces[piece]}. It can influence the game from ${to}.`)
    if (position.isAttacked(from, opponent) && !board.isAttacked(to, opponent)) return t(`Du ziehst ${own[piece]} aus dem Angriff. Auf ${to} ist die Figur nicht bedroht.`,
      `You move your ${englishPieces[piece]} out of danger. It is not under attack on ${to}.`)
    if (board.isAttacked(to, color)) return t(`Auf ${to} ist deine Figur durch eine andere Figur gedeckt.`, `Another of your pieces defends yours on ${to}.`)
    if (board.isAttacked(to, opponent)) return t(`Deine Figur auf ${to} ist angegriffen. Trotzdem ist die Stellung nach ${notation(played, language)} fast so gut wie nach dem besten Zug.`,
      `Your piece on ${to} is under attack, but ${notation(played, language)} leaves you in almost as good a position as the best move.`)
    return t(`Auf ${to} ist deine Figur nicht direkt angegriffen. Du erreichst eine ähnlich gute Stellung wie mit dem besten Zug.`,
      `Your piece is not directly attacked on ${to}. The position is nearly as good as after the best move.`)
  }
  return { played, best, grade, loss, eval: evaluation, retry, text: explain('de'), textEn: explain('en') }
}

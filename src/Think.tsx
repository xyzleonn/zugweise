import { useState } from 'react'
import type { Chess, Move } from 'chess.js'
import { englishPieces, pieces } from './coach'
import { useLanguage } from './language'

// Ask about geometry, not a material win. A defended square still counts.
function question(board: Chess, last: Move) {
  const own = board.board().flat().filter(p => p !== null && p.color !== last.color)
  const targets = own.filter(p => p && board.attackers(p.square, last.color).includes(last.to))
  const decoys = own.filter(p => !targets.includes(p))
  const options = [...targets.slice(0, 1), ...decoys.slice(0, targets.length ? 2 : 3)]
    .flatMap(p => p ? [p.square] : []).sort()
  return { options, targets: targets.flatMap(p => p ? [p.square] : []) }
}

export default function Think({ board, last, resume }: { board: Chess, last: Move, resume: () => void }) {
  const { t } = useLanguage()
  const [picked, pick] = useState<string>()
  const { targets, options } = question(board, last)
  const correct = picked && (targets.length ? targets.some(square => square === picked) : picked === '-')
  return <div className="think">
    <p>{t(`Welche deiner Figuren greift die Figur auf ${last.to} direkt an?`,
      `Which of your pieces does the piece on ${last.to} attack directly?`)}</p>
    {!picked ? <div className="line">
      {options.map(square => {
        const piece = board.get(square)!.type
        return <button key={square} onClick={() => pick(square)}>{t(pieces[piece], englishPieces[piece])} {square}</button>
      })}
      <button onClick={() => pick('-')}>{t('Keine', 'None')}</button>
    </div> : <p aria-live="polite"><strong>{correct ? t('Richtig. ', 'Correct. ') : t('Schau noch einmal. ', 'Look again. ')}</strong>
      {targets.length ? t(`Von ${last.to} aus angegriffen: ${targets.join(', ')}. Prüfe, ob die Deckung reicht.`,
        `Attacked from ${last.to}: ${targets.join(', ')}. Check the defenders.`)
        : t('Diese Figur greift keine deiner Figuren direkt an. Prüfe auch offene Linien.', 'No direct attack by this piece. Check for newly opened lines too.')}</p>}
    <button className="hint-step" onClick={resume}>{picked ? t('Jetzt ziehen', 'Make a move') : t('Überspringen', 'Skip')}</button>
  </div>
}

import { useEffect, useMemo, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import { ArrowLeft, ChevronLeft, ChevronRight, GitBranch, ListOrdered, Bookmark, Undo2 } from 'lucide-react'
import Board, { Promotion } from './Board'
import type { MoveNote } from './session'
import { gradeLabel, notation } from './coach'
import type { createEngine, Evaluation } from './engine'
import { useLanguage } from './language'
import { positionKey, type Personal } from './training'

interface Props {
  moves: Move[]
  notes: (MoveNote | undefined)[]
  start: number
  flipped: boolean
  engine?: ReturnType<typeof createEngine>
  failed: boolean
  saved: Personal[]
  save: (task: Personal) => void
  close: () => void
}

function preview(fen: string, pv: string[]) {
  const chess = new Chess(fen)
  const line: Move[] = []
  for (const lan of pv.slice(0, 6)) {
    if (chess.isGameOver()) break
    const move = chess.moves({ verbose: true }).find(m => m.lan === lan)
    if (!move) break
    line.push(chess.move(move))
  }
  return line
}

export default function Analysis({ moves, notes, start, engine, failed, flipped, close, save, saved }: Props) {
  const { t, language } = useLanguage()
  const [ply, setPly] = useState(start)
  const [branch, setBranch] = useState<Move[]>([])
  const [promotion, promote] = useState<Move[]>([])
  const [result, setResult] = useState<{ path: string, evaluation: Evaluation }>()
  const sequence = useMemo(() => [...moves.slice(0, ply), ...branch], [moves, ply, branch])
  const chess = useMemo(() => {
    const board = new Chess()
    for (const move of sequence) board.move(move)
    return board
  }, [sequence])
  const path = sequence.map(move => move.lan).join(' ')
  const over = chess.isGameOver()
  const fen = chess.fen()
  const evaluation = result?.path === path ? result.evaluation : undefined
  useEffect(() => {
    if (!engine || over) return
    return engine.search({ moves: path ? path.split(' ') : [], done: evaluation => setResult({ path, evaluation }) })
  }, [engine, path, over])
  const line = useMemo(() => preview(fen, evaluation?.pv ?? []), [fen, evaluation])
  const score = evaluation && (chess.turn() === 'w' ? 1 : -1) * (evaluation.mate ?? evaluation.cp / 100)
  const already = saved.some(task => positionKey(task.fen) === positionKey(fen))
  function jump(index: number) {
    setPly(index)
    setBranch([])
  }
  function play(options: Move[]) {
    if (options.length > 1) return promote(options)
    promote([])
    if (options[0]) setBranch(prev => [...prev, options[0]])
  }
  const note = notes[ply]
  const critical = notes.flatMap((note, i) => note && (note.grade === 'Fehler' || note.grade === 'Ungenau') ? [i] : [])
  const format = (move: Move) => notation(move, language)
  return <main className="analysis">
    <section className="game">
      <div className="player"><span className="avatar"><GitBranch /></span>{t('Partieanalyse', 'Game analysis')}
        <span className="sub">{chess.turn() === 'w' ? t('Weiß', 'White') : t('Schwarz', 'Black')}</span>
      </div>
      <Board game={chess} color={chess.turn()} flipped={flipped} last={sequence.at(-1)} play={play}/>
      <div className="replay">
        <button disabled={!ply} onClick={() => jump(ply-1)}><ChevronLeft />{t('Zurück', 'Back')}</button>
        <button onClick={() => jump(ply)} disabled={!branch.length}>{branch.length ? t('Zur Hauptlinie', 'Main line') : `${ply} / ${moves.length}`}</button>
        <button disabled={ply === moves.length} onClick={() => jump(ply+1)}>{t('Vor', 'Forward')}<ChevronRight /></button>
      </div>
    </section>
    <aside>
      <section className="card coach">
        <h2>Stockfish <small aria-live="polite">{over ? chess.isCheckmate() ? t('Matt', 'Mate') : t('Remis', 'Draw')
          : score === undefined ? failed ? t('Nicht verfügbar', 'Unavailable') : t('Analysiert …', 'Analyzing…')
          : t('Für Weiß ', 'For White ') + (evaluation?.mate ? '#' : '') + (score > 0 ? '+' : '') + score.toFixed(evaluation?.mate ? 0 : 2)}</small></h2>
        <p>{t('Ziehe für beide Seiten. Deine Partie bleibt unverändert.', 'Play either side. Your game stays unchanged.')}</p>
        {moves[ply] && <p>{t('Gespielt', 'Played')} · {format(moves[ply])}
          {note && <> · <strong>{gradeLabel(note.grade, language)}</strong></>}
        </p>}
        {!branch.length && note && <p>{language === 'de' ? note.text : note.textEn}</p>}
        {!!branch.length && <div className="line"><strong>{t('Variante', 'Variation')}</strong>
          {branch.map((move,i) => <button key={i} onClick={() => setBranch(branch.slice(0,i+1))}>{format(move)}</button>)}
          <button aria-label={t('Variante kürzen', 'Undo variation move')} onClick={() => setBranch(branch.slice(0,-1))}><Undo2 /></button>
        </div>}
        {!!line.length && <div className="line"><strong>{t('Vorschlag', 'Suggestion')}</strong>
          {line.map((move,i) => <button key={i} onClick={() => setBranch([...branch,...line.slice(0,i+1)])}>{format(move)}</button>)}
        </div>}
        {!over && <button className="hint-step" disabled={already || !evaluation} onClick={() => {
          if (evaluation) save({ fen, best: evaluation.move, source: 'analysis', solved: false })
        }}><Bookmark />{already ? t('Aufgabe gespeichert', 'Exercise saved') : t('Als Aufgabe speichern', 'Save as exercise')}</button>}
        {already && <small className="review-date">{t('Endspiele & Taktik → Eigene', 'Endgames & tactics → My games')}</small>}
      </section>
      <section className="card log">
        <h2><ListOrdered />{t('Partieverlauf', 'Game moves')}</h2>
        {!!critical.length && <div className="line critical">
          <strong>{t('Kritische Züge', 'Critical moves')}</strong>
          {critical.map(i => <button key={i} aria-pressed={i === ply} onClick={() => jump(i)}>{Math.floor(i/2)+1}{i%2 ? '…' : '.'} {format(moves[i])}</button>)}
        </div>}
        <div className="history move-list">
          <button aria-pressed={!ply} onClick={() => jump(0)}>{t('Start', 'Start')}</button>
          {moves.map((move,i) => <button key={i} aria-pressed={i+1 === ply} onClick={() => jump(i+1)}>{Math.floor(i/2)+1}{i%2 ? '…' : '.'} {format(move)}</button>)}
        </div>
      </section>
      <div className="actions"><button className="new" onClick={close}><ArrowLeft />{t('Zur Partie', 'Back to game')}</button></div>
    </aside>
    <Promotion options={promotion} play={play} cancel={() => { promote([]); setBranch([...branch]) }}/>
  </main>
}

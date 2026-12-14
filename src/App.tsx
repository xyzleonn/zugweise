import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { ArrowUpDown, Bot, ChartNoAxesColumnIncreasing, CircleHelp, Flag, History,
  Lightbulb, ListOrdered, Plus, Target, Undo2, UserRound, X } from 'lucide-react'
import Board, { Promotion } from './Board'
import Training from './TrainingPage'
import LearningPage from './LearningPage'
import ThemePicker from './ThemePicker'
import { pieceArt } from './pieceArt'
import { archive, loadProgress, saveProgress, type Progress } from './training'
import { createEngine, levels, type Evaluation, type Level } from './engine'
import { assess, notation, pieces, values, type Review } from './coach'
import { loadSession, saveSession, type MoveNote } from './session'
import { freeCapture, freeCaptureText, helpLabels, helpTips, opponentIntent, type BoardHelp } from './beginner'

function moveId() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-')
}

const grades: Review['grade'][] = ['Stark', 'Okay', 'Ungenau', 'Fehler']
// A move that leaves the player this far ahead was part of the winning plan, not a mistake.
const decisiveAdvantage = 500
// The same position and move always produce the same review, so this key stays valid
// across rewinds and repeated positions.
const noteKey = (move: Move) => `${move.before.split(' ').slice(0, 4).join(' ')}|${move.lan}`

function summary(notes: MoveNote[], won = false) {
  if (!notes.length) return 'Für diese Partie liegt noch keine Zugbewertung vor.'
  if (won) {
    // A move that kept a decisive advantage was part of the winning plan, not a mistake.
    const relevant = notes.filter(note => note.grade !== 'Stark' && note.grade !== 'Okay' &&
      (note.eval === undefined || note.eval < decisiveAdvantage))
    if (!relevant.length) return 'Du hast gewonnen – keine kritischen eigenen Fehler in dieser Partie.'
    const worst = relevant.reduce((a, b) => b.loss > a.loss ? b : a)
    return worst.grade === 'Fehler'
      ? `Du hast gewonnen. Die kritischste Stelle war ${worst.san}: ${worst.text}`
      : `Du hast gewonnen. Am ehesten verbesserbar war ${worst.san}: ${worst.text}`
  }
  const worst = notes.reduce((a, b) => b.loss > a.loss ? b : a)
  if (worst.grade === 'Fehler') return `Der entscheidende Fehler war ${worst.san}: ${worst.text}`
  if (worst.grade === 'Ungenau') return `Die größte Ungenauigkeit war ${worst.san}: ${worst.text}`
  if (worst.grade === 'Okay') return `Solide Partie. Am ehesten verbesserbar war ${worst.san}: ${worst.text}`
  return 'Keine Ungenauigkeit, kein Fehler – deine Züge waren durchgehend stark.'
}

function result(game: Chess, color: Color) {
  if (game.isCheckmate()) return game.turn() === color ? 'Schachmatt – Stockfish gewinnt.' : 'Schachmatt – du gewinnst!'
  if (game.isStalemate()) return 'Remis durch Patt.'
  if (game.isThreefoldRepetition()) return 'Remis durch Stellungswiederholung.'
  if (game.isInsufficientMaterial()) return 'Remis wegen unzureichenden Materials.'
  if (game.isDrawByFiftyMoves()) return 'Remis nach der 50-Züge-Regel.'
}

function Player({ human, active, level, color, moves, balance }: {
  human: boolean, active: boolean, level: Level, color: Color, moves: Move[], balance: number
}) {
  const taken = moves.flatMap(m => m.color === color && m.captured ? [m.captured] : [])
    .sort((a,b) => values[a] - values[b])
  const icons = pieceArt[color === 'w' ? 'b' : 'w']
  return <div className="player">
    <span className={human ? 'avatar human' : 'avatar'}>{human ? <UserRound /> : <Bot />}</span>
    {human ? 'Du' : 'Stockfish'}
    <span className="sub">{human ? color === 'w' ? 'Weiß' : 'Schwarz' : `${level} Elo`}</span>
    <span className="material">
      {balance > 0 && <b>+{balance}</b>}
      {taken.map((p,i) => <span key={i}><img src={icons[p]} alt={pieces[p]} title={pieces[p]} /></span>)}
    </span>
    {active && <span className="turn"><i />{human ? 'Am Zug' : 'Denkt nach …'}</span>}
  </div>
}

export default function App() {
  const [initial] = useState(loadSession)
  const [mode, setMode] = useState('Partie')
  const [progress, setProgress] = useState(loadProgress)
  const latest = useRef(progress)
  const [stored, setStored] = useState(true)
  const [event, setEvent] = useState(() => initial.event ?? moveId())
  const [gameId, setGameId] = useState(() => initial.game ?? moveId())
  const [gameFilter, setGameFilter] = useState<string | null>(null)
  const [moves, setMoves] = useState(initial.moves)
  const [notes, setNotes] = useState<Record<string, MoveNote>>(initial.notes)
  const [level, setLevel] = useState(initial.level)
  const [flipped, setFlipped] = useState(initial.flipped)
  const [coach, setCoach] = useState(initial.coach)
  const [help, setHelp] = useState(initial.help)
  const [color, setColor] = useState(initial.color)
  const [choice, setChoice] = useState(initial.choice)
  const [feedback, setFeedback] = useState<Review>()
  const [showHint, setShowHint] = useState(false)
  const [accepted, setAccepted] = useState<Move>()
  const [retrying, setRetrying] = useState(false)
  const [promotion, promote] = useState<Move[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const engine = useRef<ReturnType<typeof createEngine>>(null)
  const history = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const game = useMemo(() => {
    const chess = new Chess()
    for (const move of moves) chess.move(move)
    return chess
  }, [moves])
  const end = result(game, color)
  const won = !!end && game.isCheckmate() && game.turn() !== color
  const human = game.turn() === color
  const index = moves.length - (human ? 2 : 1)
  const played = moves[index]
  const current = feedback?.played === played ? feedback : undefined
  const review = coach && !retrying ? current : undefined
  const analyzing = !retrying && !!played && !current && (coach || !!event)
  const paused = review?.retry && !human && accepted !== played
  const hint = paused && showHint ? review.best : undefined
  const displayed = useMemo(() => hint ? new Chess(hint.before) : game, [game, hint])
  const enemyMove = moves.at(-1)
  const intention = useMemo(() => help.intent && human && !end && enemyMove?.color !== color && enemyMove
    ? opponentIntent(game, enemyMove) : undefined, [help.intent, human, end, enemyMove, color, game])
  const opportunity = useMemo(() => coach && level === 400 && human && !end && enemyMove?.color !== color && enemyMove
    ? freeCapture(game) : undefined, [coach, level, human, end, enemyMove, color, game])
  const balance = displayed.board().flat().reduce((sum, p) =>
    p ? sum + values[p.type] * (p.color === 'w' ? 1 : -1) : sum, 0)
  const ownNotes = useMemo(() => moves.flatMap(move => {
    const note = move.color === color ? notes[noteKey(move)] : undefined
    return note ? [note] : []
  }), [moves, color, notes])
  const tally = useMemo(() => grades.map(grade => ({
    grade, count: ownNotes.filter(note => note.grade === grade).length,
  })), [ownNotes])
  const ownMistakes = ownNotes.filter(note => note.grade === 'Fehler').length
  const insight = ownNotes.length ? summary(ownNotes, won)
    : analyzing ? 'Deine Züge werden noch bewertet …' : summary([])

  useEffect(() => {
    saveSession({ moves, level, flipped, coach, color, choice, event, game: gameId, help, notes })
  }, [moves, level, flipped, coach, color, choice, event, gameId, help, notes])

  const update = useCallback((change: (prev: Progress) => Progress) => {
    const next = change(latest.current)
    if (next === latest.current) return
    latest.current = next
    setStored(saveProgress(next))
    setProgress(next)
  }, [])

  useEffect(() => {
    const instance = createEngine(setStatus)
    engine.current = instance
    return () => instance.destroy()
  }, [])

  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [moves, mode])

  useEffect(() => {
    if (!analyzing || status !== 'ready') return
    const worker = engine.current!
    const prior = moves.slice(0, index).map(m => m.lan)
    let cancel = worker.search({
      moves: prior,
      done(before) {
        const finish = (after: Evaluation) => {
          const result = assess(played, before, after)
          setFeedback(result)
          setNotes(prev => ({ ...prev, [noteKey(played)]: {
            grade: result.grade, loss: result.loss, eval: result.eval,
            san: notation(result.played), text: result.text,
          } }))
          if (event && result.grade === 'Fehler') update(prev => archive(prev, result, event, gameId))
        }
        // Checkmate and automatic draws have no further engine evaluation.
        if (end && !human) return finish({ move: '', cp: game.isCheckmate() ? -100000 : 0 })
        cancel = worker.search({ moves: [...prior, played.lan], done: finish })
      },
    })
    return () => cancel()
  }, [analyzing, status, moves, index, played, end, human, game, event, gameId, update])

  useEffect(() => {
    if (mode !== 'Partie' || end || human || analyzing || paused || status !== 'ready') return
    const start = performance.now()
    let timer: number | undefined
    const cancel = engine.current!.search({
      moves: moves.map(m => m.lan), level,
      done(response) {
        const move = game.moves({ verbose: true }).find(m => m.lan === response.move)
        if (!move) return setStatus('error')
        timer = window.setTimeout(() => setMoves(prev => prev === moves ? [...prev, move] : prev),
          Math.max(0, 720 - (performance.now() - start)))
      },
    })
    return () => { cancel(); clearTimeout(timer) }
  }, [game, moves, level, human, analyzing, paused, end, status, mode])

  const play = useCallback((options: Move[]) => {
    if (options.length > 1) return promote(options)
    if (!options.length) return
    promote([])
    setEvent(moveId())
    setRetrying(false)
    setShowHint(false)
    setAccepted(undefined)
    setMoves(prev => [...prev, options[0]])
  }, [])

  function rewind(count: number, retry = false) {
    setEvent('')
    setRetrying(retry)
    setShowHint(false)
    setAccepted(undefined)
    setMoves(moves.slice(0, count))
  }
  function newGame() {
    const next = choice === 'random' ? Math.random() < .5 ? 'w' : 'b' : choice
    setColor(next)
    setFlipped(next === 'b')
    setNotes({})
    setGameId(moveId())
    setGameFilter(null)
    rewind(0)
  }
  const message = status === 'error' ? 'Engine nicht verfügbar. Bitte lade die Seite neu.'
    : !coach ? 'Aktiviere den Coach, um nach jedem Zug eine Bewertung zu erhalten.'
    : retrying ? 'Du bist wieder am Zug. Probiere eine andere Möglichkeit aus.'
    : analyzing ? 'Dein Zug wird bewertet …' : review?.text ??
      (human ? 'Mach deinen Zug. Danach zeige ich dir, was gut war und was du verbessern kannst.' : 'Stockfish eröffnet die Partie.')
  const player = (side: Color) => <Player level={level} color={side} human={side === color}
    balance={side === 'w' ? balance : -balance} moves={hint ? moves.slice(0, index) : moves}
    active={!end && !paused && side === game.turn() && status !== 'error'} />

  return <>
    <header><div className="bar">
      <div className="brand">Zugweise</div>
      <nav aria-label="Spielmodus">
        {['Partie', 'Lernen', 'Meine Fehler', 'Endspiele & Taktik'].map(tab =>
          <button key={tab} aria-pressed={mode === tab} onClick={() => { setGameFilter(null); setMode(tab) }}>{tab}</button>)}
      </nav>
      <span className={`status ${status}`}><i />{status === 'ready' ? 'Engine bereit' : status === 'error' ? 'Engine-Fehler' : 'Engine lädt …'}</span>
      <ThemePicker />
      <button className="help" aria-label="Hilfe" onClick={() => dialog.current?.showModal()}><CircleHelp /></button>
    </div></header>
    {!stored && <p className="storage-warning" role="status">Trainingsfortschritt kann nur für diese Sitzung gespeichert werden.</p>}
    {mode === 'Lernen' ? <LearningPage progress={progress} update={update} />
      : mode !== 'Partie' ? <Training key={mode} archive={mode === 'Meine Fehler'} progress={progress}
      update={update} resume={() => setMode('Partie')} game={gameFilter ?? undefined}
      clearGame={() => setGameFilter(null)} /> : <main>
      <section className="game" aria-label="Schachbrett">
        {player(flipped ? 'w' : 'b')}
        <Board game={displayed} flipped={flipped} color={color} hint={hint} last={moves.at(hint ? -2 : -1)}
          play={play} radar={help.radar} safe={help.safe}/>
        {player(flipped ? 'b' : 'w')}
      </section>
      <aside>
        <section className={`card coach${end ? ' fazit' : ''}`}>
          <h2>{end ? <Flag /> : <Lightbulb />}{end ? 'Partie-Fazit' : 'Coach'}
            {review && <span className={`grade ${review.grade}`}>{notation(played)} · {review.grade}</span>}
            {!end && <button role="switch" aria-label="Coach" aria-checked={coach} onClick={() => { setShowHint(false); setCoach(!coach) }} />}
          </h2>
          {end ? <div className="fazit-body">
            <p className="result">{end}</p>
            <div className="tally" aria-label="Bewertung deiner Züge">
              {tally.map(({ grade, count }) => <div key={grade} className={grade}>
                <b>{count}</b><span>{grade}</span>
              </div>)}
            </div>
            <div className="dist" aria-hidden>
              {tally.map(({ grade, count }) => count > 0 && <span key={grade} className={grade} style={{ flex: count }} />)}
            </div>
            <p className="insight">{insight}</p>
            {ownMistakes > 0 && <button className="practice"
              onClick={() => { setGameFilter(gameId); setMode('Meine Fehler') }}>
              <Target />Fehler dieser Partie jetzt üben
            </button>}
          </div> : <p aria-live="polite">{hint
            ? `Stellung vor deinem Zug: Versuche ${notation(hint)} von ${hint.from} nach ${hint.to}.`
            : message}</p>}
          {!end && (intention || opportunity) && <div className="coach-notes" aria-live="polite">
            {intention && <p>{intention}</p>}
            {opportunity && <p>Chance: {freeCaptureText(opportunity)}</p>}
          </div>}
          {!end && <details className="board-help">
            <summary>Brett-Hilfen <small>{Object.values(help).filter(Boolean).length} aktiv</small></summary>
            {(Object.keys(helpLabels) as (keyof BoardHelp)[]).map(id => <label key={id} title={helpTips[id]}>
              <input type="checkbox" checked={help[id]} onChange={e => setHelp({ ...help, [id]: e.target.checked })} />
              <span>{helpLabels[id]}</span>
              <small className="help-desc">{helpTips[id]}</small>
            </label>)}
          </details>}
          {paused && <div className="correction">
            <button aria-pressed={showHint} onClick={() => setShowHint(!showHint)}>{hint ? 'Ausblenden' : 'Hinweis einblenden'}</button>
            {!end && <button onClick={() => { setShowHint(false); setAccepted(played) }}>Weiterspielen</button>}
            <button onClick={() => rewind(index, true)}><Undo2 />Zug nochmal versuchen</button>
          </div>}
        </section>
        <section className="card strength">
          <h2><ChartNoAxesColumnIncreasing />Spielstärke<small>{level === 400 ? 'Einsteiger' : 'Elo'}</small></h2>
          <div className="levels">{levels.map(n => <button key={n} aria-pressed={level === n} onClick={() => setLevel(n)}>{n}</button>)}</div>
        </section>
        <section className="card log">
          <h2><ListOrdered />Zugverlauf</h2>
          <div className="history" ref={history}>
            {!moves.length && <div className="empty"><History />Noch keine Züge</div>}
            {moves.map((move, i) => i % 2 ? null : <div className="row" key={i}>
              <span>{i / 2 + 1}.</span><b>{notation(move)}</b><b>{moves[i+1] && notation(moves[i+1])}</b>
            </div>)}
          </div>
        </section>
        <div className="actions">
          <button disabled={!played} onClick={() => rewind(index)}><Undo2 />Zurücknehmen</button>
          <button onClick={() => setFlipped(!flipped)}><ArrowUpDown />Brett drehen</button>
          <select aria-label="Farbe für die nächste Partie" value={choice}
            onChange={e => setChoice(e.target.value as typeof choice)}>
            <option value="w">Weiß</option><option value="b">Schwarz</option><option value="random">Zufall</option>
          </select>
          <button className="new" onClick={newGame}><Plus />Neue Partie</button>
        </div>
      </aside>
    </main>}
    <dialog ref={dialog}>
      <h2>So spielst du<button aria-label="Schließen" onClick={() => dialog.current?.close()}><X /></button></h2>
      <p>Wähle deine Farbe vor „Neue Partie“. Ziehe eine Figur oder klicke erst die Figur und dann ihr Zielfeld an. Brett drehen ändert nur die Ansicht.</p>
      <p>Der Coach vergleicht die Stellung vor und nach deinem Zug. Bei „Ungenau“ oder „Fehler“ kannst du die vorherige Stellung mit einem Hinweis ansehen, den Zug wiederholen oder weiterspielen.</p>
      <p>„Meine Fehler“ speichert Fehler auch bei ausgeschaltetem Coach lokal. Eine Stellung gilt nach dem richtigen Zug oder drei Übungsversuchen als gemeistert. Du kannst sie weiter üben.</p>
      <p>Die Stufen 600–1200 orientieren sich an gewerteten Lichess-Partien. Auf Stufe 400 lässt Stockfish bewusst Chancen zu. Unter „Lernen“ übst du die Grundlagen in deinem Tempo.</p>
      <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> · <a href="https://github.com/lichess-org/chessground">Chessground</a> · <a href={`${import.meta.env.BASE_URL}engine/Copying.txt`}>GPLv3</a>
    </dialog>
    <Promotion options={promotion} play={play} cancel={() => { promote([]); rewind(moves.length) }} />
  </>
}

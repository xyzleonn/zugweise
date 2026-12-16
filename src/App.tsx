import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { ArrowUpDown, Bot, ChartNoAxesColumnIncreasing, CircleHelp, Flag, History,
  Lightbulb, ListOrdered, Plus, Target, Undo2, UserRound, X } from 'lucide-react'
import Board, { Promotion } from './Board'
import { clue } from './tutor'
import Analysis from './Analysis'
import Think from './Think'
import Today from './Today'
import { adjustment, recordGrade } from './daily'
import Training from './TrainingPage'
import LearningPage from './LearningPage'
import ThemePicker from './ThemePicker'
import Welcome from './Welcome'
import { pieceArt } from './pieceArt'
import { archive, loadProgress, saveProgress, savePuzzle, type Progress } from './training'
import { createEngine, levels, type Evaluation, type Level } from './engine'
import { assess, englishPieces, gradeLabel, notation, pieces, values, type Review } from './coach'
import { loadSession, saveSession, type MoveNote } from './session'
import { freeCapture, freeCaptureText, helpLabels, helpTips, opponentIntent, type BoardHelp } from './beginner'
import { LanguageContext, languageKey, savedLanguage, translate, useLanguage, type Language } from './language'

function moveId() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-')
}

const grades: Review['grade'][] = ['Stark', 'Okay', 'Ungenau', 'Fehler']
// A move that leaves the player this far ahead was part of the winning plan, not a mistake.
const decisiveAdvantage = 500
// The same position and move always produce the same review, so this key stays valid
// across rewinds and repeated positions.
const noteKey = (move: Move) => `${move.before.split(' ').slice(0, 4).join(' ')}|${move.lan}`

function summary(notes: MoveNote[], language: Language, won = false) {
  const t = translate(language)
  function detail(note: MoveNote) {
    if (language === 'de') return `${note.san}: ${note.text}`
    const san = note.sanEn ?? note.san.replace(/[SLTD]/g, piece => ({ S: 'N', L: 'B', T: 'R', D: 'Q' })[piece]!)
    return note.textEn ? `${san}: ${note.textEn}` : `${san}.`
  }
  if (!notes.length) return t('Für diese Partie liegt noch keine Zugbewertung vor.', 'No moves have been reviewed in this game yet.')
  if (won) {
    // A move that kept a decisive advantage was part of the winning plan, not a mistake.
    const relevant = notes.filter(note => note.grade !== 'Stark' && note.grade !== 'Okay' &&
      (note.eval === undefined || note.eval < decisiveAdvantage))
    if (!relevant.length) return t('Du hast gewonnen – keine kritischen eigenen Fehler in dieser Partie.', 'You won without making a critical mistake.')
    const worst = relevant.reduce((a, b) => b.loss > a.loss ? b : a)
    return worst.grade === 'Fehler'
      ? `${t('Du hast gewonnen. Die kritischste Stelle war', 'You won. The most critical moment was')} ${detail(worst)}`
      : `${t('Du hast gewonnen. Am ehesten verbesserbar war', 'You won. The move with the most room for improvement was')} ${detail(worst)}`
  }
  const worst = notes.reduce((a, b) => b.loss > a.loss ? b : a)
  if (worst.grade === 'Fehler') return `${t('Der entscheidende Fehler war', 'The biggest mistake was')} ${detail(worst)}`
  if (worst.grade === 'Ungenau') return `${t('Die größte Ungenauigkeit war', 'The biggest inaccuracy was')} ${detail(worst)}`
  if (worst.grade === 'Okay') return `${t('Solide Partie. Am ehesten verbesserbar war', 'Solid game. The move with the most room for improvement was')} ${detail(worst)}`
  return t('Keine Ungenauigkeit, kein Fehler – deine Züge waren durchgehend stark.', 'No inaccuracies or mistakes: you played strong moves throughout.')
}

function result(game: Chess, color: Color, language: Language) {
  const t = translate(language)
  if (game.isCheckmate()) return game.turn() === color ? t('Schachmatt – Stockfish gewinnt.', 'Checkmate — Stockfish wins.') : t('Schachmatt – du gewinnst!', 'Checkmate — you win!')
  if (game.isStalemate()) return t('Remis durch Patt.', 'Draw by stalemate.')
  if (game.isThreefoldRepetition()) return t('Remis durch Stellungswiederholung.', 'Draw by threefold repetition.')
  if (game.isInsufficientMaterial()) return t('Remis wegen unzureichenden Materials.', 'Draw by insufficient material.')
  if (game.isDrawByFiftyMoves()) return t('Remis nach der 50-Züge-Regel.', 'Draw by the fifty-move rule.')
}

function Player({ human, active, level, color, moves, balance }: {
  human: boolean, active: boolean, level: Level, color: Color, moves: Move[], balance: number
}) {
  const { t } = useLanguage()
  const taken = moves.flatMap(m => m.color === color && m.captured ? [m.captured] : [])
    .sort((a,b) => values[a] - values[b])
  const icons = pieceArt[color === 'w' ? 'b' : 'w']
  return <div className="player">
    <span className={human ? 'avatar human' : 'avatar'}>{human ? <UserRound /> : <Bot />}</span>
    {human ? t('Du', 'You') : 'Stockfish'}
    <span className="sub">{human ? color === 'w' ? t('Weiß', 'White') : t('Schwarz', 'Black') : `${level} Elo`}</span>
    <span className="material">
      {balance > 0 && <b>+{balance}</b>}
      {taken.map((p,i) => <span key={i}><img src={icons[p]} alt={t(pieces[p], englishPieces[p])} title={t(pieces[p], englishPieces[p])} /></span>)}
    </span>
    {active && <span className="turn"><i />{human ? t('Am Zug', 'Your turn') : t('Denkt nach …', 'Thinking…')}</span>}
  </div>
}

export default function App() {
  const [language, setLanguage] = useState(savedLanguage)
  const t = translate(language)
  useEffect(() => {
    document.documentElement.lang = language
    document.title = `Zugweise – ${translate(language)('Schachtraining', 'Chess training')}`
    try { localStorage.setItem(languageKey, language) } catch { /* Storage is optional. */ }
  }, [language])
  const [initial] = useState(loadSession)
  const [thinking, setThinking] = useState(initial.thinking)
  const [answered, answer] = useState<Move>()
  const [analysisStart, setAnalysisStart] = useState(0)
  const [mode, setMode] = useState('Partie')
  const [progress, setProgress] = useState(loadProgress)
  const latest = useRef(progress)
  const [stored, setStored] = useState(true)
  const [event, setEvent] = useState(() => initial.event ?? moveId())
  const [gameId, setGameId] = useState(() => initial.game ?? moveId())
  const [gameFilter, setGameFilter] = useState<string | null>(null)
  const [moves, setMoves] = useState(initial.moves)
  const [notes, setNotes] = useState<Record<string, MoveNote>>(initial.notes)
  const [pace, setPace] = useState(initial.pace)
  const [level, setLevel] = useState(initial.level)
  const [flipped, setFlipped] = useState(initial.flipped)
  const [coach, setCoach] = useState(initial.coach)
  const [help, setHelp] = useState(initial.help)
  const [color, setColor] = useState(initial.color)
  const [choice, setChoice] = useState(initial.choice)
  const [feedback, setFeedback] = useState<Review>()
  const [hintLevel, setHintLevel] = useState(0)
  const [accepted, setAccepted] = useState<Move>()
  const [retrying, setRetrying] = useState(false)
  const [promotion, promote] = useState<Move[]>([])
  const [engine, setEngine] = useState<ReturnType<typeof createEngine> | 'loading' | 'error'>('loading')
  const status = typeof engine === 'string' ? engine : 'ready'
  const history = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const game = useMemo(() => {
    const chess = new Chess()
    for (const move of moves) chess.move(move)
    return chess
  }, [moves])
  const end = result(game, color, language)
  const finished = !!end
  const won = !!end && game.isCheckmate() && game.turn() !== color
  const human = game.turn() === color
  const index = moves.length - (human ? 2 : 1)
  const played = moves[index]
  const current = feedback?.played === played ? feedback : undefined
  const review = coach && !retrying ? current : undefined
  const analyzing = !retrying && !!played && !current && (coach || !!event)
  const paused = review?.retry && !human && accepted !== played
  const hint = paused && hintLevel ? review.best : undefined
  const displayed = useMemo(() => hint ? new Chess(hint.before) : game, [game, hint])
  const enemyMove = moves.at(-1)
  const question = thinking && human && !end && enemyMove && enemyMove !== answered && !retrying ? enemyMove : undefined
  const intention = useMemo(() => help.intent && human && !end && enemyMove?.color !== color && enemyMove
    ? opponentIntent(game, enemyMove, language) : undefined, [help.intent, human, end, enemyMove, color, game, language])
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
  const insight = ownNotes.length ? summary(ownNotes, language, won)
    : analyzing ? t('Deine Züge werden noch bewertet …', 'Your moves are still being reviewed…') : summary([], language)

  useEffect(() => {
    saveSession({ thinking, pace, moves, level, flipped, coach, color, choice, event, game: gameId, help, notes })
  }, [thinking, pace, moves, level, flipped, coach, color, choice, event, gameId, help, notes])

  const persisted = useRef(true)
  const update = useCallback((change: (prev: Progress) => Progress) => {
    // Build on what is stored, so a second tab cannot overwrite newer progress.
    // Once saving fails, the copy in memory is the newer one.
    const base = persisted.current ? loadProgress() : latest.current
    const next = change(base)
    if (next === base) return
    latest.current = next
    persisted.current = saveProgress(next)
    setStored(persisted.current)
    setProgress(next)
  }, [])

  useEffect(() => {
    const instance = createEngine(state => setEngine(state === 'ready' ? instance : 'error'))
    return () => instance.destroy()
  }, [])

  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [moves, mode])

  useEffect(() => {
    const log = history.current
    if (!log) return
    // Keep the latest move visible when coach feedback changes the available log height.
    let bottom = log.scrollHeight - log.clientHeight
    const observer = new ResizeObserver(() => {
      if (log.scrollTop >= bottom - 1) log.scrollTop = log.scrollHeight
      bottom = log.scrollHeight - log.clientHeight
    })
    observer.observe(log)
    if (log.lastElementChild) observer.observe(log.lastElementChild)
    return () => observer.disconnect()
  }, [moves, mode])

  useEffect(() => {
    if (!analyzing || typeof engine === 'string') return
    const worker = engine
    const prior = moves.slice(0, index).map(m => m.lan)
    let cancel = worker.search({
      moves: prior,
      done(before) {
        const finish = (after: Evaluation) => {
          const result = assess(played, before, after)
          setFeedback(result)
          setPace(prev => recordGrade(prev, event, result.grade))
          setNotes(prev => ({ ...prev, [noteKey(played)]: {
            grade: result.grade, loss: result.loss, eval: result.eval,
            san: notation(result.played), sanEn: result.played.san, text: result.text, textEn: result.textEn,
          } }))
          const source = result.grade
          if (event && (source === 'Fehler' || source === 'Ungenau')) {
            update(prev => savePuzzle(source === 'Fehler' ? archive(prev, result, event, gameId) : prev,
              { fen: played.before, best: result.best.lan, solved: false, source }))
          }
        }
        // Checkmate and automatic draws have no further engine evaluation.
        if (finished && !human) return finish({ move: '', cp: game.isCheckmate() ? -100000 : 0 })
        cancel = worker.search({ moves: [...prior, played.lan], done: finish })
      },
    })
    return () => cancel()
  }, [analyzing, engine, moves, index, played, finished, human, game, event, gameId, update])

  useEffect(() => {
    if (mode !== 'Partie' || finished || human || analyzing || paused || typeof engine === 'string') return
    const start = performance.now()
    let timer: number | undefined
    const cancel = engine.search({
      moves: moves.map(m => m.lan), level,
      done(response) {
        const move = game.moves({ verbose: true }).find(m => m.lan === response.move)
        if (!move) return setEngine('error')
        timer = window.setTimeout(() => setMoves(prev => prev === moves ? [...prev, move] : prev),
          Math.max(0, 720 - (performance.now() - start)))
      },
    })
    return () => { cancel(); clearTimeout(timer) }
  }, [game, moves, level, human, analyzing, paused, finished, engine, mode])

  const play = useCallback((options: Move[]) => {
    if (options.length > 1) return promote(options)
    if (!options.length) return
    promote([])
    setEvent(moveId())
    setRetrying(false)
    setHintLevel(0)
    setAccepted(undefined)
    setMoves(prev => [...prev, options[0]])
  }, [promote])

  function rewind(count: number, retry = false) {
    setEvent('')
    setRetrying(retry)
    setHintLevel(0)
    setAccepted(undefined)
    setMoves(moves.slice(0, count))
  }
  function newGame() {
    if (!end && moves.some(move => move.color === color) && !window.confirm(
      t('Laufende Partie verwerfen und neu beginnen?', 'Discard the current game and start a new one?'))) return
    if (pace.auto) {
      const proposed = adjustment(pace, level, help)
      if (proposed.aid || proposed.level !== level) {
        setLevel(proposed.level)
        setHelp(proposed.help)
        setPace({ ...pace, grades: '' })
      }
    }
    const next = choice === 'random' ? Math.random() < .5 ? 'w' : 'b' : choice
    setColor(next)
    setFlipped(next === 'b')
    setNotes({})
    setGameId(moveId())
    setGameFilter(null)
    rewind(0)
  }
  const message = status === 'error' ? t('Engine nicht verfügbar. Bitte lade die Seite neu.', 'The engine is unavailable. Please reload the page.')
    : !coach ? t('Aktiviere den Coach, um nach jedem Zug eine Bewertung zu erhalten.', 'Enable the coach to get feedback after each move.')
    : retrying ? t('Du bist wieder am Zug. Probiere eine andere Möglichkeit aus.', 'It is your turn again. Try a different move.')
    : analyzing ? t('Dein Zug wird bewertet …', 'Reviewing your move…') : (review && t(review.text, review.textEn)) ??
      (human ? t('Mach deinen Zug. Danach zeige ich dir, was gut war und was du verbessern kannst.', 'Make a move to see what worked and what you could improve.')
        : t('Stockfish eröffnet die Partie.', 'Stockfish opens the game.'))
  const player = (side: Color) => <Player level={level} color={side} human={side === color}
    balance={side === 'w' ? balance : -balance} moves={hint ? moves.slice(0, index) : moves}
    active={!end && !paused && side === game.turn() && status !== 'error'} />

  return <LanguageContext.Provider value={language}>
    <header><div className="bar">
      <div className="brand">Zugweise</div>
      <nav aria-label={t('Spielmodus', 'Game mode')}>
        {Object.entries({ Heute: 'Today', Partie: 'Play', Lernen: 'Learn', 'Meine Fehler': 'My mistakes', 'Endspiele & Taktik': 'Endgames & tactics' }).map(([tab, english]) =>
          <button key={tab} aria-pressed={mode === tab} onClick={() => { setGameFilter(null); setMode(tab) }}>{t(tab, english)}</button>)}
      </nav>
      <span className={`status ${status}`}><i />{status === 'ready' ? t('Engine bereit', 'Engine ready') : status === 'error' ? t('Engine-Fehler', 'Engine error') : t('Engine lädt …', 'Loading engine…')}</span>
      <ThemePicker />
      <button className="language-toggle" aria-label={t('Auf Englisch wechseln', 'Switch to German')}
        onClick={() => setLanguage(language === 'de' ? 'en' : 'de')}>{t('EN', 'DE')}</button>
      <button className="help" aria-label={t('Hilfe', 'Help')} onClick={() => dialog.current?.showModal()}><CircleHelp /></button>
    </div></header>
    {!stored && <p className="storage-warning" role="status">{t('Trainingsfortschritt kann nur für diese Sitzung gespeichert werden.', 'Training progress can only be saved for this session.')}</p>}
    {mode === 'Analyse' ? <Analysis moves={moves} notes={moves.map(m => notes[noteKey(m)])} flipped={flipped} start={analysisStart} failed={status === 'error'}
      engine={!analyzing && typeof engine !== 'string' ? engine : undefined} close={() => setMode('Partie')}
      saved={progress.personal ?? []} save={task => update(prev => savePuzzle(prev, task))} />
      : mode === 'Heute' ? <Today progress={progress} update={update} level={level} help={help} pace={pace}
      engine={!analyzing && typeof engine !== 'string' ? engine : undefined}
      toggle={() => setPace(prev => ({ ...prev, auto: !prev.auto }))} play={() => setMode('Partie')} />
      : mode === 'Lernen' ? <LearningPage progress={progress} update={update} />
      : mode !== 'Partie' ? <Training key={mode} engine={!analyzing && typeof engine !== 'string' ? engine : undefined} archive={mode === 'Meine Fehler'} progress={progress}
      update={update} resume={() => setMode('Partie')} game={gameFilter ?? undefined}
      clearGame={() => setGameFilter(null)} /> : <main>
      <section className="game" aria-label={t('Schachbrett', 'Chessboard')}>
        {player(flipped ? 'w' : 'b')}
        <Board game={displayed} flipped={flipped} color={color} locked={!!hint || !!question} hint={hintLevel === 4 ? hint : undefined} last={moves.at(hint ? -2 : -1)}
          play={play} radar={!question && help.radar} safe={!question && help.safe}/>
        {player(flipped ? 'b' : 'w')}
      </section>
      <aside>
        <section className={`card coach${end ? ' fazit' : ''}`}>
          <h2>{end ? <Flag /> : <Lightbulb />}{end ? t('Partie-Fazit', 'Game summary') : 'Coach'}
            {review && !question && <span className={`grade ${review.grade}`}>{notation(played, language)} · {gradeLabel(review.grade, language)}</span>}
            {!end && <button role="switch" aria-label="Coach" aria-checked={coach} onClick={() => { setHintLevel(0); setCoach(!coach) }} />}
          </h2>
          {end ? <div className="fazit-body">
            <p className="result">{end}</p>
            <div className="tally" aria-label={t('Bewertung deiner Züge', 'Ratings for your moves')}>
              {tally.map(({ grade, count }) => <div key={grade} className={grade}>
                <b>{count}</b><span>{gradeLabel(grade, language)}</span>
              </div>)}
            </div>
            <div className="dist" aria-hidden>
              {tally.map(({ grade, count }) => count > 0 && <span key={grade} className={grade} style={{ flex: count }} />)}
            </div>
            <p className="insight">{insight}</p>
            {ownMistakes > 0 && <button className="practice"
              onClick={() => { setGameFilter(gameId); setMode('Meine Fehler') }}>
              <Target />{t('Fehler dieser Partie jetzt üben', 'Practice mistakes from this game')}
            </button>}
          </div> : question ? <Think key={question.after} board={game} last={question} resume={() => answer(question)} /> : <p aria-live="polite">
            {review && !hint && status !== 'error' && <strong className="coach-context">
              {t('Nach deinem Zug', 'After your move')}: {notation(review.played, language)}
              {human && <span> · {t('vor der Antwort', 'before the reply')}</span>}
            </strong>}
            {hint
              ? <><strong className="coach-context">{t('Stellung vor deinem Zug:', 'Position before your move:')} {hintLevel}/4</strong>{t(...clue(hint, hintLevel))}</>
              : message}
          </p>}
          {!end && !question && (intention || opportunity) && <div className="coach-notes" aria-live="polite">
            <strong className="coach-context">{played ? t('Nach Stockfishs Antwort', 'After Stockfish’s reply') : t('Nach Stockfishs Zug', 'After Stockfish’s move')}: {enemyMove && notation(enemyMove, language)}
              <span> · {t('aktuelle Stellung', 'current position')}</span>
            </strong>
            {intention && <p>{intention}</p>}
            {opportunity && <p>{t('Chance:', 'Opportunity:')} {freeCaptureText(opportunity, language)}</p>}
          </div>}
          {!end && <button className="think-toggle" aria-pressed={thinking} onClick={() => {
            answer(undefined)
            setThinking(!thinking)
          }}>{t('Denkmodus', 'Think mode')} · {thinking ? t('An', 'On') : t('Aus', 'Off')}</button>}
          {!end && <details className="board-help">
            <summary>{t('Brett-Hilfen', 'Board aids')} <small>{Object.values(help).filter(Boolean).length} {t('aktiv', 'active')}</small></summary>
            {(Object.keys(helpLabels) as (keyof BoardHelp)[]).map(id => <label key={id} title={t(helpTips[id][0], helpTips[id][1])}>
              <input type="checkbox" checked={help[id]} onChange={e => {
              setPace({ ...pace, auto: false, grades: '' })
              setHelp({ ...help, [id]: e.target.checked })
            }} />
              <span>{t(helpLabels[id][0], helpLabels[id][1])}</span>
              <small className="help-desc">{t(helpTips[id][0], helpTips[id][1])}</small>
            </label>)}
          </details>}
          {paused && <div className="correction">
            <button onClick={() => setHintLevel((hintLevel + 1) % 5)}>{hintLevel === 4 ? t('Ausblenden', 'Hide hint')
              : hintLevel === 3 ? t('Lösung zeigen', 'Show solution') : hintLevel ? t('Nächster Hinweis', 'Next hint') : t('Hinweis einblenden', 'Show hint')}</button>
            {!end && <button onClick={() => { setHintLevel(0); setAccepted(played) }}>{t('Weiterspielen', 'Keep playing')}</button>}
            <button onClick={() => rewind(index, true)}><Undo2 />{t('Zug nochmal versuchen', 'Try the move again')}</button>
          </div>}
        </section>
        <section className="card strength">
          <h2><ChartNoAxesColumnIncreasing />{t('Spielstärke', 'Playing strength')}<small>{level === 400 ? t('Einsteiger', 'Beginner') : 'Elo'}</small></h2>
          <div className="levels">{levels.map(n => <button key={n} aria-pressed={level === n} onClick={() => {
            if (n !== level) setPace({ ...pace, auto: false, grades: '' })
            setLevel(n)
          }}>{n}</button>)}</div>
        </section>
        <section className="card log">
          <h2><ListOrdered />{t('Zugverlauf', 'Move history')}
            <button className="analyze" disabled={!moves.length} onClick={() => {
              setAnalysisStart(Math.max(0, index))
              setMode('Analyse')
            }}>{t('Analysieren', 'Analyze')}</button>
          </h2>
          <div className="history" ref={history}>
            {!moves.length && <div className="empty"><History />{t('Noch keine Züge', 'No moves yet')}</div>}
            {moves.map((move, i) => i % 2 ? null : <div className="row" key={i}>
              <span>{i / 2 + 1}.</span><b>{notation(move, language)}</b><b>{moves[i+1] && notation(moves[i+1], language)}</b>
            </div>)}
          </div>
        </section>
        <div className="actions">
          <button disabled={!played} onClick={() => rewind(index)}><Undo2 />{t('Zurücknehmen', 'Take back')}</button>
          <button onClick={() => setFlipped(!flipped)}><ArrowUpDown />{t('Brett drehen', 'Flip board')}</button>
          <select aria-label={t('Farbe für die nächste Partie', 'Color for the next game')} value={choice}
            onChange={e => setChoice(e.target.value as typeof choice)}>
            <option value="w">{t('Weiß', 'White')}</option><option value="b">{t('Schwarz', 'Black')}</option><option value="random">{t('Zufall', 'Random')}</option>
          </select>
          <button className="new" onClick={newGame}><Plus />{t('Neue Partie', 'New game')}</button>
        </div>
      </aside>
    </main>}
    <dialog ref={dialog}>
      <h2>{t('So spielst du', 'How to play')}<button aria-label={t('Schließen', 'Close')} onClick={() => dialog.current?.close()}><X /></button></h2>
      <p>{t('Wähle deine Farbe vor „Neue Partie“. Ziehe eine Figur oder klicke erst die Figur und dann ihr Zielfeld an. Brett drehen ändert nur die Ansicht. Mit der Tastatur: Brett mit Tab ansteuern, mit den Pfeiltasten ein Feld wählen, Enter wählt Figur und Zielfeld, Escape hebt die Auswahl auf.',
        'Choose your color before starting a new game. Drag a piece or click it and then its destination. Flipping the board only changes the view. With a keyboard: Tab to the board, pick a square with the arrow keys, press Enter to select a piece and its destination, and Escape to deselect.')}</p>
      <p>{t('Der Coach vergleicht die Stellung vor und nach deinem Zug. Bei „Ungenau“ oder „Fehler“ kannst du die vorherige Stellung mit einem Hinweis ansehen, den Zug wiederholen oder weiterspielen.',
        'The coach compares positions before and after each move. After an inaccuracy or mistake, you can review the previous position with a hint, retry, or keep playing.')}</p>
      <p>{t('„Meine Fehler“ speichert Fehler auch bei ausgeschaltetem Coach lokal. Nach drei selbstständig gelösten, fälligen Wiederholungen gilt eine Stellung als gemeistert. Machst du den Fehler in einer Partie erneut, ist sie wieder offen.',
        'My mistakes saves mistakes locally even when the coach is off. Master a position by solving three due reviews without help. Repeating the mistake in a game reopens it.')}</p>
      <p>{t('Die Stufen 600–1200 orientieren sich an gewerteten Lichess-Partien. Auf Stufe 400 lässt Stockfish bewusst Chancen zu. Unter „Lernen“ übst du die Grundlagen in deinem Tempo.',
        'Levels 600–1200 are based on rated Lichess games. At level 400, Stockfish deliberately gives you opportunities. In Learn, you can practice the basics at your own pace.')}</p>
      <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> · <a href="https://github.com/lichess-org/chessground">Chessground</a> · <a href={`${import.meta.env.BASE_URL}engine/Copying.txt`}>GPLv3</a>
    </dialog>
    <Welcome toggleLanguage={() => setLanguage(language === 'de' ? 'en' : 'de')} beginner={() => {
      setMode('Lernen')
      setLevel(400)
      setHelp({ radar: true, safe: true, intent: true })
    }} />
    <Promotion options={promotion} play={play} cancel={() => { promote([]); rewind(moves.length) }} />
  </LanguageContext.Provider>
}

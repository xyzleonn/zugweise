import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { ArrowRight, BookOpen, Check, CircleCheck, Lightbulb, RotateCcw, UserRound } from 'lucide-react'
import { generateTask } from './tactics'
import { category, clue, equivalent, explainAttempt, prompts, solution } from './tutor'
import type { createEngine } from './engine'
import Board, { Promotion } from './Board'
import { englishPieces, notation, pieces } from './coach'
import { checkDrill, drills, mastered, mistakeInGame, nextReview, practice, dueNow, type Drill, type Mistake, type Personal, type Progress } from './training'
import type { LessonTask } from './lessons'
import { useLanguage, type Language } from './language'

const englishGoals = { 'Matt in 1': 'Mate in 1', 'Matt in 2': 'Mate in 2', 'Gabel in 1': 'Fork in 1' }
const sideName = (color: Color, language: Language) =>
  language === 'en' ? (color === 'w' ? 'White' : 'Black') : (color === 'w' ? 'Weiß' : 'Schwarz')

// Readable form of a stored UCI move, including the promotion piece.
function moveLabel(lan: string, language: Language) {
  const piece = lan[4] as keyof typeof pieces | undefined
  return `${lan.slice(0,2)} → ${lan.slice(2,4)}${piece ? ` (${(language === 'en' ? englishPieces : pieces)[piece]})` : ''}`
}

interface Props {
  engine?: ReturnType<typeof createEngine>
  archive: boolean
  progress: Progress
  update: (change: (prev: Progress) => Progress) => void
  resume: () => void
  // Limits the archive to the mistakes of one finished game.
  game?: string
  clearGame?: () => void
}

export default function Training({ engine, archive, progress, update, resume, game, clearGame }: Props) {
  const { language, t } = useLanguage()
  const { mistakes, completed, personal = [] } = progress
  const [mode, setMode] = useState<'fixed' | 'mix' | 'personal'>('fixed')
  const [mix, setMix] = useState(() => generateTask(0))
  const [serial, advance] = useState(0)
  const [solvedRounds, setSolvedRounds] = useState<number[]>([])
  const [custom, setCustom] = useState<string>()
  const own = personal.find(item => item.fen === custom) ?? personal[0]
  const tabs = <div className="practice-tabs">
    <button aria-pressed={mode === 'fixed'} onClick={() => setMode('fixed')}>{t('Grundlagen', 'Basics')}</button>
    <button aria-pressed={mode === 'mix'} onClick={() => setMode('mix')}>{t('Zufall', 'Shuffle')}</button>
    <button aria-pressed={mode === 'personal'} onClick={() => setMode('personal')}>{t('Eigene', 'My games')} · {personal.length}</button>
  </div>
  const filtered = useMemo(() => archive && game ? mistakes.flatMap(m => mistakeInGame(m, game)) : mistakes, [archive, game, mistakes])
  const categories = useMemo(() => archive ? filtered.map(category) : [], [archive, filtered])
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!archive) return
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [archive])
  const due = filtered.filter(m => dueNow(m, now)).length
  const tasks = archive ? filtered : drills
  const done = (task: Drill | Mistake) => 'best' in task ? mastered(task) : completed.includes(task.fen)
  const [selected, select] = useState(() => archive ? nextReview(filtered)?.fen ?? filtered[0]?.fen : tasks.find(t => !done(t))?.fen)
  const index = Math.max(0, tasks.findIndex(t => t.fen === selected))
  const task = tasks[index]
  const [round, restart] = useState(0)
  const scoped = !!archive && !!game
  if (!archive && mode === 'mix') return <Exercise key={mix.id + '-' + serial + '-' + round} task={mix}
    restart={() => restart(r => r+1)} record={correct => { if (correct && !solvedRounds.includes(serial)) setSolvedRounds([...solvedRounds, serial]) }}
    next={() => { advance(serial+1); setMix(generateTask(serial+1)) }}
    list={<section className="card mix-card">{tabs}
      <h2>{t('Taktikmix', 'Tactics mix')}<small>{solvedRounds.length} {t('gelöst', 'solved')}</small></h2>
      <p>{t('Mattbilder und Gabeln mit wechselnden Farben. Jede Aufgabe entsteht direkt im Browser.',
        'Mates and forks with alternating colors. Each position is generated in your browser.')}</p>
    </section>} />
  if (!archive && mode === 'personal') {
    if (!own) return <main className="no-tasks"><section className="card mix-card">{tabs}
      <h2>{t('Aus deinen Partien', 'From your games')}</h2>
      <p>{t('Hier landen deine Fehler und Ungenauigkeiten. Du kannst auch in der Analyse eine Stellung speichern.',
        'Mistakes and inaccuracies appear here. You can also save a position in analysis.')}</p>
      <button onClick={resume}>{t('Zur Partie', 'Back to game')}</button></section></main>
    const next = personal[(personal.indexOf(own) + 1) % personal.length]
    return <Exercise key={own.fen + '-' + round} task={own} engine={engine}
      restart={() => restart(r => r+1)} next={next !== own ? () => setCustom(next.fen) : undefined}
      record={correct => {
        if (correct) update(prev => ({ ...prev, personal: prev.personal?.map(item =>
          item.fen === own.fen ? { ...item, solved: true } : item) }))
      }}
      list={<section className="card log exercises">{tabs}
        <h2>{t('Aus deinen Partien', 'From your games')}<small>{personal.filter(p => p.solved).length} / {personal.length}</small></h2>
        <div className="history">{personal.map((item, i) => <button key={item.fen} aria-pressed={item === own} onClick={() => setCustom(item.fen)}>
          <span>{item.solved ? <Check /> : i+1}</span><span>{item.source === 'analysis' ? t('Analyse', 'Analysis') : item.source === 'Fehler' ? t('Fehler', 'Mistake') : t('Ungenau', 'Inaccuracy')}
            <small>{t('Zug', 'Move')} {item.fen.split(' ')[5]} · {sideName(item.fen.split(' ')[1] === 'w' ? 'w' : 'b', language)}</small></span>
        </button>)}</div>
      </section>} />
  }
  if (!task) return <main className="no-tasks">
    <section className="card">
      <BookOpen />
      <h2>{scoped ? t('Keine Fehler aus dieser Partie', 'No mistakes from this game') : t('Dein Fehlerarchiv ist noch leer', 'Your mistake archive is empty')}</h2>
      <p>{scoped
        ? t('Für diese Partie wurde kein Fehler gespeichert. Im globalen Archiv findest du alle Stellungen.',
          'No mistakes were saved for this game. All saved positions are in the full archive.')
        : t('Hier erscheint jede Stellung, die Stockfish als „Fehler“ bewertet. Du kannst sie dann in einem Zug lösen.',
          'Positions that Stockfish flags as mistakes appear here so you can practice the best move.')}</p>
      <button onClick={scoped ? clearGame : resume}>
        {scoped ? t('Alle Fehler anzeigen', 'Show all mistakes') : t('Zur Partie', 'Back to game')} <ArrowRight />
      </button>
    </section>
  </main>

  const upcoming = archive ? nextReview(filtered, task.fen, now) : undefined
  function record(correct: boolean, hint = false) {
    setNow(Date.now())
    update(prev => {
      if ('best' in task) {
        return practice(prev, task.fen, hint ? 'hint' : correct ? 'correct' : 'wrong')
      }
      if (!correct || prev.completed.includes(task.fen)) return prev
      return { ...prev, completed: [...prev.completed, task.fen] }
    })
  }

  return <Exercise key={`${game ?? ''}-${task.fen}-${round}`} task={task} record={record} engine={engine}
    restart={() => restart(r => r + 1)}
    next={upcoming ? () => select(upcoming.fen) : !archive && tasks.length > 1 ? () => select(tasks[(index + 1) % tasks.length].fen) : undefined}
    list={<section className="card log exercises">
      {!archive && tabs}
      <h2><BookOpen />{archive ? t('Meine Fehler', 'My mistakes') : t('Endspiele & Taktik', 'Endgames & tactics')}
        <small>{archive ? t(`${due} fällig`, `${due} due`) : `${tasks.filter(done).length} / ${tasks.length}`}</small>
      </h2>
      {scoped && <div className="scope">
        <span>{t('Nur diese Partie', 'This game only')}</span>
        <button onClick={clearGame}>{t('Alle Fehler anzeigen', 'Show all mistakes')}</button>
      </div>}
      <div className="history">
        {tasks.map((entry, i) => <button key={entry.fen} aria-pressed={i === index} onClick={() => select(entry.fen)}>
          <span>{done(entry) ? <Check /> : String(i+1).padStart(2, '0')}</span>
          <span>{'best' in entry ? t(categories[i][0], categories[i][1]) : t(entry.title, entry.titleEn)}
            <small>{'best' in entry ? <>
              {moveLabel(entry.played, language)} · {entry.attempts}× {t('geübt', 'tried')} · {dueNow(entry, now) ? t('Jetzt', 'Now')
                : entry.wait ? t(`nach ${entry.wait} weiteren`, `after ${entry.wait} more`)
                : new Date(entry.due!).toLocaleDateString(language, { day: 'numeric', month: 'short' })}</>
              : t(entry.goal, englishGoals[entry.goal])}</small>
          </span>
          {done(entry) && <small>{t('Gemeistert', 'Mastered')}</small>}
        </button>)}
      </div>
    </section>}
  />
}

// Movement tasks show a single piece without kings, which is no legal chess position.
const load = (fen: string) => new Chess(fen, { skipValidation: true })

export function Exercise({ task, record, restart, next, list, label, engine, daily = false, finish = false }: {
  daily?: boolean
  finish?: boolean
  engine?: Props['engine']
  task: Drill | Mistake | LessonTask | Personal
  record: (correct: boolean, hint?: boolean) => void
  restart: () => void
  next?: () => void
  list: React.ReactNode
  label?: string
}) {
  const { language, t } = useLanguage()
  const [game, setGame] = useState(() => load(task.fen))
  const [reply, setReply] = useState<Move>()
  const [last, setLast] = useState<Move>()
  const [promotion, promote] = useState<Move[]>([])
  const [solved, solve] = useState(false)
  const [message, setMessage] = useState<[string, string]>()
  const [level, setLevel] = useState(0)
  const [checking, setChecking] = useState<Move>()
  const mistake = 'best' in task
  const lesson = 'id' in task
  const [stars, setStars] = useState(lesson ? task.stars : undefined)
  const color = 'color' in task ? task.color : task.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const area = useRef<HTMLElement>(null)

  // On small screens the task list sits below the board: bring a new task into view.
  useEffect(() => {
    if (area.current!.getBoundingClientRect().top < 0) area.current!.scrollIntoView()
  }, [])
  const title = mistake ? t('Finde einen starken Zug', 'Find a strong move') : t(task.title, task.titleEn)

  useEffect(() => {
    if (!reply) return
    const timer = setTimeout(() => {
      setGame(new Chess(reply.after))
      setLast(reply)
      setReply(undefined)
      setMessage([`${sideName(reply.color, 'de')} antwortet mit ${notation(reply)}. Setze jetzt matt.`,
        `${sideName(reply.color, 'en')} replies with ${reply.san}. Now find checkmate.`])
    }, 500)
    return () => clearTimeout(timer)
  }, [reply])

  const best = mistake ? task.best : undefined
  const prompt = lesson ? prompts[task.id] : undefined
  const showingHint = level > 0
  const hint = useMemo(() => {
    if (!showingHint || solved || reply || stars) return
    if (mistake) return solution(task)
    return game.moves({ verbose: true }).find(move => {
      const outcome = lesson ? task.check(move, !!last) : checkDrill(task, move, !!last)
      return outcome !== 'wrong' && outcome !== 'stalemate'
    })
  }, [showingHint, solved, reply, stars, mistake, task, game, lesson, last])

  const finishCheck = useEffectEvent((move: Move, correct: boolean, response?: string) => {
    setChecking(undefined)
    record(correct)
    if (!correct) return setMessage(explainAttempt(move, undefined, response))
    setGame(new Chess(move.after))
    setLast(move)
    solve(true)
    setMessage([`${notation(move)} ist ebenfalls eine gute Lösung.`, `${move.san} is also a good solution.`])
  })

  useEffect(() => {
    if (!checking || !best) return
    if (!engine) {
      const timer = setTimeout(() => {
        setChecking(undefined)
        setMessage(['Die Engine ist gerade nicht verfügbar. Versuch es erneut. Dieser Zug zählt nicht.',
          'The engine is unavailable. Try again. This move does not count.'])
      }, 0)
      return () => clearTimeout(timer)
    }
    const root = { fen: checking.before, moves: [] }
    let cancel = engine.search({ ...root, only: best, done(reference) {
      cancel = engine.search({ ...root, only: checking.lan, done(candidate) {
        finishCheck(checking, equivalent(reference, candidate), candidate.pv?.[1])
      } })
    } })
    return () => cancel()
  }, [checking, best, engine])

  function play(options: Move[]) {
    if (solved || reply || checking || !options.length) return
    if (options.length > 1) return promote(options)
    promote([])
    const move = options[0]
    if (lesson && stars) {
      const left = stars.filter(square => square !== move.to)
      // The opponent does not move, so it stays your turn.
      setGame(load(`${move.after.split(' ')[0]} ${color} - - 0 1`))
      setLast(move)
      setStars(left)
      if (left.length) return setMessage(left.length < stars.length
        ? [`Stern eingesammelt! Noch ${left.length}.`, `Star collected! ${left.length} to go.`]
        : [`Weiter zu den Sternen. Noch ${left.length}.`, `Keep going. ${left.length} to go.`])
      record(true)
      solve(true)
      return setMessage([task.success, task.successEn])
    }
    setLevel(0)
    if (mistake && move.lan !== task.best && !move.san.endsWith('#')) {
      setGame(new Chess(game.fen()))
      setChecking(move)
      return
    }
    const outcome = mistake ? 'solved' : lesson ? task.check(move, !!last) : checkDrill(task, move, !!last)
    if (outcome === 'solved') record(true)
    if (outcome === 'wrong' || outcome === 'stalemate') {
      setGame(new Chess(game.fen()))
      if (daily) record(false)
      const goal = lesson ? task.id : !mistake && task.goal === 'Gabel in 1' ? 'knight-fork' : 'mate'
      const twoMoves = !last && (goal === 'ladder' || ('goal' in task && task.goal === 'Matt in 2'))
      setMessage(explainAttempt(move, twoMoves ? 'mate-two' : goal))
      return
    }
    setGame(new Chess(move.after))
    setLast(move)
    if (outcome === 'solved') {
      solve(true)
      setMessage(mistake ? [`${notation(move)} ist der beste Zug.`, `${move.san} is the best move.`]
        : lesson ? [task.success, task.successEn] : task.goal === 'Gabel in 1'
          ? ['Schach! Der König muss ziehen und die Dame geht verloren.', 'Check! The king must move, leaving the queen to be captured.']
          : [`Schachmatt mit ${notation(move)}. Der König hat kein Fluchtfeld mehr.`, `Checkmate with ${move.san}. The king has no escape.`])
    } else {
      setMessage([`Richtig. ${sideName(outcome.color, 'de')} ist am Zug …`, `Correct. ${sideName(outcome.color, 'en')} to move…`])
      setReply(outcome)
    }
  }

  return <main className="training">
    <section ref={area} className="game" aria-label={t('Trainingsbrett', 'Practice board')}>
      <div className="player"><span className="avatar"><BookOpen /></span>{title}
        <span className="sub">{label ?? (mistake ? t('1 Zug', '1 move') : lesson ? undefined : t(task.goal, englishGoals[task.goal]))}</span>
      </div>
      <Board game={game} flipped={color === 'b'} color={color} last={last ?? (lesson ? task.previous : undefined)} play={play} stars={stars} locked={!!checking || solved} hint={level === 4 ? hint : undefined}/>
      <div className="player"><span className="avatar human"><UserRound /></span>{t('Du', 'You')}
        <span className="sub">{sideName(color, language)}</span>
        <span className="turn">{solved ? <CircleCheck /> : <i />}{solved ? t('Gelöst', 'Solved') : reply
          ? `${sideName(reply.color, language)} ${t('am Zug', 'to move')}` : t('Am Zug', 'Your turn')}</span>
      </div>
    </section>
    <aside>
      <section className="card coach">
        <h2><Lightbulb />{'reason' in task ? t('Dein Fehler', 'Your mistake') : 'Coach'}</h2>
        <p>{'source' in task ? t('Rekonstruiere die beste Fortsetzung aus deiner Partie.', 'Find a strong continuation from your game.') : mistake ? `${t('Nach', 'After')} ${moveLabel(task.played, language)}: ${t(task.reason, task.reasonEn ?? 'Stockfish found a better move in this position.')}`
          : prompt ? t(...prompt) : t(task.tip, task.tipEn)}</p>
        <p aria-live="polite">{checking ? t('Stockfish prüft deine Alternative …', 'Stockfish is checking your alternative…')
          : hint ? `${level}/4 · ${lesson && prompt && level === 2 ? t(task.tip, task.tipEn) : t(...clue(hint, level))}` : message ? t(...message) : mistake ? t('Finde eine bessere Fortsetzung.', 'Find a better continuation.')
          : lesson ? t('Spiele deinen Zug auf dem Brett.', 'Play your move on the board.')
          : task.goal === 'Gabel in 1' ? t('Finde die Gabel.', 'Find the fork.') : t(`Ziel: ${task.goal}.`, `Goal: ${englishGoals[task.goal]}.`)}</p>
        {!solved && !checking && !reply && !stars && <button className="hint-step" onClick={() => {
          if ((mistake || daily) && level === 0) record(false, true)
          setLevel((level + 1) % 5)
        }}><Lightbulb />{level === 4 ? t('Ausblenden', 'Hide hint') : level === 3 ? t('Lösung zeigen', 'Show solution')
          : level ? t('Nächster Hinweis', 'Next hint') : t('Hinweis einblenden', 'Show hint')}</button>}
        {solved && 'reason' in task && <small className="review-date">{task.wait ? t(`Wiederholung nach ${task.wait} weiteren Aufgaben`, `Review after ${task.wait} more exercises`)
          : task.due ? t('Nächste Wiederholung am ', 'Next review on ') + new Date(task.due).toLocaleDateString(language) : null}</small>}
      </section>
      {list}
      <div className="actions">
        <button onClick={restart}><RotateCcw />{t('Neustart', 'Restart')}</button>
        {next && <button className="new" disabled={(lesson || daily) && !solved} onClick={next}>{finish ? t('Ergebnis', 'Results') : t('Weiter', 'Next')} <ArrowRight /></button>}
      </div>
    </aside>
    <Promotion options={promotion} play={play} cancel={() => { promote([]); setGame(new Chess(game.fen())) }} />
  </main>
}

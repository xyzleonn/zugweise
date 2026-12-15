import { useEffect, useRef, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { ArrowRight, BookOpen, Check, CircleCheck, Lightbulb, RotateCcw, UserRound } from 'lucide-react'
import Board, { Promotion } from './Board'
import { englishPieces, notation, pieces } from './coach'
import { checkDrill, drills, mastered, mistakeInGame, type Drill, type Mistake, type Progress } from './training'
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
  archive: boolean
  progress: Progress
  update: (change: (prev: Progress) => Progress) => void
  resume: () => void
  // Limits the archive to the mistakes of one finished game.
  game?: string
  clearGame?: () => void
}

export default function Training({ archive, progress, update, resume, game, clearGame }: Props) {
  const { language, t } = useLanguage()
  const { mistakes, completed } = progress
  const filtered = archive && game ? mistakes.flatMap(m => mistakeInGame(m, game)) : mistakes
  const tasks = archive ? filtered : drills
  const done = (task: Drill | Mistake) => 'best' in task ? mastered(task) : completed.includes(task.fen)
  const [selected, select] = useState(() => tasks.find(t => !done(t))?.fen)
  const index = Math.max(0, tasks.findIndex(t => t.fen === selected))
  const task = tasks[index]
  const [round, restart] = useState(0)
  const scoped = !!archive && !!game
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

  function record(correct: boolean) {
    update(prev => {
      if ('best' in task) {
        return { ...prev, mistakes: prev.mistakes.map(m => m.fen === task.fen
          ? { ...m, attempts: m.attempts + 1, solved: m.solved || correct } : m) }
      }
      if (!correct || prev.completed.includes(task.fen)) return prev
      return { ...prev, completed: [...prev.completed, task.fen] }
    })
  }

  return <Exercise key={`${game ?? ''}-${task.fen}-${round}`} task={task} record={record}
    restart={() => restart(r => r + 1)}
    next={tasks.length > 1 ? () => select(tasks[(index + 1) % tasks.length].fen) : undefined}
    list={<section className="card log exercises">
      <h2><BookOpen />{archive ? t('Meine Fehler', 'My mistakes') : t('Endspiele & Taktik', 'Endgames & tactics')}
        <small>{tasks.filter(done).length} / {tasks.length}</small>
      </h2>
      {scoped && <div className="scope">
        <span>{t('Nur diese Partie', 'This game only')}</span>
        <button onClick={clearGame}>{t('Alle Fehler anzeigen', 'Show all mistakes')}</button>
      </div>}
      <div className="history">
        {tasks.map((entry, i) => <button key={entry.fen} aria-pressed={i === index} onClick={() => select(entry.fen)}>
          <span>{done(entry) ? <Check /> : String(i+1).padStart(2, '0')}</span>
          <span>{'best' in entry ? `${sideName(entry.color, language)} · ${moveLabel(entry.played, language)}` : t(entry.title, entry.titleEn)}
            <small>{'best' in entry ? t(`${entry.count}× gespielt · ${entry.attempts}× geübt`, `${entry.count}× played · ${entry.attempts}× practiced`)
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

export function Exercise({ task, record, restart, next, list, label }: {
  task: Drill | Mistake | LessonTask
  record: (correct: boolean) => void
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
  const mistake = 'best' in task
  const lesson = 'id' in task
  const [stars, setStars] = useState(lesson ? task.stars : undefined)
  const color = mistake ? task.color : task.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const area = useRef<HTMLElement>(null)

  // On small screens the task list sits below the board: bring a new task into view.
  useEffect(() => {
    if (area.current!.getBoundingClientRect().top < 0) area.current!.scrollIntoView()
  }, [])
  const title = mistake ? t('Finde den besten Zug', 'Find the best move') : t(task.title, task.titleEn)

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

  function play(options: Move[]) {
    if (solved || reply || !options.length) return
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
    // Any checkmate solves a mistake, even if Stockfish listed a different mating move.
    const outcome = mistake ? move.lan === task.best || move.san.endsWith('#') ? 'solved' : 'wrong'
      : lesson ? task.check(move, !!last) : checkDrill(task, move, !!last)
    if (mistake || outcome === 'solved') record(outcome === 'solved')
    if (outcome === 'wrong' || outcome === 'stalemate') {
      setGame(new Chess(game.fen()))
      setMessage(outcome === 'stalemate' ? ['Patt! Der König hat keinen Zug, steht aber nicht im Schach.',
        'Stalemate! The king has no legal move and is not in check.']
        : mistake ? [`${notation(move)} ist nicht der gesuchte Zug. Versuche es noch einmal.`, `${move.san} is not the best move. Try again.`]
        : [`${notation(move)} führt hier nicht zum Ziel. Versuche es noch einmal.`, `${move.san} does not reach the goal. Try again.`])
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
      <Board game={game} flipped={color === 'b'} color={color} last={last ?? (lesson ? task.previous : undefined)} play={play} stars={stars}/>
      <div className="player"><span className="avatar human"><UserRound /></span>{t('Du', 'You')}
        <span className="sub">{sideName(color, language)}</span>
        <span className="turn">{solved ? <CircleCheck /> : <i />}{solved ? t('Gelöst', 'Solved') : reply
          ? `${sideName(reply.color, language)} ${t('am Zug', 'to move')}` : t('Am Zug', 'Your turn')}</span>
      </div>
    </section>
    <aside>
      <section className="card coach">
        <h2><Lightbulb />{mistake ? t('Dein Fehler', 'Your mistake') : 'Coach'}</h2>
        <p>{mistake ? `${t('Nach', 'After')} ${moveLabel(task.played, language)}: ${t(task.reason, task.reasonEn ?? 'Stockfish found a better move in this position.')}`
          : t(task.tip, task.tipEn)}</p>
        <p aria-live="polite">{message ? t(...message) : mistake ? t('Finde eine bessere Fortsetzung.', 'Find a better continuation.')
          : lesson ? t('Spiele deinen Zug auf dem Brett.', 'Play your move on the board.')
          : task.goal === 'Gabel in 1' ? t('Finde die Gabel.', 'Find the fork.') : t(`Ziel: ${task.goal}.`, `Goal: ${englishGoals[task.goal]}.`)}</p>
      </section>
      {list}
      <div className="actions">
        <button onClick={restart}><RotateCcw />{t('Neustart', 'Restart')}</button>
        {next && <button className="new" disabled={lesson && !solved} onClick={next}>{t('Weiter', 'Next')} <ArrowRight /></button>}
      </div>
    </aside>
    <Promotion options={promotion} play={play} cancel={() => { promote([]); setGame(new Chess(game.fen())) }} />
  </main>
}

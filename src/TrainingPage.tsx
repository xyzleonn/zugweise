import { useEffect, useState } from 'react'
import { Chess, type Color, type Move } from 'chess.js'
import { ArrowRight, BookOpen, Check, CircleCheck, Lightbulb, RotateCcw, UserRound } from 'lucide-react'
import Board, { Promotion } from './Board'
import { notation } from './coach'
import { checkDrill, drills, mastered, type Drill, type Mistake, type Progress } from './training'
import type { LessonTask } from './lessons'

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
  const { mistakes, completed } = progress
  const filtered = archive && game ? mistakes.filter(m => m.game === game) : mistakes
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
      <h2>{scoped ? 'Keine Fehler aus dieser Partie' : 'Dein Fehlerarchiv ist noch leer'}</h2>
      <p>{scoped
        ? 'Für diese Partie wurde kein Fehler gespeichert. Im globalen Archiv findest du alle Stellungen.'
        : 'Hier erscheint jede Stellung, die Stockfish als „Fehler“ bewertet. Du kannst sie dann in einem Zug lösen.'}</p>
      <button onClick={scoped ? clearGame : resume}>
        {scoped ? 'Alle Fehler anzeigen' : 'Zur Partie'} <ArrowRight />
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

  return <Exercise key={`${task.fen}-${round}`} task={task} record={record}
    restart={() => restart(r => r + 1)}
    next={tasks.length > 1 ? () => select(tasks[(index + 1) % tasks.length].fen) : undefined}
    list={<section className="card log exercises">
      <h2><BookOpen />{archive ? 'Meine Fehler' : 'Endspiele & Taktik'}
        <small>{tasks.filter(done).length} / {tasks.length}</small>
      </h2>
      {scoped && <div className="scope">
        <span>Nur diese Partie</span>
        <button onClick={clearGame}>Alle Fehler anzeigen</button>
      </div>}
      <div className="history">
        {tasks.map((t, i) => <button key={t.fen} aria-pressed={i === index} onClick={() => select(t.fen)}>
          <span>{done(t) ? <Check /> : String(i+1).padStart(2, '0')}</span>
          <span>{'best' in t ? `${t.color === 'w' ? 'Weiß' : 'Schwarz'} · ${t.played.slice(0,2)} → ${t.played.slice(2)}` : t.title}
            <small>{'best' in t ? `${t.count}× gespielt · ${t.attempts}× geübt` : t.goal}</small>
          </span>
          {done(t) && <small>Gemeistert</small>}
        </button>)}
      </div>
    </section>}
  />
}

const sideName = (color: Color) => color === 'w' ? 'Weiß' : 'Schwarz'

export function Exercise({ task, record, restart, next, list, label }: {
  task: Drill | Mistake | LessonTask
  record: (correct: boolean) => void
  restart: () => void
  next?: () => void
  list: React.ReactNode
  label?: string
}) {
  const [game, setGame] = useState(() => new Chess(task.fen))
  const [reply, setReply] = useState<Move>()
  const [last, setLast] = useState<Move>()
  const [promotion, promote] = useState<Move[]>([])
  const [solved, solve] = useState(false)
  const [message, setMessage] = useState('')
  const mistake = 'best' in task
  const lesson = 'id' in task
  const color = mistake ? task.color : task.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const title = mistake ? 'Finde den besten Zug' : task.title

  useEffect(() => {
    if (!reply) return
    const timer = setTimeout(() => {
      setGame(new Chess(reply.after))
      setLast(reply)
      setReply(undefined)
      setMessage(`${sideName(reply.color)} antwortet mit ${notation(reply)}. Setze jetzt matt.`)
    }, 500)
    return () => clearTimeout(timer)
  }, [reply])

  function play(options: Move[]) {
    if (solved || reply || !options.length) return
    if (options.length > 1) return promote(options)
    promote([])
    const move = options[0]
    const outcome = mistake ? move.lan === task.best ? 'solved' : 'wrong'
      : lesson ? task.check(move, !!last) : checkDrill(task, move, !!last)
    if (mistake || outcome === 'solved') record(outcome === 'solved')
    if (outcome === 'wrong' || outcome === 'stalemate') {
      setGame(new Chess(game.fen()))
      setMessage(outcome === 'stalemate' ? 'Patt! Der König hat keinen Zug, steht aber nicht im Schach.'
        : mistake ? `${notation(move)} ist nicht der gesuchte Zug. Versuche es noch einmal.`
        : `${notation(move)} führt hier nicht zum Ziel. Versuche es noch einmal.`)
      return
    }
    setGame(new Chess(move.after))
    setLast(move)
    if (outcome === 'solved') {
      solve(true)
      setMessage(mistake ? `${notation(move)} ist der beste Zug.`
        : lesson ? task.success : task.goal === 'Gabel in 1' ? 'Schach! Der König muss ziehen und die Dame geht verloren.'
        : `Schachmatt mit ${notation(move)}. Der König hat kein Fluchtfeld mehr.`)
    } else {
      setMessage(`Richtig. ${sideName(outcome.color)} ist am Zug …`)
      setReply(outcome)
    }
  }

  return <main className="training">
    <section className="game" aria-label="Trainingsbrett">
      <div className="player"><span className="avatar"><BookOpen /></span>{title}
        <span className="sub">{label ?? (mistake ? '1 Zug' : lesson ? undefined : task.goal)}</span>
      </div>
      <Board game={game} flipped={color === 'b'} color={color} last={last} play={play}/>
      <div className="player"><span className="avatar human"><UserRound /></span>Du
        <span className="sub">{color === 'w' ? 'Weiß' : 'Schwarz'}</span>
        <span className="turn">{solved ? <CircleCheck /> : <i />}{solved ? 'Gelöst' : reply ? `${sideName(reply.color)} am Zug` : 'Am Zug'}</span>
      </div>
    </section>
    <aside>
      <section className="card coach">
        <h2><Lightbulb />{mistake ? 'Dein Fehler' : 'Coach'}</h2>
        <p>{mistake ? `Nach ${task.played.slice(0,2)} → ${task.played.slice(2)}: ${task.reason}` : task.tip}</p>
        <p aria-live="polite">{message || (mistake ? 'Finde eine bessere Fortsetzung.' : lesson ? 'Spiele deinen Zug auf dem Brett.'
          : task.goal === 'Gabel in 1' ? 'Finde die Gabel.' : `Ziel: ${task.goal}.`)}</p>
      </section>
      {list}
      <div className="actions">
        <button onClick={restart}><RotateCcw />Neustart</button>
        {next && <button className="new" disabled={lesson && !solved} onClick={next}>Weiter <ArrowRight /></button>}
      </div>
    </aside>
    <Promotion options={promotion} play={play} cancel={() => { promote([]); setGame(new Chess(game.fen())) }} />
  </main>
}

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, BookOpen, Check, ChartNoAxesColumnIncreasing, SlidersHorizontal, Target } from 'lucide-react'
import { helpLabels, type BoardHelp } from './beginner'
import { adjustment, curriculum, dailyPlan, localDay, recordDaily, taskKey, type Pace, type DailyTask } from './daily'
import type { createEngine, Level } from './engine'
import { useLanguage } from './language'
import { drills, mastered, type Progress } from './training'
import { category, themes } from './tutor'
import { Exercise } from './TrainingPage'

interface Props {
  progress: Progress
  update: (change: (prev: Progress) => Progress) => void
  engine?: ReturnType<typeof createEngine>
  pace: Pace
  toggle: () => void
  level: Level
  help: BoardHelp
  play: () => void
}

export default function Today({ progress, update, engine, pace, toggle, level, help, play }: Props) {
  const { language, t } = useLanguage()
  const [day, setDay] = useState(() => new Date())
  const [active, select] = useState<string>()
  const [round, restart] = useState(0)
  useEffect(() => {
    if (active) return
    const refresh = () => {
      const now = new Date()
      setDay(prev => localDay(prev) === localDay(now) ? prev : now)
    }
    const timer = setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [active])
  const { plan, tasks, groups } = useMemo(() => dailyPlan(progress, level, day), [progress, level, day])
  const count = plan.done.length
  const finished = count === tasks.length
  const remaining = plan.keys.find(key => !plan.done.includes(key))
  const index = plan.keys.indexOf(active ?? '')
  const task = tasks[index]
  const title = (item: DailyTask) => {
    if (!('best' in item)) return t(item.title, item.titleEn)
    const [de, en] = category(item)
    return t('Wiederholung · ', 'Review · ') + t(de,en)
  }
  const queue = <section className="card log exercises">
    <h2><BookOpen />{t('Tagesplan', 'Daily plan')}<small>{count} / {tasks.length}</small></h2>
    {active && <div className="scope"><button onClick={() => { select(undefined); setDay(new Date()) }}>{t('Zur Übersicht', 'Overview')}</button></div>}
    <div className="history">{tasks.map((item, i) => {
      const key = taskKey(item)
      const done = plan.done.includes(key)
      return <div key={key} className="plan-row" aria-current={key === (active ?? remaining) ? 'step' : undefined}>
        <span>{done ? <Check /> : String(i+1).padStart(2, '0')}</span>{title(item)}
      </div>
    })}</div>
  </section>

  if (task) return <Exercise key={active + '-' + round} task={task} engine={engine} daily
    label={`${index+1} / ${tasks.length}`} list={queue} finish={index === tasks.length - 1}
    restart={() => restart(r => r+1)}
    record={(correct, hint = false) => update(prev => recordDaily(prev, plan, task, correct, hint))}
    next={() => {
      const now = new Date()
      select(localDay(now) === plan.date ? remaining : undefined)
      setDay(now)
    }} />

  const next = adjustment(pace, level, help)
  const focus = groups.find(g => g.open)
  const independent = plan.done.filter(key => !plan.helped.includes(key)).length
  const reviews = tasks.filter(task => 'best' in task).length
  const metrics = [
    [t('Lernaufgaben', 'Lessons solved'), curriculum.filter(task => progress.learned.includes(task.id)).length, curriculum.length],
    [t('Taktik & Endspiel', 'Tactics & endgames'), progress.completed.length, drills.length],
    [t('Fehler gemeistert', 'Mistakes mastered'), progress.mistakes.filter(mastered).length, progress.mistakes.length],
  ] as const
  const recommendation = next.aid
    ? t(helpLabels[next.aid][0], helpLabels[next.aid][1]) + (next.help[next.aid] ? t(' einschalten', ' on') : t(' ausschalten', ' off'))
    : next.level !== level ? t(`Spielstufe ${next.level}`, `Level ${next.level}`) : t('Einstellungen beibehalten', 'Keep current settings')

  return <main className="today">
    <section className="card daily-hero">
      <div>
        <small>{day.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
        <h1>{finished ? t('Tagesziel erreicht', 'Daily goal reached') : t('Dein Training', 'Your training')}</h1>
        <p>{finished ? t(`${independent} von ${count} Aufgaben direkt ohne Hinweis gelöst.`, `${independent} of ${count} solved first try without hints.`)
          : !reviews ? t(`${tasks.length} Aufgaben aus dem Lernpfad und Taktiktraining`, `${tasks.length} exercises from lessons and tactics`)
          : t(`${reviews} aus deinem Archiv · ${tasks.length - reviews} Lern- und Taktikaufgaben`,
            `${reviews} from your archive · ${tasks.length - reviews} lesson and tactics exercises`)}</p>
        <button className="start" onClick={() => {
          if (finished) return play()
          update(prev => {
            // Another tab may already have started or advanced today's plan.
            const saved = dailyPlan(prev, level, day).plan
            select(saved.keys.find(key => !saved.done.includes(key)))
            return { ...prev, daily: saved }
          })
        }}>{finished ? t('Zur Partie', 'Go to game') : count ? t('Fortsetzen', 'Continue') : t('Training starten', 'Start training')}<ArrowRight /></button>
      </div>
      <div className="daily-ring" style={{ background: `conic-gradient(var(--accent) ${100*count/tasks.length}%, var(--outline) 0)` }}>
        <b>{count} / {tasks.length}</b>
      </div>
    </section>
    {queue}
    <section className="card metrics">
      <h2><ChartNoAxesColumnIncreasing />{t('Dein Fortschritt', 'Your progress')}</h2>
      {metrics.filter(([, , total]) => total > 0).map(([label, value, total]) => <div key={label}>
        <div className="metric-label">{label}<small>{value} / {total}</small></div>
        <progress aria-label={label} value={value} max={total || 1} />
      </div>)}
    </section>
    <section className="card focus">
      <h2><Target />{t('Trainingsschwerpunkt', 'Training focus')}</h2>
      {focus ? <>
        <p>{t('Übe besonders', 'Focus on')} <strong>{t(themes[focus.key][0], themes[focus.key][1])}</strong>. {t('Dieses Motiv kommt bei deinen offenen Fehlern am häufigsten vor.', 'This motif occurs most often among your unmastered mistakes.')}</p>
        {groups.filter(g => g.open).slice(0,3).map(g => <div key={g.key} className="metric-label">
          {t(themes[g.key][0], themes[g.key][1])}<small>{g.weight}× · {g.open} {t('offen', 'open')}</small>
        </div>)}
      </> : <p>{groups.length ? t('Alle archivierten Stellungen sind gemeistert. Wiederhole sie, wenn sie fällig werden.', 'All archived positions are mastered. Review them when due.')
        : t('Spiele eine Partie. Aus deinen Fehlern wählt Zugweise passende Übungen für dich aus.', 'Play a game. Zugweise uses your mistakes to select exercises for you.')}</p>}
    </section>
    <section className="card adapt">
      <h2><SlidersHorizontal />{t('Automatisch anpassen', 'Auto-adjust')}
        <button role="switch" aria-label={t('Automatisch anpassen', 'Auto-adjust')} aria-checked={pace.auto} onClick={toggle} /></h2>
      <p>{t('Bei einer neuen Partie ändert sich höchstens eine Brett-Hilfe oder die Spielstufe. Manuelle Änderungen schalten die Automatik aus.',
        'At the start of a new game, at most one aid or the level changes. Manual changes turn this off.')}</p>
      <details>
        <summary>{t('Wann ändert sich die Schwierigkeit?', 'When does difficulty change?')}</summary>
        <p>{t('Mindestens 17 starke oder solide Züge und höchstens ein Fehler in 20 Zügen? Eine Hilfe fällt weg. Spielst du schon ohne Hilfen, steigt die Stufe. Bei fünf oder mehr Fehlern sinkt die Stufe oder auf Stufe 400 kommt eine Hilfe dazu.',
          'With at least 17 strong or okay moves and at most one mistake in 20 moves, one aid turns off. Without aids, the level increases. Five or more mistakes lower the level or restore an aid at level 400.')}</p>
      </details>
      {pace.grades.length < 20 ? <small>{t(`${pace.grades.length} von 20 Zügen bewertet`, `${pace.grades.length} of 20 moves reviewed`)}</small>
        : <><small>{t(`Letzte 20 Züge · ${next.good} stark oder okay · ${next.errors} Fehler`, `Last 20 moves · ${next.good} strong or okay · ${next.errors} mistakes`)}</small>
          <div className="recommendation">{pace.auto ? t('Nächste Partie', 'Next game') : t('Empfehlung', 'Recommended')} · {recommendation}</div></>}
    </section>
  </main>
}

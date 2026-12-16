import { useState } from 'react'
import { BookOpen, Check } from 'lucide-react'
import { Exercise } from './TrainingPage'
import { lessons } from './lessons'
import type { Progress } from './training'
import { useLanguage } from './language'

export default function LearningPage({ progress, update }: {
  progress: Progress
  update: (change: (prev: Progress) => Progress) => void
}) {
  const { t } = useLanguage()
  const done = (id: string) => progress.learned.includes(id)
  const [chapter, setChapter] = useState(() => Math.max(0, lessons.findIndex(l => l.tasks.some(t => !done(t.id)))))
  const [selected, select] = useState<string>()
  const [round, restart] = useState(0)
  const tasks = lessons[chapter].tasks
  const task = tasks.find(t => t.id === selected) ?? tasks.find(t => !done(t.id)) ?? tasks[0]
  const index = tasks.indexOf(task)
  const next = tasks[index + 1]

  return <Exercise key={`${task.id}-${round}`} task={task} label={`${index + 1} / ${tasks.length}`}
    record={correct => {
      if (!correct) return
      select(task.id)
      update(prev => prev.learned.includes(task.id) ? prev : { ...prev, learned: [...prev.learned, task.id] })
    }}
    restart={() => restart(n => n + 1)}
    next={next ? () => select(next.id) : chapter < lessons.length - 1 ? () => {
      setChapter(chapter + 1)
      select(undefined)
    } : undefined}
    list={<section className="card log exercises">
      <h2><BookOpen />{t('Lernpfad', 'Learning path')}<small>{lessons.filter(l => l.tasks.every(t => done(t.id))).length} / {lessons.length} {t('Lektionen', 'lessons')}</small></h2>
      <div className="history">
        {lessons.map((lesson, i) => <button key={lesson.title} aria-pressed={i === chapter} onClick={() => {
          setChapter(i)
          select(undefined)
        }}>
          <span>{lesson.tasks.every(t => done(t.id)) ? <Check /> : String(i + 1).padStart(2, '0')}</span>
          <span>{t(lesson.title, lesson.titleEn)}<small>{lesson.tasks.filter(t => done(t.id)).length} / {lesson.tasks.length} {t('Aufgaben', 'tasks')}</small></span>
        </button>)}
      </div>
    </section>}
  />
}

import { levels, type Level } from './engine'
import type { BoardHelp } from './beginner'
import { lessons, type LessonTask } from './lessons'
import { drills, dueNow, mastered, positionKey, practice, type Mistake, type Progress, type Drill } from './training'
import { theme, solution, themes } from './tutor'

export type DailyTask = LessonTask | Drill | Mistake
export interface Plan {
  date: string
  keys: string[]
  done: string[]
  helped: string[]
}
export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}

export const curriculum = lessons.flatMap(l => l.tasks)
const focusTasks = {
  mate: ['mate', 'stalemate', 'rank-mate', 'rank-black', 'ladder', 'smother', 'support', 'ladder-black'],
  fork: ['knight-fork', 'win-queen', 'pawn-fork'],
  check: ['give-check', 'escape-block', 'escape-capture', 'skewer', 'skewer-bishop', 'discovery'],
  capture: ['loose', 'win-queen', 'en-passant', 'pin-file', 'pin-diagonal', 'pin-win'],
  protect: ['protect', 'escape', 'loose'],
  king: ['castle', 'escape-move', 'escape-block', 'escape-capture'],
  promotion: ['promotion', 'race', 'square'],
  position: ['center', 'develop', 'castle', 'opposition'],
}

export function weaknesses(mistakes: Mistake[]) {
  const groups = new Map<keyof typeof themes, { count: number, open: number, weight: number }>()
  for (const m of mistakes) {
    const key = theme(solution(m))
    const row = groups.get(key) ?? { count: 0, open: 0, weight: 0 }
    row.count += m.count
    if (!mastered(m)) {
      row.open++
      row.weight += m.count
    }
    groups.set(key, row)
  }
  return [...groups].map(([key, stats]) => ({ key, ...stats }))
    .sort((a,b) => b.weight - a.weight || b.count - a.count)
}

export function taskKey(task: DailyTask) {
  if ('id' in task) return task.id
  return ('best' in task ? 'review:' : 'drill:') + positionKey(task.fen)
}

export function dailyPlan(progress: Progress, level: Level, now = new Date()) {
  const date = localDay(now)
  const groups = weaknesses(progress.mistakes)
  const focus = groups.find(g => g.open)?.key
  const pool = new Map<string, DailyTask>([...curriculum, ...drills, ...progress.mistakes].map(task => [taskKey(task), task]))
  const saved = progress.daily
  if (saved?.date === date && saved.keys.every(key => pool.has(key))) {
    return { plan: saved, tasks: saved.keys.map(key => pool.get(key)!), groups }
  }
  const tasks: DailyTask[] = []
  // The same position can also appear as a lesson or drill. Respect its review date.
  const seen = new Set(progress.mistakes.filter(m => !dueNow(m, now.getTime())).map(m => positionKey(m.fen)))
  function add(items: DailyTask[], limit = 8) {
    for (const task of items) {
      if (!limit || tasks.length === 8) return
      const fen = positionKey(task.fen)
      if (seen.has(fen)) continue
      seen.add(fen)
      tasks.push(task)
      limit--
    }
  }
  const due = progress.mistakes.filter(m => dueNow(m, now.getTime()))
  add(due.sort((a,b) => Number(mastered(a)) - Number(mastered(b)) || b.count - a.count), 3)
  const beginner = level === 400 && lessons[0].tasks.some(task => !progress.learned.includes(task.id))
  const available = curriculum.filter(task => beginner || !task.stars)
  const fresh = available.filter(task => !progress.learned.includes(task.id))
  if (focus && !beginner) {
    const relevant = focusTasks[focus].map(id => pool.get(id)!)
    add(relevant.filter(task => 'id' in task && !progress.learned.includes(task.id)), 2)
    if (relevant.every(task => 'id' in task && progress.learned.includes(task.id))) {
      const offset = now.getDate() % relevant.length
      add([...relevant.slice(offset), ...relevant.slice(0, offset)], 2)
    }
  }
  if (beginner) add(fresh)
  const unfinished = drills.filter(d => !progress.completed.includes(d.fen))
  if (level >= 800) add(unfinished, level >= 1000 ? 3 : 1)
  add(fresh, 4)
  add(due)
  if (level >= 600) add(unfinished)
  // Rotate familiar positions once the course is complete.
  const rotation = now.getDate() % available.length
  const rotated = [...available.slice(rotation), ...available.slice(0, rotation)]
  add(rotated)
  if (tasks.length < 8) {
    // Even an archive containing the entire course should leave a playable plan.
    seen.clear()
    for (const task of tasks) seen.add(positionKey(task.fen))
    add(rotated)
  }
  const plan: Plan = { date, keys: tasks.map(taskKey), done: [], helped: [] }
  return { plan, tasks, groups }
}

export function recordDaily(prev: Progress, plan: Plan, task: DailyTask, correct: boolean, hint: boolean): Progress {
  const current = prev.daily?.date === plan.date ? prev.daily : plan
  const key = taskKey(task)
  if (!current.keys.includes(key) || current.done.includes(key)) return prev
  const daily = { ...current }
  if (!correct && !daily.helped.includes(key)) daily.helped = [...daily.helped, key]
  if (correct) daily.done = [...daily.done, key]
  const next = { ...prev, daily }
  if ('best' in task) return practice(next, task.fen, hint ? 'hint' : correct ? 'correct' : 'wrong')
  if (correct) {
    if ('id' in task) next.learned = [...new Set([...prev.learned, task.id])]
    else next.completed = [...new Set([...prev.completed, task.fen])]
  }
  return next
}

export interface Pace {
  auto: boolean
  last?: string
  grades: string
}
export function recordGrade(pace: Pace, event: string, grade: string): Pace {
  if (!event || pace.last === event) return pace
  const mark = grade === 'Fehler' ? 'x' : grade === 'Ungenau' ? '-' : '+'
  return { ...pace, last: event, grades: (pace.grades + mark).slice(-20) }
}

export function adjustment(pace: Pace, level: Level, help: BoardHelp) {
  const good = pace.grades.split('+').length - 1
  const errors = pace.grades.split('x').length - 1
  const aids = ['safe', 'intent', 'radar'] as const
  const index = levels.indexOf(level)
  const result = { good, errors, level, help, aid: undefined as keyof BoardHelp | undefined }
  if (pace.grades.length < 20) return result
  if (good >= 17 && errors <= 1) {
    const aid = aids.find(id => help[id])
    if (aid) return { ...result, aid, help: { ...help, [aid]: false } }
    return { ...result, level: levels[index + 1] ?? level }
  }
  if (errors >= 5) {
    if (index > 0) return { ...result, level: levels[index - 1] }
    const aid = [...aids].reverse().find(id => !help[id])
    if (aid) return { ...result, aid, help: { ...help, [aid]: true } }
  }
  return result
}

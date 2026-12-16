import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false } })
try {
  const { endangered, freeCapture, losesMaterial } = await server.ssrLoadModule('/src/beginner.ts')
  const { archive, mastered, practice, dueNow, nextReview } = await server.ssrLoadModule('/src/training.ts')
  const { assess } = await server.ssrLoadModule('/src/coach.ts')

  // A defended knight attacked twice: both board aids must agree.
  const game = new Chess('6k1/8/8/1n3n2/8/2P2N2/8/6K1 w - - 0 1')
  const move = game.moves({ verbose: true }).find(m => m.lan === 'f3d4')
  assert.equal(losesMaterial(move), true)
  assert(endangered(new Chess(move.after), 'w').includes('d4'))
  // The radar also works while the player is in check.
  assert.deepEqual(endangered(new Chess('4r1k1/8/8/8/8/8/8/4K2R w - - 0 1'), 'w'), [])

  const radar = fen => endangered(new Chess(fen), 'w')
  // A pinned attacker is no threat ...
  assert.deepEqual(radar('4k3/4n3/8/3P4/8/8/8/4R1K1 w - - 0 1'), [])
  // ... and a pinned defender does not protect.
  assert.deepEqual(radar('6k1/8/8/7b/1b6/5B2/3N4/4K3 w - - 0 1'), ['f3'])
  // Without the pin the knight guards the bishop again.
  assert.deepEqual(radar('6k1/8/8/7b/8/5B2/3N4/4K3 w - - 0 1'), [])
  // A king cannot capture through an x-ray defender.
  assert.deepEqual(radar('8/8/8/8/3k4/3P4/8/3R2K1 w - - 0 1'), [])
  // En passant right after a double step.
  assert(radar('4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1').includes('e4'))

  const free = fen => freeCapture(new Chess(fen))?.lan
  // exd5: the only defender, the knight on f6, is pinned by the bishop.
  assert.equal(free('3k4/6p1/5n2/3p2B1/4P3/8/8/6K1 w - - 0 1'), 'e4d5')
  // Without the pin the knight recaptures.
  assert.equal(free('7k/6p1/5n2/3p2B1/4P3/8/8/6K1 w - - 0 1'), undefined)

  // Every lesson task must be solvable from its position.
  const { lessons } = await server.ssrLoadModule('/src/lessons.ts')
  const tasks = lessons.flatMap(lesson => lesson.tasks)
  assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length)
  for (const task of tasks.filter(task => !task.stars)) {
    const moves = new Chess(task.fen).moves({ verbose: true })
    assert(moves.some(move => task.check(move, false) !== 'wrong' && task.check(move, false) !== 'stalemate'), task.id)
  }
  assert.equal(lessons.length, 12)
  assert.equal(tasks.length, 43)
  const { generateTask } = await server.ssrLoadModule('/src/tactics.ts')
  const positions = new Map()
  for (let i=0; i<6; i++) {
    for (const flip of [.1,.9]) for (let a=0; a<6; a++) for (let b=0; b<6; b++) {
      const sequence = [flip, a/6, b/6]
      const task = generateTask(i, () => sequence.shift())
      positions.set(task.fen, task)
    }
  }
  for (const task of [...positions.values(), ...lessons.slice(8).flatMap(l => l.tasks)]) {
    const game = new Chess(task.fen)
    assert(!game.isGameOver(), task.fen)
    const other = game.turn() === 'w' ? 'b' : 'w'
    const king = game.board().flat().find(p => p?.color === other && p.type === 'k')
    assert(!game.isAttacked(king.square, game.turn()), task.fen)
    assert(game.moves({verbose:true}).some(m => task.check(m,false) === 'solved'), task.fen)
  }
  console.log(positions.size, 'generated positions checked for legality and solutions')
  const stalemate = tasks.find(task => task.id === 'stalemate')
  assert.equal(stalemate.check(new Chess(stalemate.fen).moves({ verbose: true }).find(m => m.lan === 'b1b6')), 'stalemate')
  for (const id of ['escape-move', 'escape-block', 'escape-capture']) {
    assert(new Chess(tasks.find(task => task.id === id).fen).inCheck(), id)
  }

  const played = new Chess().move('f3')
  const best = new Chess().move('e4')
  const review = { played, best, text: 'x', textEn: 'x' }
  let progress = archive({ mistakes: [], completed: [], learned: [] }, review, 'one', 'a')
  const { equivalent, category, explainAttempt } = await server.ssrLoadModule('/src/tutor.ts')
  const day = 86400000
  const fen = played.before
  const first = practice(progress, fen, 'correct', 0)
  assert.equal(first.mistakes[0].due, 3 * day)
  assert.equal(mastered(first.mistakes[0]), false)
  const early = practice(first, fen, 'correct', day)
  assert.equal(early.mistakes[0].streak, 1)
  assert.equal(dueNow(early.mistakes[0], 3 * day - 1), false)
  const second = practice(early, fen, 'correct', 3 * day)
  assert.equal(second.mistakes[0].due, 10 * day)
  const third = practice(second, fen, 'correct', 10 * day)
  assert.equal(third.mistakes[0].due, 40 * day)
  assert(mastered(third.mistakes[0]))
  const helped = practice(practice(progress, fen, 'hint', 0), fen, 'correct', 0)
  assert.equal(helped.mistakes[0].due, day)
  assert(!mastered(helped.mistakes[0]))
  const queue = ['a', 'b', 'c', 'd'].map(fen => ({ ...progress.mistakes[0], fen }))
  let session = practice({ ...progress, mistakes: queue }, 'a', 'wrong', 0)
  session = practice(session, 'a', 'correct', 0)
  for (const id of ['b', 'c', 'd']) {
    assert.equal(nextReview(session.mistakes, undefined, 0).fen, id)
    session = practice(session, id, 'correct', 0)
  }
  assert.equal(nextReview(session.mistakes, undefined, 0).fen, 'a')
  assert.equal(practice(session, 'a', 'correct', 0).mistakes[0].due, 3 * day)
  assert(equivalent({ cp: 50 }, { cp: 30 }))
  assert(!equivalent({ cp: 50 }, { cp: 29 }))
  assert(!equivalent({ mate: 2 }, { mate: 3 }))
  assert(!equivalent({ mate: 2 }, { cp: 1500 }))
  assert(equivalent({ mate: -2 }, { mate: -3 }))
  assert.equal(category({ fen: '3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1', best: 'e5f7' })[0], 'Gabel')
  assert.match(explainAttempt(new Chess().move('Nf3'), 'center')[0], /guter Entwicklungszug/)
  const { dailyPlan, recordDaily, adjustment, recordGrade } = await server.ssrLoadModule('/src/daily.ts')
  const today = new Date(2026, 11, 16, 23, 59)
  const tomorrow = new Date(2026, 11, 17)
  const fork = { ...progress.mistakes[0], fen: '3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1',
    best: 'e5f7', played: 'e5d3', count: 4 }
  const user = { ...progress, mistakes: [...progress.mistakes, fork] }
  const daily = dailyPlan(user, 800, today)
  assert.equal(daily.groups[0].key, 'fork')
  assert.equal(daily.tasks[0], fork)
  assert(daily.plan.keys.includes('pawn-fork'))
  assert.equal(new Set(daily.tasks.map(t => t.fen.split(' ').slice(0,4).join(' '))).size, 8)
  const reviewed = recordDaily(user, daily.plan, fork, true, false)
  assert.equal(reviewed.mistakes[1].streak, 1)
  assert.deepEqual(dailyPlan(reviewed, 400, today).plan.keys, daily.plan.keys)
  assert.equal(dailyPlan(reviewed, 800, tomorrow).plan.done.length, 0)
  assert(!dailyPlan(reviewed, 800, tomorrow).tasks.some(t => t.fen === fork.fen))
  const off = { safe: false, radar: false, intent: false }
  const high = { auto: true, grades: '+'.repeat(20) }
  const low = { auto: true, grades: '+'.repeat(15) + 'xxxxx' }
  assert.equal(adjustment(high, 800, off).level, 1000)
  assert.equal(adjustment(low, 800, off).level, 600)
  assert.equal(adjustment(low, 400, off).aid, 'radar')
  assert.equal(adjustment(high, 1200, off).level, 1200)
  const recorded = recordGrade({ auto: true, grades: '' }, 'one', 'Stark')
  assert.equal(recordGrade(recorded, 'one', 'Stark').grades, '+')
  assert.equal(adjustment(recorded, 800, off).level, 800)
  console.log('Personalization, midnight, adjustment thresholds and event deduplication OK')
  console.log('Scheduling, hints, tactical categories and equivalent moves OK')
  assert.equal(mastered({ ...progress.mistakes[0], attempts: 9 }), false, 'failed attempts do not master')
  progress.mistakes[0].solved = true
  assert.equal(mastered(archive(progress, review, 'one', 'a').mistakes[0]), true, 're-analysis keeps it')
  assert.equal(mastered(archive(progress, review, 'two', 'b').mistakes[0]), false, 'repeating reopens it')

  const mateInOne = assess(played, { move: 'e2e4', cp: 30 }, { move: 'e7e5', cp: 100000, mate: 1, pv: ['e7e5'] })
  assert.match(mateInOne.text, /Matt in 1 Zug\./)
  console.log('Board aids, mastery and coach wording OK')
} finally {
  await server.close()
}

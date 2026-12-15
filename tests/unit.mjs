import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false } })
try {
  const { endangered, freeCapture, losesMaterial } = await server.ssrLoadModule('/src/beginner.ts')
  const { archive, mastered } = await server.ssrLoadModule('/src/training.ts')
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
  const stalemate = tasks.find(task => task.id === 'stalemate')
  assert.equal(stalemate.check(new Chess(stalemate.fen).moves({ verbose: true }).find(m => m.lan === 'b1b6')), 'stalemate')
  for (const id of ['escape-move', 'escape-block', 'escape-capture']) {
    assert(new Chess(tasks.find(task => task.id === id).fen).inCheck(), id)
  }

  const played = new Chess().move('f3')
  const best = new Chess().move('e4')
  const review = { played, best, text: 'x', textEn: 'x' }
  let progress = archive({ mistakes: [], completed: [], learned: [] }, review, 'one', 'a')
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

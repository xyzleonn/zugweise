import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'

const base = process.env.ZUGWEISE_URL ?? 'http://localhost:4173/'
const browser = await chromium.launch()
const errors = []
const sessionKey = 'zugweise:session:v1'
const archiveKey = 'zugweise:training:v1'
const opening = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4'
const after = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
const savedMoves = page => after(page, sessionKey).then(session => session.moves)

async function open({ opening = '', mobile = false, ...preferences } = {}) {
  const chess = new Chess()
  const moves = opening ? opening.split(' ').map(san => chess.move(san).lan) : []
  const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } })
  page.on('pageerror', error => errors.push(`page: ${error.message}`))
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`) })
  page.on('response', response => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`) })
  await page.addInitScript(({ sessionKey, moves, preferences }) => {
    if (!localStorage.getItem(sessionKey)) localStorage.setItem(sessionKey, JSON.stringify({
      moves, color: 'w', choice: 'w', level: 800, coach: true, event: '', ...preferences,
    }))
  }, { sessionKey, moves, preferences })
  const response = await page.goto(base)
  assert.equal(response.status(), 200)
  await page.getByText('Engine bereit', { exact: true }).waitFor()
  return page
}

async function move(page, from, to) {
  const board = page.locator('cg-board')
  await board.scrollIntoViewIfNeeded()
  // Chessground drops its cached position on the scroll event, one frame later.
  await page.waitForTimeout(100)
  const { x, y, width, height } = await board.boundingBox()
  for (const square of [from, to]) {
    await page.mouse.click(x + (square.charCodeAt(0) - 96.5) * width / 8, y + (8.5 - Number(square[1])) * height / 8)
  }
}

try {
  const coaching = await open({ opening, help: { radar: true, safe: true, intent: true } })
  await coaching.locator('square.unguarded').first().waitFor()
  await move(coaching, 'e1', 'g1')
  await coaching.getByText('O-O · Fehler', { exact: true }).waitFor()
  assert.equal((await savedMoves(coaching)).length, 19, 'coach should pause before the reply')
  assert.equal(await coaching.getByRole('button', { name: 'Hinweis einblenden' }).count(), 1)
  await coaching.getByRole('button', { name: 'Auf Englisch wechseln' }).click()
  await coaching.getByText('O-O · Mistake', { exact: true }).waitFor()
  assert.match(await coaching.locator('.coach > p').innerText(), /captures your knight/)
  await coaching.getByRole('button', { name: 'Analyze' }).click()
  await coaching.locator('.critical button').click()
  await coaching.getByText('Played · O-O', { exact: false }).waitFor()
  await coaching.getByRole('button', { name: 'Back to game' }).click()
  await coaching.getByRole('button', { name: 'Show hint' }).click()
  await coaching.getByText(/Position before your move:/).waitFor()
  for (const name of ['Next hint', 'Next hint', 'Show solution']) {
    assert.equal(await coaching.locator('svg.arrow').count(), 0)
    await coaching.getByRole('button', { name }).click()
  }
  assert.equal(await coaching.locator('svg.arrow').count(), 1)
  assert.equal((await savedMoves(coaching)).length, 19, 'hint must not change the game')
  await coaching.getByRole('button', { name: 'Try the move again' }).click()
  await coaching.getByText(/It is your turn again/).waitFor()
  assert.equal((await savedMoves(coaching)).length, 18)
  await move(coaching, 'f3', 'h4')
  await coaching.getByText('Nh4 · Inaccuracy', { exact: true }).waitFor()
  await coaching.getByRole('button', { name: 'Keep playing' }).click()
  await coaching.waitForFunction(key => JSON.parse(localStorage.getItem(key)).moves.length === 20, sessionKey)
  await coaching.getByRole('button', { name: 'My mistakes', exact: true }).click()
  await coaching.getByText(/captures your knight/).waitFor()
  assert.equal((await after(coaching, archiveKey)).mistakes.length, 1)
  assert.equal((await after(coaching, archiveKey)).personal.length, 1)
  await coaching.reload()
  await coaching.getByText('Engine ready', { exact: true }).waitFor()
  assert.equal((await savedMoves(coaching)).length, 20)
  assert.equal(await coaching.locator('html').getAttribute('lang'), 'en')
  await coaching.close()
  console.log('Coach: Fehlerpause, Sprachwechsel, Hinweis, Wiederholung, Weiterspielen, Archiv und Reload OK')

  const unassisted = await open({ opening, coach: false })
  await move(unassisted, 'e1', 'g1')
  await unassisted.waitForFunction(key => JSON.parse(localStorage.getItem(key)).moves.length === 20, sessionKey)
  assert.equal(await unassisted.locator('.correction').count(), 0)
  assert.equal((await after(unassisted, archiveKey)).mistakes.length, 1)
  await unassisted.close()
  console.log('Coach aus: Gegner antwortet ohne Pause; Fehler wird trotzdem gespeichert')

  const mate = await open({ opening: 'e4 e5 Qh5 Nc6 Bc4 Nf6', mobile: true })
  await move(mate, 'h5', 'f7')
  await mate.getByText('Schachmatt – du gewinnst!', { exact: true }).waitFor()
  await mate.getByText('Dxf7# · Stark', { exact: true }).waitFor()
  await mate.getByRole('button', { name: 'Auf Englisch wechseln' }).click()
  await mate.getByText('Checkmate — you win!', { exact: true }).waitFor()
  await mate.getByRole('button', { name: 'New game', exact: true }).click()
  await mate.getByText('No moves yet', { exact: true }).waitFor()
  await mate.getByRole('button', { name: 'Learn', exact: true }).click()
  await mate.getByRole('button', { name: /Piece values/ }).click()
  await move(mate, 'e4', 'd5')
  await mate.getByText('Correct: your pawn wins 1 point.', { exact: true }).waitFor()
  assert.equal(await mate.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await mate.close()
  console.log('Mobil: Matt, Partie-Fazit, neue Partie, Englisch und Lernaufgabe OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}

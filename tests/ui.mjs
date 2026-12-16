import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.ZUGWEISE_URL ?? 'http://localhost:4173/'
const key = 'zugweise:training:v1'
const browser = await chromium.launch()
const errors = []

async function open(context, { welcome = false } = {}) {
  const page = await context.newPage()
  if (!welcome) await page.addInitScript(() => localStorage.setItem('zugweise:welcome:v1', 'done'))
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(url)
  await page.getByText('Engine bereit', { exact: true }).waitFor()
  return page
}
const fresh = () => browser.newContext({ viewport: { width: 1440, height: 900 } })
async function click(page, ...squares) {
  const { x, y, width } = await page.locator('cg-board').boundingBox()
  for (const square of squares) {
    await page.mouse.click(x + (square.charCodeAt(0) - 96.5) * width / 8, y + (8.5 - Number(square[1])) * width / 8)
  }
}
async function mistakes(page, fen, played, best) {
  await page.evaluate(([key, entry]) => localStorage.setItem(key, JSON.stringify({ mistakes: [entry] })),
    [key, { fen, color: 'w', played, best, reason: 'x', count: 1, attempts: 0, solved: false, event: 'e' }])
  await page.reload()
  await page.getByRole('button', { name: 'Meine Fehler', exact: true }).click()
}

try {
  let context = await fresh()
  let page = await open(context)
  await mistakes(page, '6k1/5ppp/8/8/8/8/8/RR4K1 w - - 0 1', 'g1f1', 'a1a8')
  await click(page, 'b1', 'b8')
  await page.getByText('Tb8# ist der beste Zug.').waitFor()

  // Two different forced mates in two. Compare both with real Stockfish.
  await mistakes(page, '6k1/8/5K2/8/8/8/8/3Q4 w - - 0 1', 'd1a1', 'f6g6')
  await page.getByText('Engine bereit', { exact: true }).waitFor()
  await click(page, 'd1', 'd7')
  await page.getByText(/ebenfalls eine gute Lösung/).waitFor({ timeout: 8000 })
  const entry = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).mistakes[0], key)
  assert.equal((await entry()).streak, 1)
  await page.getByRole('button', { name: 'Neustart' }).click()
  await click(page, 'd1', 'a1')
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).mistakes[0].attempts === 2, key)
  assert.equal((await entry()).solved, false)
  for (const name of ['Hinweis einblenden', 'Nächster Hinweis', 'Nächster Hinweis', 'Lösung zeigen']) {
    assert.equal(await page.locator('svg.arrow').count(), 0)
    await page.getByRole('button', { name }).click()
  }
  assert.equal(await page.locator('svg.arrow').count(), 1)
  await click(page, 'f6', 'g6')
  await page.getByText('Gelöst', { exact: true }).waitFor()
  await page.setViewportSize({ width: 320, height: 700 })
  await page.waitForTimeout(250)
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1440, height: 900 })
  assert.equal((await entry()).streak, 0)
  assert.ok(Math.abs((await entry()).due - Date.now() - 86400000) < 60000)
  console.log('Alternative forced mate, wrong move and assisted review OK')

  await mistakes(page, '7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7a8n', 'a7a8q')
  await page.getByText('a7 → a8 (Springer)').first().waitFor()
  await click(page, 'a7', 'a8')
  await page.getByRole('button', { name: 'Abbrechen' }).click()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await click(page, 'a7', 'a8')
  await page.getByRole('button', { name: 'Dame', exact: true }).click()
  await page.getByText('a8=D+ ist der beste Zug.').waitFor()
  await context.close()
  console.log('Alternative mate and promotion dialog OK')

  context = await fresh()
  const first = await open(context)
  const second = await open(context)
  for (const tab of [first, second]) await tab.getByRole('button', { name: 'Lernen', exact: true }).click()
  await first.getByRole('button', { name: /Figurenwerte/ }).click()
  await click(first, 'e4', 'd5')
  await first.getByText('Richtig: Dein Bauer gewinnt 1 Punkt.').waitFor()
  await second.getByRole('button', { name: /Drei goldene/ }).click()
  await click(second, 'g1', 'f3')
  await second.getByText(/guter Entwicklungszug/).waitFor()
  await second.waitForTimeout(300)
  await click(second, 'e2', 'e4')
  await second.getByText(/Gut: Du besetzt das Zentrum/).waitFor()
  assert.deepEqual(await second.evaluate(key => JSON.parse(localStorage.getItem(key)).learned, key), ['pawn', 'center'])
  await context.close()
  console.log('Two tabs keep both results')

  context = await fresh()
  page = await open(context, { welcome: true })
  await page.getByRole('button', { name: 'Nein, bring es mir bei' }).click()
  // Every new task, in order, with one solving line each.
  const lines = [
    'a1 a5 a5 e5', 'c1 f4 f4 d6', 'd1 d5 d5 g8 g8 g2', 'e1 e2 e2 f3', 'b1 c3 c3 e4 e4 f6', 'e2 e4 e4 e5 e5 e6',
    'a1 a8', 'e1 d2', 'e4 b1', 'e5 a1', 'g1 g7', 'b1 b7', 'e5 d6', 'e7 e8',
  ]
  for (const [i, line] of lines.entries()) {
    const squares = line.split(' ')
    for (let move = 0; move < squares.length; move += 2) {
      await click(page, squares[move], squares[move + 1])
      await page.waitForTimeout(250)
    }
    if (await page.locator('dialog[open]').count()) await page.getByRole('button', { name: 'Dame', exact: true }).click()
    await page.getByText('Gelöst', { exact: true }).waitFor()
    // The captures chapter in between is covered by the other checks.
    if (i === 5) await page.getByRole('button', { name: /Schach, Matt, Patt/ }).click()
    else if (i < lines.length - 1) await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Partie', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: '400', exact: true }).getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.board-help input:checked').count(), 3)
  await page.reload()
  await page.getByText('Engine bereit', { exact: true }).waitFor()
  assert.equal(await page.locator('dialog[open]').count(), 0, 'the question is asked once')
  await context.close()
  console.log('First visit: beginner path and all new lessons OK')

  context = await fresh()
  page = await open(context)
  await page.locator('.board').focus()
  for (const press of ['Enter', 'ArrowUp', 'ArrowUp', 'Enter']) await page.keyboard.press(press)
  await page.locator('.row').getByText('e4', { exact: true }).waitFor()
  await page.locator('.row b:last-child:not(:empty)').waitFor()

  let asked = 0
  page.once('dialog', dialog => { asked++; dialog.dismiss() })
  await page.getByRole('button', { name: 'Neue Partie', exact: true }).click()
  assert.equal(await page.locator('.row').count(), 1, 'cancel keeps the game')
  page.once('dialog', dialog => { asked++; dialog.accept() })
  await page.getByRole('button', { name: 'Neue Partie', exact: true }).click()
  await page.getByText('Noch keine Züge').waitFor()
  assert.equal(asked, 2)
  console.log('Keyboard move and new-game confirmation OK')

  await page.setViewportSize({ width: 390, height: 700 })
  await page.getByRole('button', { name: 'Lernen', exact: true }).click()
  await page.getByRole('button', { name: /Sonderregeln/ }).click()
  await page.waitForTimeout(200)
  assert((await page.locator('section.game').boundingBox()).y >= -1, 'the chosen task is in view')
  await page.getByRole('button', { name: 'Partie', exact: true }).click()

  for (const width of [1440, 1024, 916, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    // Chessground resizes on the next frames.
    await page.waitForTimeout(300)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? []
      : [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth).map(e => `${e.tagName}.${e.getAttribute('class')}`))
    assert.deepEqual(wide, [], `overflow at ${width}px`)
    if (width <= 915) {
      const sizes = await page.locator('cg-board piece').evaluateAll(pieces =>
        pieces.map(piece => getComputedStyle(piece).backgroundSize))
      assert.equal(sizes.length, 32)
      assert(sizes.every(size => size === '100% 100%'), 'Mobile SVGs fill each tile without inset resampling')
    }
  }
  assert.deepEqual(errors, [])
  console.log('No horizontal overflow, no console or CSP errors')
} finally {
  await browser.close()
}

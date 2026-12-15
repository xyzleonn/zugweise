import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.ZUGWEISE_URL ?? 'http://localhost:4173/'
const key = 'zugweise:training:v1'
const browser = await chromium.launch()
const errors = []

async function open(context) {
  const page = await context.newPage()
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
  await click(first, 'e4', 'd5')
  await first.getByText('Richtig: Dein Bauer gewinnt 1 Punkt.').waitFor()
  await second.getByRole('button', { name: /Drei goldene/ }).click()
  await click(second, 'e2', 'e4')
  await second.getByText(/Gut: Du besetzt das Zentrum/).waitFor()
  assert.deepEqual(await second.evaluate(key => JSON.parse(localStorage.getItem(key)).learned, key), ['pawn', 'center'])
  await context.close()
  console.log('Two tabs keep both results')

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

  for (const width of [1440, 1024, 916, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    // Chessground resizes on the next frames.
    await page.waitForTimeout(300)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? []
      : [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth).map(e => `${e.tagName}.${e.getAttribute('class')}`))
    assert.deepEqual(wide, [], `overflow at ${width}px`)
  }
  assert.deepEqual(errors, [])
  console.log('No horizontal overflow, no console or CSP errors')
} finally {
  await browser.close()
}

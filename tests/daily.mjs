import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.setDefaultTimeout(5000)
const button = name => page.getByRole('button', { name, exact: true })
const session = 'zugweise:session:v1'
const read = key => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
try {
  await page.goto(process.env.ZUGWEISE_URL)
  await button('Nein, bring es mir bei').click()
  await page.getByText('Engine bereit', { exact: true }).waitFor()
  await button('Heute').click()
  assert.equal(await page.locator('.plan-row').count(), 8)
  for (const width of [1440, 1024, 916, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow at ' + width)
    if (process.env.DAILY_PREVIEW && [1440,390].includes(width)) {
      await page.screenshot({path: process.env.DAILY_PREVIEW + '/' + width + '.png', fullPage: true})
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await button('Training starten').click()
  const lines = ['a1 a5 a5 e5', 'c1 f4 f4 d6', 'd1 d5 d5 g8 g8 g2', 'e1 e2 e2 f3', 'b1 c3 c3 e4 e4 f6', 'e2 e4 e4 e5 e5 e6', 'e4 d5', 'e4 d6']
  for (const [i,line] of lines.entries()) {
    if (i === 1) {
      await page.reload()
      await button('Heute').click()
      await button('Fortsetzen').click()
    }
    if (i === 6) await button('Hinweis einblenden').click()
    const {x,y,width} = await page.locator('cg-board').boundingBox()
    for (const [j,s] of line.split(' ').entries()) {
      await page.mouse.click(x+(s.charCodeAt(0)-96.5)*width/8,y+(8.5-s[1])*width/8)
      if (j % 2) await page.waitForTimeout(220)
    }
    await button(i === 7 ? 'Ergebnis' : 'Weiter').click()
  }
  await page.getByText(/7 von 8 Aufgaben direkt/).waitFor()
  assert.equal((await read('zugweise:training:v1')).learned.length, 8)
  await page.evaluate(key => {
    const data = JSON.parse(localStorage.getItem(key))
    data.pace = { auto: false, grades: '+'.repeat(20) }
    localStorage.setItem(key, JSON.stringify(data))
  }, session)
  await page.reload()
  await button('Heute').click()
  await page.getByText(/Sichere Züge ausschalten/).waitFor()
  await page.getByRole('switch', { name: 'Automatisch anpassen' }).click()
  await button('Zur Partie').click()
  assert.equal(await page.locator('.board-help input:checked').count(), 3)
  await button('Neue Partie').click()
  assert.equal(await page.locator('.board-help input:checked').count(), 2)
  await button('600').click()
  await button('Heute').click()
  assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'false')
  await button('Auf Englisch wechseln').click()
  await page.getByText('Daily goal reached').waitFor()
  assert.deepEqual(errors, [])
  console.log('Daily plan, resume, results, adaptation and manual override OK')
} finally {
  await browser.close()
}

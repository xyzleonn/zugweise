import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { Chess } from 'chess.js'

const browser = await chromium.launch()
const url = process.env.ZUGWEISE_URL ?? 'http://localhost:4173/'
const sessionKey = 'zugweise:session:v1'
const archiveKey = 'zugweise:training:v1'
const opening = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4'
const replay = line => {
  const game = new Chess()
  return line.split(' ').map(san => game.move(san).lan)
}

async function open(page, game, moves, notes = {}) {
  await page.addInitScript(({ sessionKey, game, moves, notes }) => {
    if (new URL(location.href).searchParams.get('game') === game) {
      localStorage.setItem(sessionKey, JSON.stringify({
        moves, notes, game, level: 800, coach: true, color: 'w', event: '', help: { intent: true },
      }))
    }
  }, { sessionKey, game, moves, notes })
  const response = await page.goto(`${url}?game=${game}&check=${Date.now()}`)
  assert.equal(response.status(), 200)
  await page.getByText('Engine bereit', { exact: true }).waitFor()
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  if (process.argv.includes('coach')) {
    await open(page, 'coach', replay(`${opening} Ne5 Bd6`))
    await page.getByText('Se5 · Stark').waitFor()
    assert.match(await page.locator('.coach > p').innerText(), /Nach deinem Zug.*Se5/s)
    assert.match(await page.locator('.coach-notes').innerText(), /Nach Stockfishs Antwort.*Ld6/s)
    await page.waitForFunction(() => {
      const log = document.querySelector('.log .history')
      return log.scrollHeight - log.scrollTop <= log.clientHeight + 1
    })
    await page.getByRole('button', { name: 'Auf Englisch wechseln' }).click()
    assert.match(await page.locator('.coach > p').innerText(), /After your move.*Ne5/s)
    assert.match(await page.locator('.coach-notes').innerText(), /After Stockfish’s reply.*Bd6/s)
    console.log('The move review and the current threat name their distinct positions in both languages.')
  } else {
    for (const id of ['a', 'b']) {
      await open(page, id, replay(opening))
      const { x, y, width } = await page.locator('cg-board').boundingBox()
      for (const file of [4, 6]) await page.mouse.click(x + (file + 0.5) * width / 8, y + 7.5 * width / 8)
      await page.getByText('O-O · Fehler').waitFor()
      await page.waitForFunction(({ archiveKey, count }) =>
        JSON.parse(localStorage.getItem(archiveKey))?.mistakes[0]?.count === count,
      { archiveKey, count: id === 'a' ? 1 : 2 })
    }
    const mate = new Chess()
    mate.move('e4')
    mate.move('e5')
    const move = mate.move('Qh5')
    const noteKey = `${move.before.split(' ').slice(0, 4).join(' ')}|${move.lan}`
    const finished = replay('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#')
    for (const id of ['a', 'b']) {
      await open(page, id, finished, {
        [noteKey]: { grade: 'Fehler', loss: 180, san: 'Dh5', text: 'Test fixture for the summary entry point.' },
      })
      await page.getByRole('button', { name: 'Fehler dieser Partie jetzt üben' }).click()
      assert.equal(await page.locator('.exercises .history button').count(), 1, `game ${id} keeps its archive entry`)
      await page.getByText('Nur diese Partie').waitFor()
      await page.getByRole('button', { name: 'Alle Fehler anzeigen' }).click()
      assert.equal(await page.locator('.exercises .history button').count(), 1, 'global archive deduplicates the mistake')
    }
    console.log('Both games open the same archived mistake through the game summary.')
  }
} finally {
  await browser.close()
}

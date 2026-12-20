// T4 markers and composer: hover outline with label, marker + composer at the click, pin states, hover link, send error,
// read-only review. Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs t4
import { makeChecker } from './helpers.mjs'

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#1e1e1e}header{padding:28px 32px;background:#1e1e1e;color:#fff}h1{margin:0;font-size:28px}main{padding:24px 32px}.card{border:1px solid #e1e1e1;border-radius:12px;padding:16px;margin:0 0 16px;height:120px}button{padding:10px 16px;border-radius:8px;border:0;background:#0d6fd6;color:#fff;font:inherit}</style></head><body><header><h1 id="t">Pricing that scales</h1></header><main><p id="intro">Intro paragraph that explains what this page is for.</p><div class="card"><b>Card 1</b><p>Body text of card 1.</p></div><button id="cta">Start free</button></main></body></html>`

export async function run({ page, shot, B, api }) {
  const { ok, done } = makeChecker()
  const mk = await api('/api/artifacts', { title: 'Marker test', files: [{ path: 'index.html', content: PAGE }] })
  const id = mk.id
  // One older thread so the next free number is 2.
  await api(`/api/view/${id}/comments`, { body: 'First thread on the intro', board: 'index.html', anchor: { selector: '#intro', tag: 'p', text: 'Intro paragraph', rel: { x: .5, y: .5 }, click: { x: 200, y: 120 } }, version: 1 })
  await page.goto(`${B}/a/${id}`)
  await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(1200)
  await page.click('button:has-text("Review")'); await page.waitForTimeout(700)
  const f = page.frameLocator('iframe').first()

  // --- hover outline with element and size ---------------------------------------------------------------------
  await f.locator('#t').hover()
  await page.waitForTimeout(300)
  const label = await page.frames().find(fr => fr !== page.mainFrame() && fr.url().includes('/f/'))?.evaluate(() => {
    const tip = [...document.querySelectorAll('[data-hub-overlay]')].find(e => /·/.test(e.textContent))
    const box = [...document.querySelectorAll('[data-hub-overlay]')].find(e => e !== tip && e.style.borderTopWidth === '2px')
    return { text: tip?.textContent ?? '', border: box ? getComputedStyle(box).borderTopColor : '' }
  })
  ok('hover names the element and its size', /^h1 · \d+ × \d+$/.test(label?.text ?? ''), JSON.stringify(label))
  ok('the outline is azure, not the old orange', label?.border === 'rgb(13, 111, 214)', label?.border)
  await shot('t4-01-hover-outline')

  // --- click: marker with the next free number, composer at the marker ------------------------------------------
  await f.locator('#t').click({ position: { x: 120, y: 14 } })
  await page.waitForSelector('[role="dialog"][aria-label="New comment"]')
  const draftPin = page.locator('[data-pin-draft]')
  ok('the unsent marker carries the next free number', (await draftPin.textContent()).trim() === '2', await draftPin.textContent())
  ok('and says it is not sent', (await draftPin.getAttribute('aria-label')) === 'Comment 2, not sent yet')
  const pinBox = await draftPin.boundingBox(), dlgBox = await page.locator('[role="dialog"][aria-label="New comment"]').boundingBox()
  ok('the composer opens next to the marker', Math.abs(dlgBox.x - (pinBox.x + pinBox.width)) < 60 && dlgBox.y < pinBox.y + pinBox.height + 20, JSON.stringify({ pinBox, dlgBox }))
  ok('the composer has focus', await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'))
  ok('the send button is disabled while the text is empty', await page.locator('[role="dialog"] button:has-text("Comment")').isDisabled())
  await page.keyboard.press('Control+Enter'); await page.waitForTimeout(300)
  ok('Ctrl+Enter on an empty text sends nothing', (await api(`/api/view/${id}/comments`)).length === 1)
  ok('the shortcuts are written under the field', /Esc.*discards.*Enter.*sends/s.test(await page.textContent('[data-keys]')), await page.textContent('[data-keys]'))
  await shot('t4-02-marker-composer-empty')

  // --- Esc discards -----------------------------------------------------------------------------------------------
  await page.fill('[role="dialog"] textarea', 'Throw this away')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok('Esc discards the marker and the composer', (await page.locator('[role="dialog"][aria-label="New comment"]').count()) === 0 && (await page.locator('[data-pin-draft]').count()) === 0)
  ok('nothing was saved', (await api(`/api/view/${id}/comments`)).length === 1)

  // --- send error keeps the text, Retry sends it -----------------------------------------------------------------------
  await f.locator('#t').click({ position: { x: 120, y: 14 } })
  await page.waitForSelector('[role="dialog"][aria-label="New comment"]')
  await page.fill('[role="dialog"] textarea', 'Make the headline shorter')
  await shot('t4-03-composer-text')
  let fail = true
  await page.route('**/api/view/*/comments', (route) => {
    if (route.request().method() === 'POST' && fail) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusMessage: 'Could not reach the server' }) })
    return route.continue().catch(() => {})
  })
  await page.keyboard.press('Control+Enter'); await page.waitForTimeout(700)
  ok('after a failed send the text is still there', (await page.inputValue('[role="dialog"] textarea')) === 'Make the headline shorter')
  ok('a hint explains it', /still here/.test(await page.textContent('[role="alert"]')), await page.textContent('[role="alert"]'))
  ok('and the button offers Retry', await page.locator('[role="dialog"] button:has-text("Retry")').count() === 1)
  await shot('t4-04-send-error')
  fail = false
  await page.click('[role="dialog"] button:has-text("Retry")'); await page.waitForTimeout(1000)
  await page.unroute('**/api/view/*/comments')
  const all = await api(`/api/view/${id}/comments`)
  ok('Retry sends the text once', all.filter(c => c.body === 'Make the headline shorter').length === 1)
  ok('the composer closes after sending', (await page.locator('[role="dialog"][aria-label="New comment"]').count()) === 0)

  // --- pins: status, label, size, hover link, Tab -------------------------------------------------------------------------
  const pins = page.locator('[data-pin]')
  ok('both threads have a pin', (await pins.count()) === 2, String(await pins.count()))
  const labels = await pins.evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
  ok('pins are labelled "Comment N, open"', labels.join('|') === 'Comment 1, open|Comment 2, open', labels.join('|'))
  const sizes = await pins.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) }))
  ok('every pin is at least 24 px', sizes.every(s => s >= 24), JSON.stringify(sizes))
  const pin2 = page.locator('[data-pin]', { has: page.locator('text=2') }).first()
  await pin2.hover(); await page.waitForTimeout(200)
  ok('hovering a pin lights up its thread', await page.locator('[data-thread].linked').count() === 1)
  await shot('t4-05-hover-pin-thread')
  await page.mouse.move(5, 5)
  await page.locator('[data-thread]').first().hover(); await page.waitForTimeout(200)
  ok('hovering a thread lights up its pin', await page.locator('[data-pin].linked').count() === 1)
  await page.mouse.move(5, 5)
  await page.evaluate(() => document.activeElement?.blur())
  let reached = false
  for (let i = 0; i < 80 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => !!document.activeElement?.closest('[data-pin]')) }
  ok('a pin can be reached with Tab', reached)
  await page.keyboard.press('Enter'); await page.waitForTimeout(500)
  ok('Enter on a pin opens its thread', await page.locator('[role="dialog"][aria-label="Comment thread"]').count() === 1)
  ok('and the panel row is selected', await page.locator('[data-thread] [aria-pressed="true"]').count() === 1)

  // --- resolved pin ------------------------------------------------------------------------------------------------------
  await page.click('[role="dialog"] button:has-text("Resolve")'); await page.waitForTimeout(800)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  const after = await page.locator('[data-pin]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
  ok('a resolved thread reads "resolved"', after.some(l => /resolved$/.test(l)), after.join('|'))
  await shot('t4-06-pin-states')

  // --- panel scrolls to the thread ---------------------------------------------------------------------------------------------
  for (let i = 0; i < 8; i++) await api(`/api/view/${id}/comments`, { body: `Filler thread ${i + 1}`, board: 'index.html', anchor: { selector: '#cta', tag: 'button', text: 'Start free', rel: { x: .5, y: .5 }, click: { x: 100, y: 300 } }, version: 1 })
  await page.reload(); await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(1200)
  await page.click('button:has-text("Review")'); await page.waitForSelector('[data-thread]'); await page.waitForTimeout(1200)
  const last = page.locator('[data-pin]').last()
  await last.click(); await page.waitForTimeout(900)
  const inView = await page.evaluate(() => { const row = document.querySelector('[data-thread] [aria-pressed="true"]'); if (!row) return false; const r = row.getBoundingClientRect(), p = row.closest('aside')?.getBoundingClientRect(); return !!p && r.top >= p.top - 1 && r.bottom <= p.bottom + 1 })
  ok('selecting a pin scrolls the panel to its thread', inView)
  await page.keyboard.press('Escape')

  // --- read-only: the outline stays, a click says who to ask --------------------------------------------------------------------------
  await page.route(`**/api/view/${id}*`, async (route) => {
    const url = route.request().url()
    if (route.request().method() !== 'GET' || /\/comments|\/f\//.test(url)) return route.continue().catch(() => {})
    const res = await route.fetch(); const json = await res.json().catch(() => null)
    if (json && 'role' in json) json.role = 'view'
    return route.fulfill({ response: res, json: json ?? undefined })
  })
  await page.reload(); await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(1500)
  ok('a read-only viewer still gets Review', await page.locator('button:has-text("Review")').count() === 1)
  await page.click('button:has-text("Review")'); await page.waitForTimeout(700)
  await f.locator('#t').hover(); await page.waitForTimeout(300)
  const roLabel = await page.frames().find(fr => fr !== page.mainFrame() && fr.url().includes('/f/'))?.evaluate(() => [...document.querySelectorAll('[data-hub-overlay]')].some(e => /^h1 · /.test(e.textContent) && e.style.display !== 'none'))
  ok('the outline still shows', roLabel === true)
  await f.locator('#t').click({ position: { x: 120, y: 14 } }); await page.waitForTimeout(500)
  ok('a click says "Ask the owner for comment access"', (await page.textContent('[data-hint]')).trim() === 'Ask the owner for comment access', await page.textContent('[data-hint]'))
  ok('and opens no composer', await page.locator('[role="dialog"][aria-label="New comment"]').count() === 0)
  await shot('t4-07-read-only')
  await page.unroute(`**/api/view/${id}*`)
  done('T4 BROWSER CHECKS')
}

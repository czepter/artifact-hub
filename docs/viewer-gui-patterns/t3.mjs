// T3 before/after card in the thread. Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs t3
import { makeChecker, mcp } from './helpers.mjs'

const V1 = '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;padding:32px}h1{margin:0 0 12px;font-size:30px;color:#1e1e1e}.hero{background:#f4f4f5;padding:16px;border-radius:12px}</style></head><body><div class="hero"><h1>Pricing</h1><p id="x">Start free.</p></div><p id="gone">Old banner text</p></body></html>'
const V2 = '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;padding:32px}h1{margin:0 0 12px;font-size:30px;color:#0d6fd6}.hero{background:#f4f4f5;padding:16px;border-radius:12px}</style></head><body><div class="hero"><h1>Pricing that scales</h1><p id="x">Start free.</p></div></body></html>'

export async function run({ page, shot, B, api }) {
  const { ok, done } = makeChecker()
  const { id } = await mcp('create_artifact', { title: 'Change card test', files: [{ path: 'index.html', content: V1 }] })
  const post = (body, extra = {}) => api(`/api/view/${id}/comments`, { body, board: 'index.html', version: 1, ...extra })
  const at = (selector, tag, text) => ({ anchor: { selector, tag, text, rel: { x: .5, y: .5 }, click: { x: 100, y: 60 } } })
  const t1 = (await post('Make the headline say what we do', at('h1', 'h1', 'Pricing'))).id
  const t2 = (await post('Is this banner still needed?', at('#gone', 'p', 'Old banner text'))).id
  const t3 = (await post('Is this line right?', at('#x', 'p', 'Start free.'))).id
  await mcp('reply_comment', { id, comment_id: t3, body: 'Yes, it matches the pricing page.' }) // before any publish: no change to show
  await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: V2 }], label: 'Clearer headline' })
  await mcp('reply_comment', { id, comment_id: t1, body: 'Changed the headline and made it blue.' })
  await mcp('reply_comment', { id, comment_id: t2, body: 'Removed the banner.' })

  const open = async (threadId) => {
    await page.click(`[data-thread="${threadId}"] .item`)
    await page.waitForSelector('[role="dialog"][aria-label="Comment thread"]')
  }
  await page.goto(`${B}/a/${id}`)
  await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(1200)
  await page.click('button:has-text("Review")'); await page.waitForSelector('[data-thread]'); await page.waitForTimeout(900)

  // --- the card with before and after -----------------------------------------------------------------------------------
  await open(t1)
  await page.waitForSelector('[data-change-card][data-state="found"]')
  ok('the card says what changed in which version', (await page.textContent('[data-change-label]')).trim() === 'Changed in v2', await page.textContent('[data-change-label]'))
  ok('and counts the lines and elements', (await page.textContent('[data-change-summary]')).trim() === '+1 \u22121 \u00b7 1 element changed', await page.textContent('[data-change-summary]'))
  ok('the card is announced politely', await page.getAttribute('[data-change-card]', 'aria-live') === 'polite')
  ok('the thread says which comment it affects', /Claude published\s*v2\s*·\s*affects comment \d+/.test(await page.textContent('[data-published]')), await page.textContent('[data-published]'))
  const sides = await page.$$eval('[data-change-card] figure', fs => fs.map(f => ({ side: f.dataset.side, caption: f.querySelector('figcaption').textContent, what: f.querySelector('.what').textContent.trim(), doc: f.querySelector('iframe').getAttribute('srcdoc') })))
  ok('before and after sit side by side', sides.map(s => s.side).join() === 'before,after' && sides[0].caption === 'Before · v1' && sides[1].caption === 'After · v2', JSON.stringify(sides.map(s => s.caption)))
  ok('each side names the element and its text', /h1\s+“Pricing”/.test(sides[0].what) && /h1\s+“Pricing that scales”/.test(sides[1].what), JSON.stringify(sides.map(s => s.what)))
  ok('each side renders with the styles of its own version', /color:#1e1e1e/.test(sides[0].doc) && /color:#0d6fd6/.test(sides[1].doc) && /@1\//.test(sides[0].doc) && /@2\//.test(sides[1].doc))
  ok('the preview cannot run scripts', await page.$$eval('[data-change-card] iframe', fs => fs.every(f => f.getAttribute('sandbox') === '')))
  ok('three actions', (await page.$$eval('[data-change-card] [data-act]', bs => bs.map(b => b.dataset.act))).join() === 'compare,looks-good,not-yet')
  await shot('t3-01-card')

  // --- Not yet: the reply field takes focus, the thread stays open ----------------------------------------------------------------
  await page.click('[data-act="not-yet"]'); await page.waitForTimeout(300)
  ok('Not yet puts the cursor in the reply field', await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA' && !!document.activeElement.closest('[role="dialog"]')))
  ok('and leaves the thread open', (await api(`/api/view/${id}/comments`)).find(c => c.id === t1).resolved === 0)

  // --- Compare opens v1 | v2 ---------------------------------------------------------------------------------------------------------------------
  await page.click('[data-act="compare"]'); await page.waitForSelector('[data-compare]'); await page.waitForTimeout(900)
  ok('Compare opens the pair v1 and v2', /v1\s*vs\s*v2/.test(await page.textContent('[data-pair]')), await page.textContent('[data-pair]'))
  const outlined = async side => page.frameLocator(`[data-side="${side}"] iframe`).locator('div[data-hub-overlay]').evaluateAll(els => els.some(e => /rgb\(26, 127, 55\)/.test(getComputedStyle(e).borderTopColor) && e.style.display === 'block'))
  ok('the changed element is outlined in green in the newer page', await outlined('after'))
  ok('and not in the older one', !(await outlined('before')))
  ok('the frame labels say version, size and dimensions', /^v1 · /.test(await page.textContent('[data-side="before"] .lbl')) && /\d+ × \d+|fills/.test(await page.textContent('[data-side="after"] .lbl')), await page.textContent('[data-side="after"] .lbl'))
  await shot('t3-02-compare-opened')
  await page.keyboard.press('Escape'); await page.waitForSelector('[data-compare]', { state: 'detached' })

  // --- Looks good resolves --------------------------------------------------------------------------------------------------------------------------
  await open(t1)
  await page.waitForSelector('[data-change-card] [data-act="looks-good"]')
  await page.click('[data-act="looks-good"]'); await page.waitForTimeout(900)
  ok('Looks good resolves the thread', (await api(`/api/view/${id}/comments`)).find(c => c.id === t1).resolved === 1)
  ok('and the card stops offering answers', await page.locator('[data-change-card] [data-act="looks-good"]').count() === 0 && await page.locator('[data-change-card] [data-act="compare"]').count() === 1)
  await shot('t3-03-resolved')
  await page.keyboard.press('Escape')

  // --- element not found ---------------------------------------------------------------------------------------------------------------------------------------
  await open(t2)
  await page.waitForSelector('[data-change-card][data-state="gone"]')
  ok('a removed element says so', (await page.textContent('[data-change-label]')).trim() === 'Changed in v2 \u00b7 element not found', await page.textContent('[data-change-label]'))
  ok('and offers no verdict, only Compare', await page.locator('[data-change-card] [data-act="looks-good"], [data-change-card] [data-act="not-yet"]').count() === 0)
  ok('and Compare stays', await page.locator('[data-change-card] [data-act="compare"]').count() === 1)
  await shot('t3-04-element-gone')
  await page.keyboard.press('Escape')

  // --- no version: text only ---------------------------------------------------------------------------------------------------------------------------------------------
  await open(t3)
  await page.waitForTimeout(500)
  ok('a reply from before the change has no card', await page.locator('[data-change-card]').count() === 0)
  await shot('t3-05-text-only')
  await page.keyboard.press('Escape')

  // --- loading ---------------------------------------------------------------------------------------------------------------------------------------------------------------------
  const { id: id2 } = { id }
  let release
  const gate = new Promise(r => { release = r })
  await page.route('**/changes?**', async (route) => { await gate; await route.continue().catch(() => {}) })
  await page.goto(`${B}/a/${id2}`)
  await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(800)
  await page.click('button:has-text("Review")'); await page.waitForSelector('[data-thread]')
  await open(t2)
  await page.waitForSelector('[data-change-loading]')
  ok('while loading the card shows skeletons', await page.locator('[data-change-card][aria-busy="true"]').count() === 1)
  await shot('t3-06-loading')
  release(); await page.waitForSelector('[data-change-card][data-state="gone"]')
  await page.unroute('**/changes?**')

  // --- a failed request ---------------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.keyboard.press('Escape')
  await page.route('**/changes?**', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"statusMessage":"boom"}' }))
  await page.goto(`${B}/a/${id2}?x=1`)
  await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(800)
  await page.click('button:has-text("Review")'); await page.waitForSelector('[data-thread]')
  await open(t2)
  await page.waitForSelector('[data-change-failed]')
  ok('a failed load keeps Compare', await page.locator('[data-change-card] [data-act="compare"]').count() === 1)
  await page.unroute('**/changes?**')

  // --- read-only ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  await page.route(`**/api/view/${id2}*`, async (route) => {
    const url = route.request().url()
    if (route.request().method() !== 'GET' || /\/comments|\/changes|\/f\//.test(url)) return route.continue().catch(() => {})
    const res = await route.fetch(); const json = await res.json().catch(() => null)
    if (json && 'role' in json) json.role = 'view'
    return route.fulfill({ response: res, json: json ?? undefined })
  })
  await page.goto(`${B}/a/${id2}?y=1`)
  await page.waitForSelector('button:has-text("Review")'); await page.waitForTimeout(1000)
  await page.click('button:has-text("Review")'); await page.waitForSelector('[data-thread]')
  await open(t2)
  await page.waitForSelector('[data-change-card][data-state="gone"]')
  ok('read-only: the answers are hidden, Compare stays', (await page.$$eval('[data-change-card] [data-act]', bs => bs.map(b => b.dataset.act))).join() === 'compare')
  await shot('t3-07-read-only')
  await page.unroute(`**/api/view/${id2}*`)
  done('T3 BROWSER CHECKS')
}

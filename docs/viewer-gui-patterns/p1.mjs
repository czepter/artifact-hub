// P1 point-to-click: Review on C, outline, markers that collect as drafts, Send N, and the states of board 05.
// Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs p1
import { makeChecker, mcp } from './helpers.mjs'

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#1e1e1e}header{padding:28px 32px;background:#1e1e1e;color:#fff}h1{margin:0;font-size:28px}main{padding:24px 32px}.card{border:1px solid #e1e1e1;border-radius:12px;padding:16px;margin:0 0 16px;height:90px}button{padding:10px 16px;border-radius:8px;border:0;background:#0d6fd6;color:#fff;font:inherit}#embed{border:1px solid #ccc;padding:8px;margin:0 0 16px}</style></head><body><header><h1 id="t">Pricing that scales</h1></header><main><p id="intro">Intro paragraph that explains what this page is for.</p><div class="card" id="card"><b>Card 1</b><p>Body text of card 1.</p></div><div id="embed"><canvas id="cv" width="300" height="60" style="width:300px;height:60px;background:#eee"></canvas></div><button id="cta">Start free</button></main></body></html>`
const REVIEW = 'button[aria-label="Review"]'
const isOn = async (page) => (await page.locator(REVIEW).getAttribute('aria-pressed')) === 'true'

export async function run({ page, shot, B, api, browser }) {
  const { ok, done } = makeChecker()
  const mk = await api('/api/artifacts', { title: 'P1 test', files: [{ path: 'index.html', content: PAGE }] })
  const id = mk.id
  const comments = () => api(`/api/view/${id}/comments`)
  const inFrame = (fn, arg) => page.frames().find(fr => fr !== page.mainFrame() && fr.url().includes('/f/'))?.evaluate(fn, arg)
  const f = page.frameLocator('iframe').first()
  const dlg = '[role="dialog"][aria-label="New comment"]'
  /** Click an element of the page and wait for the marker (and its composer) to be there before typing. */
  const mark = async (sel, position, text) => {
    const n = await page.locator('[data-pin-draft]').count()
    await f.locator(sel).click({ position })
    await page.waitForFunction((k) => document.querySelectorAll('[data-pin-draft]').length === k, n + 1)
    await page.waitForTimeout(150)
    if (text) await page.fill(`${dlg} textarea`, text)
  }
  const open = async () => { await page.goto(`${B}/a/${id}`); await page.waitForSelector(REVIEW); await page.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false'); await page.waitForTimeout(500) }

  // --- the page is loading: Review waits ------------------------------------------------------------------------------
  let release
  const gate = new Promise((r) => { release = r })
  await page.route('**/f/**', async (route) => { await gate; await route.continue().catch(() => {}) })
  await page.goto(`${B}/a/${id}`)
  await page.waitForSelector(REVIEW); await page.waitForTimeout(600)
  ok('while the page loads the stage is busy', (await page.getAttribute('.stage', 'aria-busy')) === 'true')
  ok('and Review cannot be switched on yet', await page.locator(REVIEW).isDisabled())
  await page.keyboard.press('c'); await page.waitForTimeout(200)
  ok('C does nothing either', !(await isOn(page)))
  await shot('p1-01-loading')
  release(); await page.unroute('**/f/**')
  await page.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false'); await page.waitForTimeout(500)
  ok('once loaded Review is available', await page.locator(REVIEW).isEnabled())

  // --- empty panel ---------------------------------------------------------------------------------------------------------
  await page.click('button[aria-label^="Comments"]'); await page.waitForSelector('[data-empty]')
  const empty = (await page.textContent('[data-empty]')).replace(/\s+/g, ' ')
  ok('no comments: says what to do', /No comments yet/.test(empty) && /Press C, then click anything on the page to leave the first one\./.test(empty), empty)
  ok('and offers Start review (C)', await page.locator('[data-empty] button:has-text("Start review (C)")').count() === 1)
  await shot('p1-02-empty')

  // --- C turns Review on and off ---------------------------------------------------------------------------------------------
  await page.click('[data-empty] button:has-text("Start review (C)")'); await page.waitForTimeout(400)
  ok('Start review turns Review on', (await isOn(page)))
  ok('the empty state now says to click on the page', /Click anything on the page to leave the first one\./.test(await page.textContent('[data-empty]')) && !/Press C/.test(await page.textContent('[data-empty]')), await page.textContent('[data-empty]'))
  await page.keyboard.press('c'); await page.waitForTimeout(300)
  ok('C switches it off', !(await isOn(page)))
  await page.keyboard.press('c'); await page.waitForTimeout(300)
  ok('and on again', (await isOn(page)))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok('Esc ends the mode', !(await isOn(page)))
  await f.locator('#intro').click(); await page.keyboard.press('c'); await page.waitForTimeout(400)
  ok('C pressed inside the page works too', (await isOn(page)))

  // --- hover: crosshair, outline with name and size ---------------------------------------------------------------------------------
  await f.locator('#t').hover(); await page.waitForTimeout(300)
  ok('the pointer is a crosshair', (await inFrame(() => getComputedStyle(document.body).cursor)) === 'crosshair')
  const chip = await inFrame(() => [...document.querySelectorAll('[data-hub-overlay]')].map(e => e.textContent).find(t => /·/.test(t)))
  ok('the outline names element and size', /^h1 · \d+ × \d+$/.test(chip ?? ''), chip)

  // --- an element that cannot be picked: the outline moves to its parent --------------------------------------------------------------------
  await f.locator('#cv').hover(); await page.waitForTimeout(400)
  const hint = (await page.textContent('[data-hint]')).trim()
  ok('a canvas says it cannot be selected', hint === 'Can’t select inside this element. Comment on the whole block instead.', hint)
  const parentChip = await inFrame(() => [...document.querySelectorAll('[data-hub-overlay]')].map(e => e.textContent).find(t => /·/.test(t)))
  ok('and the outline sits on the parent', /^div · /.test(parentChip ?? ''), parentChip)
  await shot('p1-03-not-selectable')
  await f.locator('#cv').click({ position: { x: 40, y: 20 } }); await page.waitForSelector(dlg)
  ok('a click comments on the parent block', /Comment on\s*div/.test((await page.textContent(`${dlg} header`)).replace(/\s+/g, ' ')), await page.textContent(`${dlg} header`))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)

  // --- the composer, as in the spec -------------------------------------------------------------------------------------------------------
  await f.locator('#card').click({ position: { x: 100, y: 20 } }); await page.waitForSelector(dlg)
  const head = (await page.textContent(`${dlg} header`)).replace(/\s+/g, ' ').trim()
  ok('the composer says what it is on and at which size and version', /^Comment on div · Desktop · v1/.test(head), head)
  ok('the field asks what should change', (await page.getAttribute(`${dlg} textarea`, 'placeholder')) === 'What should change here?')
  ok('the field has focus and the button waits for text', await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA') && await page.locator(`${dlg} button:has-text("Comment")`).isDisabled())
  await shot('p1-04-composer')

  // --- several markers collect as drafts ------------------------------------------------------------------------------------------------------
  await page.fill(`${dlg} textarea`, 'tmp')
  await mark('#t', { x: 100, y: 14 }, 'Make the headline shorter')
  ok('the first marker waits in the panel with its text', await page.locator('[data-draft-row]').count() === 2 && /tmp/.test(await page.locator('[data-draft-row]').first().textContent()))
  const tmpPin = page.locator('[data-pin-draft]').first()
  await tmpPin.focus(); await page.keyboard.press('Delete'); await page.waitForTimeout(300)
  ok('Delete on a marker removes it', await page.locator('[data-pin-draft]').count() === 1 && await page.locator('[data-draft-row]').count() === 1, String(await page.locator('[data-pin-draft]').count()))
  await mark('#intro', { x: 60, y: 10 }, 'Contrast too low')
  await mark('#cta', { x: 20, y: 10 }, 'Button copy is vague')
  const labels = await page.locator('[data-pin-draft]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
  ok('three markers carry the next free numbers, unsent', labels.join('|') === 'Comment 1, not sent yet|Comment 2, not sent yet|Comment 3, not sent yet', labels.join('|'))
  ok('every marker is at least 24 px', (await page.locator('[data-pin-draft]').evaluateAll(els => els.map(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height)))).every(s => s >= 24))
  ok('the panel counts them', (await page.textContent('[data-drafts-heading]')).trim() === '3 drafts', await page.textContent('[data-drafts-heading]'))
  ok('and offers Send 3', (await page.textContent('[data-send-drafts]')).trim() === 'Send 3')
  ok('nothing is sent yet', (await comments()).length === 0)
  await shot('p1-05-three-drafts')

  // --- Send 3 where one fails: partial success ---------------------------------------------------------------------------------------------------------
  await page.route('**/api/view/*/comments', (route) => {
    if (route.request().method() === 'POST' && /Contrast/.test(route.request().postData() ?? '')) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ statusMessage: 'Server error' }) })
    return route.continue().catch(() => {})
  })
  await page.click('[data-send-drafts]'); await page.waitForSelector('[data-outcome]'); await page.waitForTimeout(600)
  ok('2 of 3 arrive', (await comments()).length === 2)
  ok('the panel says 2 sent · 1 failed', (await page.textContent('[data-outcome]')).trim() === '2 sent · 1 failed', await page.textContent('[data-outcome]'))
  ok('the button offers Retry 1', (await page.textContent('[data-send-drafts]')).trim() === 'Retry 1')
  const left = await page.locator('[data-pin-draft]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
  ok('the failed marker stays, marked', left.length === 1 && /failed/.test(left[0]), left.join('|'))
  ok('and keeps its text with a hint', /Couldn’t send\. Your text is still here\./.test(await page.textContent('[data-draft-error]')) && /Contrast too low/.test(await page.textContent('[data-draft-row]')))
  ok('the sent ones are blue open pins', (await page.locator('[data-pin]').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))).filter(l => /, open$/.test(l)).length === 2)
  await shot('p1-06-partial')
  await page.unroute('**/api/view/*/comments')
  await page.click('[data-send-drafts]'); await page.waitForTimeout(1200)
  const all = await comments()
  ok('Retry sends the one that failed', all.length === 3 && all.some(c => c.body === 'Contrast too low'), all.map(c => c.body))
  ok('the drafts are gone from the panel', await page.locator('[data-drafts]').count() === 0)
  ok('sent in the order they were placed', all.map(c => c.body).join('|') === 'Make the headline shorter|Button copy is vague|Contrast too low', all.map(c => c.body))

  // --- offline: drafts are kept on the device and sent when the connection is back ------------------------------------------------------------------------------
  await page.context().setOffline(true); await page.waitForSelector('[data-offline]')
  ok('the offline banner says what happens', /You’re offline/.test(await page.textContent('[data-offline]')) && /Drafts are saved on this device and sent when you’re back\./.test(await page.textContent('[data-offline]')))
  await mark('#t', { x: 300, y: 14 }, 'Written while offline')
  await page.keyboard.press('Control+Enter'); await page.waitForTimeout(500)
  ok('offline, sending keeps the draft in the panel', await page.locator('[data-draft-row]').count() === 1 && await page.locator(dlg).count() === 0)
  ok('and on this device', await page.evaluate((k) => (localStorage.getItem(k) ?? '').includes('Written while offline'), `hub_drafts_${id}`))
  await shot('p1-07-offline')
  await page.context().setOffline(false)
  await page.waitForFunction(() => !document.querySelector('[data-offline]'))
  await page.waitForTimeout(1500)
  ok('back online the draft goes out', (await comments()).some(c => c.body === 'Written while offline'))
  ok('and the panel has no drafts left', await page.locator('[data-drafts]').count() === 0)

  // --- drafts survive a reload -----------------------------------------------------------------------------------------------------------------------------------------
  await mark('#intro', { x: 200, y: 10 }, 'Kept across a reload')
  await mark('#cta', { x: 60, y: 10 })
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await page.reload(); await page.waitForSelector(REVIEW); await page.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false'); await page.waitForTimeout(800)
  await page.click('button[aria-label^="Comments"]').catch(() => {})
  await page.waitForSelector('[data-draft-row]')
  ok('a draft with text is still there after a reload', /Kept across a reload/.test(await page.textContent('[data-draft-row]')))
  await page.click('[data-draft-row] button[aria-label^="Discard"]'); await page.waitForTimeout(300)
  ok('and can be discarded', await page.locator('[data-draft-row]').count() === 0)

  // --- a thread whose element is gone keeps its marker, dashed ---------------------------------------------------------------------------------------------------------
  const o = await mcp('create_artifact', { title: 'P1 orphan', files: [{ path: 'index.html', content: PAGE }] })
  const oc = await api(`/api/view/${o.id}/comments`, { body: 'What is this banner for?', board: 'index.html', version: 1, anchor: { selector: '#banner', tag: 'p', text: 'Old banner text', rel: { x: .5, y: .5 }, click: { x: 200, y: 260 } } })
  await mcp('publish_files', { id: o.id, base_version: 1, files: [{ path: 'index.html', content: PAGE.replace('Pricing that scales', 'Pricing') }], label: 'v2' })
  await page.goto(`${B}/a/${o.id}`); await page.waitForSelector(REVIEW); await page.waitForTimeout(1500)
  await page.click(REVIEW); await page.waitForSelector(`[data-thread="${oc.id}"]`); await page.waitForTimeout(800)
  const pin = page.locator(`[data-pin="${oc.id}"]`)
  ok('the marker stays on the page', await pin.count() === 1)
  ok('it is grey and dashed', await pin.evaluate(e => { const c = getComputedStyle(e); return c.borderTopStyle === 'dashed' }))
  ok('it says it moved', /moved/.test(await pin.getAttribute('aria-label')), await pin.getAttribute('aria-label'))
  ok('the panel row says Moved · v2', /Moved · v2/.test(await page.textContent(`[data-thread="${oc.id}"]`)), await page.textContent(`[data-thread="${oc.id}"]`))
  await pin.click(); await page.waitForSelector('[role="dialog"][aria-label="Comment thread"]')
  ok('the thread says what happened', /The element changed\. Showing the comment at its last place\./.test(await page.textContent('[data-moved-note]')) && /Moved · v2/.test(await page.textContent('[data-moved]')))
  await shot('p1-08-moved')

  // --- phone: a tap marks, a second tap opens the composer as a sheet -----------------------------------------------------------------------------------------------------------------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const m = await ctx.newPage()
  await m.goto(`${B}/a/${id}`); await m.waitForSelector(REVIEW); await m.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false'); await m.waitForTimeout(800)
  await m.tap(REVIEW); await m.waitForTimeout(500)
  ok('on a phone Review does not cover the page with the comments', !(await m.locator('aside.side').isVisible()))
  const mf = m.frameLocator('iframe').first()
  await mf.locator('#t').tap(); await m.waitForTimeout(400)
  ok('the first tap only outlines the element', await m.locator('[role="dialog"][aria-label="New comment"]').count() === 0)
  await mf.locator('#t').tap(); await m.waitForSelector('[role="dialog"][aria-label="New comment"]')
  const box = await m.locator('[role="dialog"][aria-label="New comment"]').boundingBox()
  ok('the second tap opens the composer as a sheet at the bottom', box && box.width >= 388 && Math.abs(box.y + box.height - 844) <= 2, JSON.stringify(box))
  const pinSize = await m.locator('[data-pin-draft]').evaluate(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height))
  ok('the marker is a 32 px target', pinSize >= 32, String(pinSize))
  await m.fill('[role="dialog"] textarea', 'Too big on a phone')
  await shot('p1-09-mobile-composer', { wait: 0 }).catch(() => {})
  await m.screenshot({ path: new URL('./img/p1-09-mobile-composer.png', import.meta.url).pathname })
  await m.tap('button[aria-label^="Comments"], [data-draftbar] button').catch(() => {})
  await ctx.close()
  done('P1 BROWSER CHECKS')
}

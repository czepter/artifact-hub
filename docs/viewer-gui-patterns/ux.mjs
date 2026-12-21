// UX follow-ups: the size a phone comment is saved with, texts that only say what is true, and the focus after Esc,
// Send and Approve. Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs ux
import { makeChecker, mcp, longPage } from './helpers.mjs'

export async function run({ page, B, api, browser }) {
  const { ok, done } = makeChecker()
  const dlg = '.popover[role="dialog"]'
  const loaded = p => p.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false')
  const shoot = async (p, name) => { await p.screenshot({ path: new URL(`./img/${name}.png`, import.meta.url).pathname }); console.log('shot', name) }
  const artifact = async (title, versions = 1) => {
    const { id } = await mcp('create_artifact', { title, files: [{ path: 'index.html', content: longPage(title) }] })
    if (versions > 1) await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: longPage(`${title}, second`) }], label: 'Second' })
    return id
  }
  const comments = async id => (await api(`/api/view/${id}/comments`)).filter(c => !c.parent_id)
  /** What has the focus, in words that the checks can compare. */
  const active = p => p.evaluate(() => {
    const e = document.activeElement
    if (!e || e === document.body) return 'body'
    if (e.dataset.pin) return `pin ${e.dataset.pin}`
    if (e.closest('[data-thread]')) return `row ${e.closest('[data-thread]').dataset.thread}`
    return e.dataset.act ?? e.getAttribute('aria-label') ?? e.tagName.toLowerCase()
  })
  const focusIs = async (p, name, want) => {
    let got = ''
    for (let i = 0; i < 30; i++) { got = await active(p); if (got === want) break; await p.waitForTimeout(100) }
    ok(name, got === want, `focus is on "${got}", wanted "${want}"`)
  }
  const openPage = async (p, url) => { await p.goto(url); await loaded(p); await p.waitForTimeout(900) }

  // --- 1. the size a comment is saved with -----------------------------------------------------------------------------------------------
  const sized = await artifact('Sizes on a phone')
  const writeOnDevice = async (options, text) => {
    const ctx = await browser.newContext(options)
    const p = await ctx.newPage()
    await openPage(p, `${B}/a/${sized}`)
    await p.click('.modes [aria-label="Review"]'); await p.waitForTimeout(500)
    const h1 = p.frameLocator('iframe').first().locator('h1')
    if (options.hasTouch) { await h1.tap(); await p.waitForTimeout(400); await h1.tap() } else await h1.click()
    await p.waitForSelector(dlg)
    const chip = (await p.textContent(`${dlg} [data-context]`)).trim()
    await p.fill(`${dlg} textarea`, text); await p.click(`${dlg} button:has-text("Comment")`)
    await p.waitForSelector(dlg, { state: 'detached' })
    const saved = (await comments(sized)).find(c => c.body === text)
    return { ctx, p, chip, saved }
  }
  const phone = await writeOnDevice({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'Written on a phone')
  ok('on a phone the composer says Mobile', phone.chip === 'Mobile · v1', phone.chip)
  ok('and the comment is saved as Mobile', phone.saved?.size === 'mobile', phone.saved?.size)
  // Opening it again on the same phone shows the page as it was: filling the screen, not a smaller frame inside it.
  await phone.p.locator('[data-pin]').first().tap(); await phone.p.waitForSelector(dlg)
  await shoot(phone.p, 'ux-01-phone-thread')
  await phone.p.locator(`${dlg} button:has-text("Mobile · v1")`).tap(); await phone.p.waitForTimeout(600)
  ok('on the phone its chip keeps the full screen', await phone.p.locator('[data-frame-label], .frame-lbl').count() === 0)
  await phone.ctx.close()
  const tablet = await writeOnDevice({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }, 'Written on a tablet')
  ok('a touch tablet is saved as Tablet', tablet.saved?.size === 'tablet', tablet.saved?.size)
  await tablet.ctx.close()
  const desk = await writeOnDevice({ viewport: { width: 1440, height: 900 } }, 'Written on a desktop')
  ok('a desktop window stays Desktop', desk.saved?.size === 'desktop', desk.saved?.size)
  await desk.ctx.close()

  // --- 3. focus: composer and thread ----------------------------------------------------------------------------------------------------
  const id = await artifact('Focus follows')
  await openPage(page, `${B}/a/${id}`)
  await page.click('.modes [aria-label="Review"]'); await page.waitForTimeout(500)
  const f = page.frameLocator('iframe').first()
  const mark = async (sel = 'h1') => { await f.locator(sel).first().click(); await page.waitForSelector(dlg) }
  await mark(); await page.keyboard.press('Escape')
  await focusIs(page, 'Esc on a new marker: focus on the Review button', 'Review')
  await mark(); await page.fill(`${dlg} textarea`, 'x'); await page.click(`${dlg} button[aria-label="Close"]`)
  await focusIs(page, 'the close button does the same', 'Review')
  await mark(); await page.fill(`${dlg} textarea`, 'Sent with the keyboard'); await page.keyboard.press('Control+Enter')
  await page.waitForSelector(dlg, { state: 'detached' })
  const first = (await comments(id))[0].id
  await focusIs(page, 'after sending with Ctrl+Enter: focus on the new marker', `pin ${first}`)
  await mark('.card'); await page.fill(`${dlg} textarea`, 'Sent with the button'); await page.click(`${dlg} button:has-text("Comment")`)
  await page.waitForSelector(dlg, { state: 'detached' })
  const second = (await comments(id)).find(c => c.body === 'Sent with the button').id
  await focusIs(page, 'after sending with the button: focus on the new marker', `pin ${second}`)

  await page.locator(`[data-pin="${first}"]`).focus(); await page.keyboard.press('Enter'); await page.waitForSelector(dlg)
  await page.keyboard.press('Escape')
  await focusIs(page, 'Esc on a thread opened from its marker: back to that marker', `pin ${first}`)
  await shoot(page, 'ux-02-focus-on-marker')
  await page.locator(`[data-thread="${second}"] button`).first().focus(); await page.keyboard.press('Enter'); await page.waitForSelector(dlg)
  await page.keyboard.press('Escape')
  await focusIs(page, 'Esc on a thread opened from the panel: back to that row', `row ${second}`)
  await page.locator(`[data-pin="${first}"]`).click(); await page.waitForSelector(dlg)
  await page.fill(`${dlg} textarea`, 'A reply'); await page.click(`${dlg} button:has-text("Reply")`); await page.waitForTimeout(800)
  await focusIs(page, 'after a reply: focus stays in the reply field', 'Reply')
  await page.fill('aside.side textarea', 'A reply from the panel'); await page.click('aside.side button:text-is("Reply")'); await page.waitForTimeout(800)
  ok('after a reply from the side panel: focus is in the panel\'s field', await page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA' && !!document.activeElement.closest('aside.side')), await active(page))
  await page.click(`${dlg} button[aria-label="Close"]`)
  await focusIs(page, 'closing the thread: back to the marker', `pin ${first}`)

  await mark('h1'); await page.fill(`${dlg} textarea`, 'Draft one'); await f.locator('p').first().click(); await page.waitForSelector(`${dlg} header:has-text("Comment on p")`)
  await page.fill(`${dlg} textarea`, 'Draft two')
  await page.waitForSelector('button:has-text("Send 2")')
  await page.locator('button:has-text("Send 2")').first().click(); await page.waitForSelector(dlg, { state: 'detached' })
  await page.waitForTimeout(800)
  const last = (await comments(id)).find(c => c.body === 'Draft two').id
  await focusIs(page, 'after "Send 2": focus on the last marker sent', `pin ${last}`)

  // --- compare and make live -------------------------------------------------------------------------------------------------------------
  const two = await artifact('Two versions', 2)
  await openPage(page, `${B}/a/${two}`)
  await page.click('[data-compare-btn]'); await page.waitForSelector('[data-compare]'); await page.click('[data-act="close-compare"]')
  await focusIs(page, 'closing the compare view: back to the Compare button', 'Compare with previous version')
  await page.click('button[aria-label="Earlier version"]'); await page.click('button:has-text("Make v1 live")')
  await page.click('[role="alertdialog"] button:has-text("Make v1 live")'); await page.waitForTimeout(1500)
  await focusIs(page, 'after "Make v1 live": focus on the version select', 'Version')

  // --- 2 and 3. approval: true texts, focus kept -------------------------------------------------------------------------------------------
  const reviewed = await artifact('Approval wording', 2)
  const { token } = await api(`/api/artifacts/${reviewed}/shares`, { role: 'comment' })
  await openPage(page, `${B}/s/${token}`)
  const text = async sel => (await page.textContent(sel)).replace(/\s+/g, ' ').trim()
  const honest = t => /shows up in the hub/.test(t) && !/notified|will be told/i.test(t)
  await page.click('[data-act="request-changes"]')
  ok('the changes question promises no message', honest(await text('[data-approval-popover="changes"]')), await text('[data-approval-popover="changes"]'))
  await page.keyboard.press('Escape')
  await focusIs(page, 'Esc on the question: back to Request changes', 'request-changes')
  await page.click('[data-act="request-changes"]'); await page.fill('[data-approval-name]', 'Jo'); await page.click('[data-act="confirm-changes"]')
  await page.waitForSelector('[data-approval-notice]')
  ok('after requesting changes the notice says only what happened', (await text('[data-approval-notice]')) === 'Changes requested. It shows up in the hub.', await text('[data-approval-notice]'))
  await focusIs(page, 'and focus is on Request changes', 'request-changes')
  await page.click('[data-act="approve"]')
  ok('the approve question promises no message', honest(await text('[data-approval-popover="approved"]')), await text('[data-approval-popover="approved"]'))
  await page.click('[data-act="confirm-approve"]'); await page.waitForFunction(() => document.querySelector('[data-approval-status]')?.textContent.includes('Approved'))
  await page.waitForTimeout(600)
  ok('after approving the notice says only what happened', (await text('[data-approval-notice]')) === 'Approved. It shows up in the hub.', await text('[data-approval-notice]'))
  await focusIs(page, 'after Approve: focus stays on the approve button', 'approve')
  ok('which is marked as done, not removed from the keyboard', (await page.getAttribute('[data-act="approve"]', 'aria-disabled')) === 'true')
  await page.keyboard.press('Enter'); await page.waitForTimeout(400)
  ok('and pressing it again asks nothing', await page.locator('[data-approval-popover]').count() === 0)
  await shoot(page, 'ux-03-approved-focus')

  // --- the two small ones: the card in view, and the phone bar -------------------------------------------------------------------------------
  const card = await artifact('Card stays in view')
  const at = { selector: '.card:nth-of-type(3)', tag: 'div', text: 'Card 3', rel: { x: .5, y: .5 }, click: { x: 300, y: 700 } }
  const thread = (await api(`/api/view/${card}/comments`, { body: 'More air here', board: 'index.html', version: 1, anchor: at })).id
  await mcp('publish_files', { id: card, base_version: 1, files: [{ path: 'index.html', content: longPage('Card stays in view').replace('<b>Card 3</b>', '<b>Card three</b>') }], label: 'Renamed' })
  await mcp('reply_comment', { id: card, comment_id: thread, body: 'Gave the card a clearer name.' })
  await openPage(page, `${B}/a/${card}`)
  await page.click('.modes [aria-label="Review"]'); await page.waitForTimeout(700)
  await page.locator(`[data-thread="${thread}"] button`).first().click()
  await page.waitForSelector('[data-change-card]:not([data-state="loading"])'); await page.waitForTimeout(700)
  const [pop, stage] = [await page.locator(dlg).boundingBox(), await page.locator('.stage').boundingBox()]
  ok('the popover with the before/after card ends inside the page area', pop.y + pop.height <= stage.y + stage.height + 1, JSON.stringify({ pop, stage }))
  await shoot(page, 'ux-04-card-in-view')
  const view = await api(`/api/artifacts/${reviewed}/shares`, { role: 'view' })
  await page.setViewportSize({ width: 390, height: 844 }); await openPage(page, `${B}/s/${view.token}`)
  ok('on a phone the bar shows who shared it', await page.isVisible('[data-approval-context]'))
  ok('and the open comments', await page.isVisible('[data-approval-counts]'))
  ok('without scrolling sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await shoot(page, 'ux-05-phone-bar')

  done('UX BROWSER CHECKS')
}

// T1 comment context: a new comment stores size + version, the thread shows the chip, a click on the chip sets the view.
export async function run({ page, shot, B, api }) {
  const checks = []
  const ok = (n, c, x = '') => { checks.push(c); console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : x) }
  const mk = await api('/api/artifacts', { title: 'Chip test', files: [{ path: 'index.html', content: '<!doctype html><h1 style="font:700 28px system-ui">Chip test headline</h1><p>Some text under it.</p>' }] })
  const id = mk.id
  // an older comment (no size) next to a new one
  await api(`/api/view/${id}/comments`, { body: 'Old comment from before sizes', board: 'index.html', anchor: { selector: 'h1', tag: 'h1', text: 'Chip test headline', rel: { x: .5, y: .5 }, click: { x: 50, y: 20 } }, version: 1 })
  await page.goto(`${B}/a/${id}`); await page.waitForSelector('[data-viewport]'); await page.waitForTimeout(1200)
  await page.click('[data-viewport]'); await page.click('[role="menuitemradio"]:has-text("Mobile")'); await page.waitForTimeout(400)
  await page.click('button:has-text("Review")'); await page.waitForTimeout(600)
  const f = page.frameLocator('iframe')
  await f.locator('p').click({ position: { x: 30, y: 8 } })
  await page.waitForSelector('[role="dialog"][aria-label="New comment"]')
  ok('the composer names size and version', /Mobile · v1/.test(await page.textContent('[data-context]')), await page.textContent('[data-context]'))
  await page.fill('[role="dialog"] textarea', 'Make the text bigger on mobile')
  await shot('t1-09-composer-chip')
  await page.keyboard.press('Control+Enter'); await page.waitForTimeout(900)
  const comments = await api(`/api/view/${id}/comments`)
  const fresh = comments.find(c => c.body.startsWith('Make the text'))
  ok('the comment stored size and version', fresh?.size === 'mobile' && fresh?.version === 1, JSON.stringify(fresh && { size: fresh.size, version: fresh.version }))
  const chips = await page.$$eval('.row .chip', els => els.map(e => e.textContent.trim()))
  ok('the new thread shows the chip, the old one none', chips.length === 1 && chips[0] === 'Mobile · v1', JSON.stringify(chips))
  await shot('t1-10-thread-chip')
  // click on the chip sets the view
  await page.click('[data-viewport]'); await page.click('[role="menuitemradio"]:has-text("Desktop")'); await page.waitForTimeout(300)
  await page.click('.row .chip'); await page.waitForTimeout(500)
  ok('the chip puts the view back at the comment size', (await page.textContent('[data-viewport-label]')).trim() === 'Mobile · 390 × 844')
  console.log(checks.every(Boolean) ? 'T1 COMMENT CHECKS: all passed' : 'T1 COMMENT CHECKS: FAILURES')
}

// T1 screen sizes: every state of board 01, driven in a real browser. Prints the facts it checks; screenshots go to img/.
export async function run({ page, shot, single, canvas, B, api, logs }) {
  const checks = []
  const ok = (n, c, x = '') => { checks.push(c); console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : x) }
  const seg = async () => page.$$eval('[aria-label="Screen size"] button', els => els.map(e => `${e.textContent}=${e.getAttribute('aria-pressed')}`).join(' '))

  // Desktop (empty state): nothing but the switch.
  await page.goto(`${B}/a/${single.id}`)
  await page.waitForSelector('[aria-label="Screen size"]')
  await page.waitForTimeout(1200)
  ok('desktop is the default', (await seg()).startsWith('Desktop=true'), await seg())
  ok('desktop shows no size label', !(await page.$('[data-size-label]')))
  await shot('t1-01-desktop')

  // Presets by click and by Ctrl+1..4
  await page.click('[aria-label="Screen size"] >> text=Mobile')
  await page.waitForTimeout(400)
  ok('mobile label', /^390 × 844 · \d+ %$/.test(await page.textContent('[data-size-label]')), await page.textContent('[data-size-label]'))
  await shot('t1-02-mobile')
  const frame = await page.$eval('iframe', e => ({ w: e.clientWidth, h: e.clientHeight, r: e.getBoundingClientRect().width }))
  ok('page is laid out at the full 390 x 844 and shown scaled', frame.w === 390 && frame.h === 844 && frame.r <= 390, JSON.stringify(frame))
  await page.keyboard.press('Control+3'); await page.waitForTimeout(300)
  ok('Ctrl+3 picks tablet', /^820 × 1180/.test(await page.textContent('[data-size-label]')) && (await seg()).includes('Tablet=true'), await seg())
  await shot('t1-03-tablet')
  await page.keyboard.press('Control+2'); await page.waitForTimeout(300)
  ok('Ctrl+2 picks laptop', /^1440 × 900/.test(await page.textContent('[data-size-label]')))
  await shot('t1-04-laptop')
  await page.keyboard.press('Control+1'); await page.waitForTimeout(300)
  ok('Ctrl+1 is desktop again', (await seg()).startsWith('Desktop=true') && !(await page.$('[data-size-label]')))
  await page.keyboard.press('Control+4'); await page.waitForTimeout(300)
  ok('Ctrl+4 picks mobile', (await seg()).includes('Mobile=true'))

  // Tooltip names size and shortcut
  await page.hover('[aria-label="Screen size"] >> text=Mobile'); await page.waitForTimeout(900)
  const tip = await page.locator('[data-slot="tooltip-content"]').first().textContent().catch(() => '')
  ok('tooltip has size and shortcut', /Mobile 390 × 844 · Ctrl\+4/.test(tip), tip)
  await shot('t1-05-tooltip')

  // Keyboard: arrows move the focus, Enter picks
  await page.keyboard.press('Control+1'); await page.waitForTimeout(200)
  await page.focus('[aria-label="Screen size"] button[aria-pressed="true"]')
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight')
  ok('arrow keys move focus without picking', (await page.evaluate(() => document.activeElement?.textContent)) === 'Tablet' && (await seg()).startsWith('Desktop=true'))
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  ok('Enter picks the focused segment', (await seg()).includes('Tablet=true'), await seg())
  ok('pressed segment is the only tab stop', await page.$$eval('[aria-label="Screen size"] button', els => els.filter(e => e.tabIndex === 0).map(e => e.textContent).join()) === 'Tablet')

  // The choice stays when the page is reloaded (stored per artifact) 
  await page.reload(); await page.waitForSelector('[aria-label="Screen size"]'); await page.waitForTimeout(800)
  ok('the choice is remembered for this artifact', (await seg()).includes('Tablet=true'), await seg())

  // Loading: skeleton while the page is on its way
  await page.keyboard.press('Control+4')
  await page.route('**/f/**', async (route) => { await new Promise(r => setTimeout(r, 4000)); await route.continue().catch(() => {}) })
  await page.reload(); await page.waitForSelector('[data-frame-status]', { timeout: 5000 })
  ok('loading shows a skeleton in the frame', (await page.getAttribute('[data-frame-status]', 'aria-busy')) === 'true')
  ok('the switch stays usable while loading', await page.isEnabled('[aria-label="Screen size"] button'))
  await shot('t1-06-loading', { wait: 200 })
  await page.unroute('**/f/**')

  // Error: the page cannot be loaded
  await page.route('**/f/**', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{"statusCode":404}' }))
  await page.reload(); await page.waitForSelector('[data-frame-status].error', { timeout: 9000 })
  ok('an unloadable page shows a message in the frame', /could not be loaded/.test(await page.textContent('[data-frame-status]')))
  ok('the switch stays usable after an error', await page.isEnabled('[aria-label="Screen size"] button'))
  await page.click('[aria-label="Screen size"] >> text=Laptop'); await page.waitForTimeout(300)
  ok('picking a size still works after an error', (await seg()).includes('Laptop=true'))
  await shot('t1-07-error')
  await page.unroute('**/f/**')
  await page.click('[data-frame-status] >> text=Retry'); await page.waitForTimeout(2500)
  ok('Retry loads the page', !(await page.$('[data-frame-status]')))

  // Board narrower than the preset (canvas board Login is 560 px wide)
  await page.keyboard.press('Control+1')
  await page.goto(`${B}/a/${canvas.id}`); await page.waitForSelector('[aria-label="Screen size"]'); await page.waitForTimeout(1500)
  await page.dblclick('[data-board][data-path="screens/Login.html"] .board-shield')
  await page.waitForTimeout(600)
  await page.click('[aria-label="Screen size"] >> text=Laptop'); await page.waitForTimeout(600)
  ok('narrow note names the board width', (await page.textContent('[data-size-note]')) === 'Board is 560 px wide', await page.textContent('[data-size-note]').catch(() => '(none)'))
  ok('narrow board keeps its own size in the frame', (await page.$eval('[data-board][data-path="screens/Login.html"] iframe', e => e.clientWidth)) === 560)
  await shot('t1-08-narrow')

  // Per board, kept across board changes
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.dblclick('[data-board][data-path="screens/Settings.html"] .board-shield'); await page.waitForTimeout(600)
  ok('another board starts at its own size (desktop)', (await seg()).startsWith('Desktop=true'), await seg())
  await page.click('[aria-label="Screen size"] >> text=Mobile'); await page.waitForTimeout(400)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.dblclick('[data-board][data-path="screens/Login.html"] .board-shield'); await page.waitForTimeout(600)
  ok('the first board still has its size', (await seg()).includes('Laptop=true'), await seg())

  console.log(checks.every(Boolean) ? 'T1 BROWSER CHECKS: all passed' : 'T1 BROWSER CHECKS: FAILURES')
}

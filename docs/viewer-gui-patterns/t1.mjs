// T1/P2 screen sizes: the viewport menu, the frame and its label, driven in a real browser. Prints the facts it checks; screenshots go to img/.
export async function run({ page, shot, single, canvas, B, api, logs }) {
  const checks = []
  const ok = (n, c, x = '') => { checks.push(c); console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : x) }
  const T = '[data-viewport]'
  const label = async () => (await page.textContent('[data-viewport-label]')).trim()
  const caption = async () => (await page.textContent('[data-frame-label]').catch(() => '')).trim()
  const pick = async (name) => { await page.click(T); await page.click(`[role="menuitemradio"]:has-text("${name}")`); await page.waitForTimeout(400) }

  // Desktop (empty state): nothing but the button.
  await page.goto(`${B}/a/${single.id}`)
  await page.waitForSelector(T)
  await page.waitForTimeout(1200)
  ok('desktop is the default', (await label()) === 'Desktop · fills', await label())
  ok('desktop shows no zoom and no frame label', !(await page.$('[data-zoom]')) && !(await page.$('[data-frame-label]')))
  await shot('t1-01-desktop')

  // Presets by menu and by Ctrl+1..4
  await pick('Mobile')
  ok('the button names the size', (await label()) === 'Mobile · 390 × 844', await label())
  ok('the zoom sits beside it', /^\d+ %$/.test((await page.textContent('[data-zoom]')).trim()), await page.textContent('[data-zoom]'))
  ok('the frame is labelled with preset, size and zoom', /^Mobile · 390 × 844 · \d+ %$/.test(await caption()), await caption())
  await shot('t1-02-mobile')
  const frame = await page.$eval('iframe', e => ({ w: e.clientWidth, h: e.clientHeight, r: e.getBoundingClientRect().width }))
  ok('page is laid out at the full 390 x 844 and shown scaled', frame.w === 390 && frame.h === 844 && frame.r <= 390, JSON.stringify(frame))
  const surf = await page.evaluate(() => ({ shadow: getComputedStyle(document.querySelector('[data-board]')).boxShadow, bg: getComputedStyle(document.querySelector('.canvas.framed')).backgroundImage }))
  ok('the frame has a border on a grey surface', surf.shadow !== 'none' && /radial-gradient/.test(surf.bg), JSON.stringify(surf))
  await page.keyboard.press('Control+3'); await page.waitForTimeout(300)
  ok('Ctrl+3 picks tablet', (await label()) === 'Tablet · 820 × 1180' && /^Tablet · 820 × 1180/.test(await caption()), await label())
  await shot('t1-03-tablet')
  await page.keyboard.press('Control+2'); await page.waitForTimeout(300)
  ok('Ctrl+2 picks laptop', (await label()) === 'Laptop · 1440 × 900' && /^Laptop · 1440 × 900 · /.test(await caption()))
  await shot('t1-04-laptop')
  await page.keyboard.press('Control+1'); await page.waitForTimeout(300)
  ok('Ctrl+1 is desktop again', (await label()) === 'Desktop · fills' && !(await page.$('[data-zoom]')))
  await page.keyboard.press('Control+4'); await page.waitForTimeout(300)
  ok('Ctrl+4 picks mobile', (await label()) === 'Mobile · 390 × 844')

  // The menu lists the four presets with their keys
  await page.click(T); await page.waitForSelector('[role="menuitemradio"]')
  const items = await page.$$eval('[role="menuitemradio"]', els => els.map(e => [...e.children].map(c => c.textContent.trim()).filter(Boolean).join(' ')))
  ok('menu: four presets with their shortcuts', items.join('|') === 'Desktop · fills Ctrl+1|Laptop · 1440 × 900 Ctrl+2|Tablet · 820 × 1180 Ctrl+3|Mobile · 390 × 844 Ctrl+4', items.join('|'))
  ok('menu: the current size is the checked one', (await page.$$eval('[role="menuitemradio"][aria-checked="true"]', els => els.map(e => e.textContent))).join().includes('Mobile'))
  await shot('t1-05-menu')
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)

  // Keyboard: Enter opens, arrows move, Enter picks
  await page.keyboard.press('Control+1'); await page.waitForTimeout(200)
  await page.focus(T); await page.keyboard.press('Enter'); await page.waitForSelector('[role="menuitemradio"]')
  for (let i = 0; i < 6 && !(await page.evaluate(() => document.activeElement?.textContent?.includes('Tablet'))); i++) await page.keyboard.press('ArrowDown')
  ok('arrow keys move through the menu without picking', (await label()) === 'Desktop · fills' && (await page.evaluate(() => document.activeElement?.textContent?.includes('Tablet'))))
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  ok('Enter picks the focused size', (await label()) === 'Tablet · 820 × 1180', await label())

  // The choice stays when the page is reloaded (stored per artifact)
  await page.reload(); await page.waitForSelector(T); await page.waitForTimeout(800)
  ok('the choice is remembered for this artifact', (await label()) === 'Tablet · 820 × 1180', await label())

  // Loading: skeleton while the page is on its way
  await page.keyboard.press('Control+4')
  await page.route('**/f/**', async (route) => { await new Promise(r => setTimeout(r, 4000)); await route.continue().catch(() => {}) })
  await page.reload(); await page.waitForSelector('[data-frame-status]', { timeout: 5000 })
  ok('loading shows a skeleton in the frame', (await page.getAttribute('[data-frame-status]', 'aria-busy')) === 'true')
  ok('the menu stays usable while loading', await page.isEnabled(T))
  await shot('t1-06-loading', { wait: 200 })
  await page.unroute('**/f/**')

  // Error: the page cannot be loaded
  await page.route('**/f/**', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{"statusCode":404}' }))
  await page.reload(); await page.waitForSelector('[data-frame-status].error', { timeout: 9000 })
  ok('an unloadable page shows a message in the frame', /could not be loaded/.test(await page.textContent('[data-frame-status]')))
  ok('the menu stays usable after an error', await page.isEnabled(T))
  await pick('Laptop')
  ok('picking a size still works after an error', (await label()) === 'Laptop · 1440 × 900')
  await shot('t1-07-error')
  await page.unroute('**/f/**')
  await page.click('[data-frame-status] >> text=Retry'); await page.waitForTimeout(2500)
  ok('Retry loads the page', !(await page.$('[data-frame-status]')))

  // Window smaller than the preset: the note says how far it is scaled down
  await page.keyboard.press('Control+2'); await page.waitForTimeout(400)
  await page.setViewportSize({ width: 900, height: 700 }); await page.waitForTimeout(700)
  const wnote = (await page.textContent('[data-size-note]').catch(() => '')).trim()
  ok('a small window says so', /^Window is smaller than 1440 px · showing \d+ %$/.test(wnote), wnote)
  await shot('t1-09-small-window')
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(500)

  // Board narrower than the preset (canvas board Login is 560 px wide)
  await page.keyboard.press('Control+1')
  await page.goto(`${B}/a/${canvas.id}`); await page.waitForSelector(T); await page.waitForTimeout(1500)
  await page.dblclick('[data-board][data-path="screens/Login.html"] .board-shield')
  await page.waitForTimeout(600)
  await pick('Laptop'); await page.waitForTimeout(300)
  ok('narrow note names the board width', (await page.textContent('[data-size-note]')) === 'Board is 560 px wide', await page.textContent('[data-size-note]').catch(() => '(none)'))
  ok('narrow board keeps its own size in the frame', (await page.$eval('[data-board][data-path="screens/Login.html"] iframe', e => e.clientWidth)) === 560)
  await shot('t1-08-narrow')

  // Per board, kept across board changes
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.dblclick('[data-board][data-path="screens/Settings.html"] .board-shield'); await page.waitForTimeout(600)
  ok('another board starts at its own size (desktop)', (await label()) === 'Desktop · fills', await label())
  await pick('Mobile')
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await page.dblclick('[data-board][data-path="screens/Login.html"] .board-shield'); await page.waitForTimeout(600)
  ok('the first board still has its size', (await label()) === 'Laptop · 1440 × 900', await label())

  console.log(checks.every(Boolean) ? 'T1 BROWSER CHECKS: all passed' : 'T1 BROWSER CHECKS: FAILURES')
}

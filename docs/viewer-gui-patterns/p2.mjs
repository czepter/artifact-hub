// P2 viewer shell: icon bar, viewport menu, framed page on a grey surface, version bar with Make vN live.
// Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs p2   (the viewport menu itself is covered by t1)
import { makeChecker, mcp, longPage } from './helpers.mjs'

const REVIEW = 'button[aria-label="Review"]'

export async function run({ page, shot, B, api, browser }) {
  const { ok, done } = makeChecker()
  const { id } = await mcp('create_artifact', { title: 'P2 shell', files: [{ path: 'index.html', content: longPage('Version one') }] })
  await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: longPage('Version two') }], label: 'Second' })
  await mcp('publish_files', { id, base_version: 2, files: [{ path: 'index.html', content: longPage('Version three') }], label: 'Third' })
  const line = async () => (await page.textContent('[data-version-line]')).trim()
  const view = () => api(`/api/view/${id}`)
  const loaded = () => page.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false')

  await page.goto(`${B}/a/${id}`); await page.waitForSelector('[data-version-bar]'); await loaded(); await page.waitForTimeout(600)

  // --- the bar: icons with tooltips, the active mode carries its name ---------------------------------------------------------------
  const modes = await page.$$eval('button[aria-label="View"], button[aria-label="Edit"], button[aria-label="Review"]', els => els.map(e => ({ n: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed'), text: e.innerText.trim() })))
  ok('View is the active mode and says so', modes.find(m => m.n === 'View')?.pressed === 'true' && modes.find(m => m.n === 'View')?.text === 'View', JSON.stringify(modes))
  ok('the other modes are icons only', modes.filter(m => m.n !== 'View').every(m => m.text === '' && m.pressed === 'false'), JSON.stringify(modes))
  await page.focus(REVIEW)
  for (let i = 0; i < 2; i++) { await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(500) }
  ok('the tooltip shows on keyboard focus, not only on hover', /Review mode \(C\)/.test(await page.locator('[data-slot="tooltip-content"]').first().textContent().catch(() => '')))
  await page.keyboard.press('c'); await page.waitForTimeout(400)
  ok('the active Review carries its name and the key', /^Review\s*· C$/.test((await page.innerText(REVIEW)).trim()), await page.innerText(REVIEW))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)

  // --- version bar --------------------------------------------------------------------------------------------------------------------------
  ok('on the live version: v3 · live', (await line()) === 'v3 · live', await line())
  ok('later is disabled, earlier is not', await page.isDisabled('[data-step="next"]') && !(await page.isDisabled('[data-step="prev"]')))
  ok('"Live" is shown, disabled', (await page.textContent('[data-make-live]')).trim() === 'Live' && await page.isDisabled('[data-make-live]'))
  await shot('p2-01-version-bar-live')
  await page.click('[data-step="prev"]'); await page.waitForTimeout(900)
  ok('‹ shows the earlier version and names the live one', (await line()) === 'v2 · v3 live', await line())
  ok('the page is the earlier version', (await page.getAttribute('iframe', 'src')).includes('@2/'), await page.getAttribute('iframe', 'src'))
  ok('Make v2 live is offered', (await page.textContent('[data-make-live]')).trim() === 'Make v2 live')
  await shot('p2-02-version-bar-older')
  await page.click('[data-step="prev"]'); await page.waitForTimeout(700)
  ok('at the first version ‹ is disabled', (await line()) === 'v1 · v3 live' && await page.isDisabled('[data-step="prev"]'))
  await page.click('[data-step="next"]'); await page.waitForTimeout(600)
  ok('› goes forward', (await line()) === 'v2 · v3 live')

  // --- Make live asks first -------------------------------------------------------------------------------------------------------------------------
  await page.click('[data-make-live]'); await page.waitForSelector('[role="alertdialog"]')
  ok('it asks before doing anything', /Make v2 live\?/.test(await page.textContent('[role="alertdialog"]')))
  await shot('p2-03-make-live-ask')
  await page.click('[role="alertdialog"] button:has-text("Not now")'); await page.waitForTimeout(400)
  ok('Cancel changes nothing', (await view()).versions.length === 3 && (await line()) === 'v2 · v3 live')
  await page.click('[data-make-live]'); await page.waitForSelector('[role="alertdialog"]')
  await page.click('[role="alertdialog"] button:has-text("Make v2 live")'); await page.waitForTimeout(1800)
  const after = await view()
  ok('v2 is now live as a new version', after.artifact.live === 4 && after.versions.length === 4, JSON.stringify(after.artifact))
  ok('the bar is on the live version again', (await line()) === 'v4 · live', await line())
  ok('and says what happened', /v2 is live as v4/.test(await page.textContent('[data-version-notice]')), await page.textContent('[data-version-notice]').catch(() => ''))
  await shot('p2-04-made-live')

  // --- read-only: no Make live ------------------------------------------------------------------------------------------------------------------------
  await page.route(`**/api/view/${id}*`, async (route) => {
    const url = route.request().url()
    if (route.request().method() !== 'GET' || /\/comments|\/f\//.test(url)) return route.continue().catch(() => {})
    const res = await route.fetch(); const json = await res.json().catch(() => null)
    if (json && 'role' in json) json.role = 'view'
    return route.fulfill({ response: res, json: json ?? undefined })
  })
  await page.reload(); await page.waitForSelector('[data-version-bar]'); await page.waitForTimeout(800)
  await page.click('[data-step="prev"]'); await page.waitForTimeout(700)
  ok('without write access the bar has no Make live', await page.locator('[data-make-live]').count() === 0 && (await line()) === 'v3 · v4 live', await line())
  await page.unroute(`**/api/view/${id}*`)

  // --- one version: no bar -------------------------------------------------------------------------------------------------------------------------------
  const one = await mcp('create_artifact', { title: 'P2 single version', files: [{ path: 'index.html', content: longPage('Only one') }] })
  await page.goto(`${B}/a/${one.id}`); await page.waitForSelector(REVIEW); await page.waitForTimeout(800)
  ok('a single version needs no bar', await page.locator('[data-version-bar]').count() === 0)
  ok('and Compare is disabled', await page.isDisabled('[data-compare-btn]'))

  // --- phone: the bar fits the screen ----------------------------------------------------------------------------------------------------------------------
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const m = await ctx.newPage()
  await m.goto(`${B}/a/${id}`); await m.waitForSelector('[data-version-bar]'); await m.waitForTimeout(1200)
  const fit = await m.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  ok('the toolbar fits a 390 px screen', fit.sw <= fit.iw && fit.iw <= 392, JSON.stringify(fit))
  await m.screenshot({ path: new URL('./img/p2-05-mobile.png', import.meta.url).pathname }); console.log('shot p2-05-mobile')
  await ctx.close()
  done('P2 BROWSER CHECKS')
}

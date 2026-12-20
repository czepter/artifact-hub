// T2 version compare: every state of board 02, driven in a real browser.
import { mcp, makeChecker, longPage } from './helpers.mjs'
export async function run({ page, shot, B, api, ctx }) {
  const { ok, done } = makeChecker()
  const open = (id) => page.goto(`${B}/a/${id}`).then(() => page.waitForSelector('[aria-label="Version"]')).then(() => page.waitForTimeout(1000))
  const openMenu = async () => { await page.click('[aria-label="Version"]'); await page.waitForSelector('[role="listbox"]') }

  // Only one version: the entry is disabled and says why
  const one = await mcp('create_artifact', { title: 'Compare: one version', files: [{ path: 'index.html', content: longPage('Only version') }] })
  await open(one.id); await openMenu()
  ok('the entry is disabled with one version', (await page.getAttribute('[data-compare-item]', 'data-disabled')) !== null)
  ok('and says why', /Needs a second version/.test(await page.textContent('[data-compare-item]')))
  await shot('t2-01-no-earlier-version')
  await page.keyboard.press('Escape')

  // Four versions
  const a = await mcp('create_artifact', { title: 'Compare: four versions', files: [{ path: 'index.html', content: longPage('Title wraps at 360 px in the old design') }] })
  await mcp('publish_files', { id: a.id, base_version: 1, files: [{ path: 'index.html', content: longPage('Title v2') }], label: 'second' })
  await mcp('publish_files', { id: a.id, base_version: 2, files: [{ path: 'index.html', content: longPage('Title v3 shorter') }] })
  await mcp('publish_files', { id: a.id, base_version: 3, files: [{ path: 'index.html', content: longPage('Title v4 shorter still') }], label: 'Title wraps at 360 px' })
  await open(a.id); await openMenu()
  ok('the entry is enabled with earlier versions', (await page.getAttribute('[data-compare-item]', 'data-disabled')) === null)
  await shot('t2-02-version-menu')
  await page.click('[data-compare-item]'); await page.waitForSelector('[data-compare]'); await page.waitForTimeout(1500)
  ok('opens as v3 vs v4', (await page.textContent('[data-pair]')) === 'v3 vs v4 · Live', await page.textContent('[data-pair]'))
  ok('meta counts versions and changed files', /^4 of 4 versions · 1 file changed$/.test(await page.textContent('[data-meta]')), await page.textContent('[data-meta]'))
  const srcs = await page.$$eval('[data-compare] iframe', els => els.map(e => e.getAttribute('src').match(/@(\d+)\//)[1]))
  ok('left is the earlier, right the chosen version', srcs.join() === '3,4', srcs.join())
  const sizes = await page.$$eval('[data-compare] iframe', els => els.map(e => `${e.clientWidth}x${e.clientHeight}`))
  ok('both frames have the same size', sizes[0] === sizes[1], sizes.join())
  ok('v4 is live: the button reads Live and is disabled', (await page.textContent('[data-make-live]')) === 'Live' && await page.isDisabled('[data-make-live]'))
  ok('markers are out of reach behind the compare view', (await page.getAttribute('.stage-body', 'aria-hidden')) === 'true' && (await page.getAttribute('.stage-body', 'inert')) !== null)
  await shot('t2-03-compare-v3-v4')

  // Scroll together
  const left = page.frames().find(f => /cmp=3&/.test(f.url())), right = page.frames().find(f => /cmp=4&/.test(f.url()))
  await left.evaluate(() => window.scrollTo(0, 420)); await page.waitForTimeout(500)
  const ry = await right.evaluate(() => Math.round(window.scrollY))
  ok('scrolling the left page scrolls the right one', Math.abs(ry - 420) <= 2, ry)
  await right.evaluate(() => window.scrollTo(0, 120)); await page.waitForTimeout(500)
  const ly = await left.evaluate(() => Math.round(window.scrollY))
  ok('and the other way round', Math.abs(ly - 120) <= 2, ly)
  await shot('t2-04-scrolled')

  // Arrows change the pair, Esc closes
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1200)
  ok('Left arrow moves to v2 vs v3', (await page.textContent('[data-pair]')) === 'v2 vs v3', await page.textContent('[data-pair]'))
  ok('v3 is not live: Make v3 live is offered', (await page.textContent('[data-make-live]')) === 'Make v3 live' && await page.isEnabled('[data-make-live]'))
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1000)
  ok('Left arrow moves to v1 vs v2', (await page.textContent('[data-pair]')) === 'v1 vs v2')
  ok('the first pair has no further previous', await page.isDisabled('[aria-label="Previous version"]'))
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(800)
  ok('Right arrow moves forward', (await page.textContent('[data-pair]')) === 'v2 vs v3')
  // keys also work with the focus inside a page
  await page.frames().find(f => /cmp=3&/.test(f.url())).evaluate(() => { document.body.tabIndex = -1; document.body.focus() })
  await page.frames().find(f => /cmp=3&/.test(f.url())).locator('body').press('ArrowRight'); await page.waitForTimeout(1000)
  ok('arrows work from inside a page too', (await page.textContent('[data-pair]')) === 'v3 vs v4 · Live', await page.textContent('[data-pair]'))
  await page.frames().find(f => /cmp=4&/.test(f.url())).locator('body').press('Escape'); await page.waitForTimeout(500)
  ok('Esc from inside a page closes', !(await page.$('[data-compare]')))

  // Make live, with a question first
  await openMenu(); await page.click('[data-compare-item]'); await page.waitForSelector('[data-compare]'); await page.waitForTimeout(800)
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(900)
  await page.click('[data-make-live]'); await page.waitForSelector('[role="alertdialog"]')
  ok('the question names the version', /Make v3 live\?/.test(await page.textContent('[role="alertdialog"]')))
  ok('and says what it does', /Everyone with the link will see v3\. You can switch back anytime\./.test(await page.textContent('[role="alertdialog"]')))
  ok('the buttons are Cancel and Make v3 live', (await page.$$eval('[role="alertdialog"] button', bs => bs.map(b => b.textContent.trim()))).join() === 'Cancel,Make v3 live')
  await shot('t2-05-make-live-question')
  await page.click('[role="alertdialog"] >> text=Cancel'); await page.waitForTimeout(300)
    const before = (await api('/api/artifacts')).find(x => x.id === a.id).current_version
  ok('still version 4 after Cancel', before === 4, before)
  await page.click('[data-make-live]'); await page.waitForSelector('[role="alertdialog"]')
  await page.click('[role="alertdialog"] button:has-text("Make v3 live")'); await page.waitForTimeout(1500)
  const after = (await api('/api/artifacts')).find(x => x.id === a.id).current_version
  ok('confirming publishes a new version', after === 5, after)
  ok('the notice says what happened', /v3 is live as v5/.test(await page.textContent('[data-notice]')), await page.textContent('[data-notice]').catch(() => ''))
  ok('v3 now shows Live', (await page.textContent('[data-make-live]')) === 'Live' && await page.isDisabled('[data-make-live]'))
  await shot('t2-06-after-make-live')
  await page.keyboard.press('Escape')

  // Loading: two skeletons
  await page.route('**/f/**', async (route) => { await new Promise(r => setTimeout(r, 3500)); await route.continue().catch(() => {}) })
  await openMenu(); await page.click('[data-compare-item]'); await page.waitForSelector('[data-compare]'); await page.waitForTimeout(700)
  ok('loading shows two skeletons', (await page.$$('[data-compare] [data-frame-status][aria-busy="true"]')).length === 2, (await page.$$('[data-compare] [data-frame-status]')).length)
  await shot('t2-07-loading', { wait: 100 })
  await page.waitForTimeout(4500); await page.unroute('**/f/**')
  ok('both pages appear after loading', (await page.$$('[data-compare] [data-frame-status]')).length === 0)
  await page.keyboard.press('Escape')

  // Error on one side only: the earlier version cannot be fetched
  await page.route(/cmp=4&/, route => route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' }))
  await openMenu(); await page.click('[data-compare-item]')
  await page.waitForSelector('[data-side="before"] [data-frame-status].error', { timeout: 9000 })
  ok('the failing side shows a message', /Could not load/.test(await page.textContent('[data-side="before"] [data-frame-status]')))
  ok('the other side is fine', !(await page.$('[data-side="after"] [data-frame-status]')))
  await shot('t2-08-frame-error')
  await page.unroute(/cmp=4&/)
  await page.click('[data-side="before"] >> text=Retry'); await page.waitForTimeout(2500)
  ok('Retry loads that side', !(await page.$('[data-side="before"] [data-frame-status]')))
  await page.keyboard.press('Escape')

  // Read only: no Make live
  const view = await mcp('share_link', { id: a.id, role: 'view' })
  await page.goto(view.url); await page.waitForSelector('[aria-label="Version"]'); await page.waitForTimeout(800)
  await openMenu(); await page.click('[data-compare-item]'); await page.waitForSelector('[data-compare]'); await page.waitForTimeout(800)
  ok('a read-only viewer can compare', !!(await page.$('[data-pair]')))
  ok('but has no Make live button', !(await page.$('[data-make-live]')))
  await shot('t2-09-read-only')

  // Same size in both frames: pick Mobile while comparing
  await page.goto(`${B}/a/${a.id}`); await page.waitForSelector('[aria-label="Version"]'); await page.waitForTimeout(800)
  await page.click('[data-viewport]'); await page.click('[role="menuitemradio"]:has-text("Mobile")'); await page.waitForTimeout(300)
  await openMenu(); await page.click('[data-compare-item]'); await page.waitForSelector('[data-compare]'); await page.waitForTimeout(1500)
  const ms = await page.$$eval('[data-compare] iframe', els => els.map(e => `${e.clientWidth}x${e.clientHeight}`))
  ok('both frames are laid out at the chosen size', ms.join() === '390x844,390x844', ms.join())
  await shot('t2-10-mobile-size')
  done('T2 BROWSER CHECKS')
}

// P4 hub overview: tiles with preview, "N open" badge, filters, skeleton tiles, and the empty / error / no-access states.
// Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs p4
import { makeChecker, mcp, longPage } from './helpers.mjs'

export async function run({ page, shot, B, api }) {
  const { ok, done } = makeChecker()
  const stamp = Date.now().toString(36)
  const ws = await mcp('create_workspace', { name: `P4 ${stamp}` })
  const wsEmpty = await mcp('create_workspace', { name: `P4 empty ${stamp}` })
  const make = async (title) => (await mcp('create_artifact', { title, files: [{ path: 'index.html', content: longPage(title) }], workspace: ws.id })).id
  const review = await make('Needs a look')
  const quiet = await make('Quiet one')
  const second = await make('Two versions')
  await mcp('publish_files', { id: second, base_version: 1, files: [{ path: 'index.html', content: longPage('Two versions, again') }], label: 'v2' })
  for (const body of ['First note', 'Second note']) await api(`/api/view/${review}/comments`, { body, board: 'index.html', version: 1 })
  const me = await api('/api/me')
  const url = `${B}/artifacts?workspace=${ws.id}`
  const tiles = () => page.$$eval('[data-tile]', els => els.map(e => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), badge: e.querySelector('[data-tile-badge]')?.textContent.trim() ?? null })))

  await page.goto(url); await page.waitForSelector('[data-tile]'); await page.waitForTimeout(1200)
  const t = await tiles()
  ok('three tiles', t.length === 3, JSON.stringify(t))
  ok('the header counts them', /Workspace · 3 artifacts/.test(await page.textContent('[data-count]')), await page.textContent('[data-count]'))
  const r = t.find(x => x.text.startsWith('Needs a look'))
  ok('open threads show as text on the preview: "2 open"', r?.badge === '2 open', JSON.stringify(r))
  ok('a quiet tile has no badge', t.find(x => x.text.startsWith('Quiet one'))?.badge === null)
  ok('the meta line reads version, Live, age', /v1 · Live · /.test(r.text) && /v2 · Live · /.test(t.find(x => x.text.startsWith('Two versions')).text), JSON.stringify(t.map(x => x.text)))
  ok('the whole tile is one link', await page.$$eval('[data-tile] a', as => as.length === 3 && as.every(a => a.getAttribute('href').startsWith('/a/'))))
  ok('there is a dashed New artifact tile at the end', (await page.textContent('[data-new-tile]')).trim() === 'New artifact')
  ok('the search is named "Search artifacts"', await page.getAttribute('input[type="search"]', 'placeholder') === 'Search artifacts')
  await shot('p4-01-tiles')

  // --- filters -------------------------------------------------------------------------------------------------------------------
  const chips = await page.$$eval('ul[aria-label="Filter"] button', bs => bs.map(b => b.innerText.replace(/\s+/g, ' ').trim()))
  ok('filters: All, Needs review, Mine, Approved, then Shared and Canvas, each with its count', chips.join('|') === 'All 3|Needs review 1|Mine 3|Approved 0|Shared 0|Canvas 0', chips.join('|'))
  await page.click('ul[aria-label="Filter"] button:has-text("Needs review")'); await page.waitForTimeout(300)
  ok('Needs review keeps what has open threads', (await tiles()).length === 1 && (await tiles())[0].text.startsWith('Needs a look'))
  await shot('p4-02-needs-review')
  await page.click('ul[aria-label="Filter"] button:has-text("Approved")'); await page.waitForTimeout(300)
  ok('an empty filter says so and offers Show all', /Nothing in Approved here/.test(await page.textContent('[role="status"]')) && await page.locator('button:has-text("Show all")').count() === 1)
  await page.click('button:has-text("Show all")'); await page.waitForTimeout(300)
  ok('Show all brings the tiles back', (await tiles()).length === 3)
  ok('Mine is "created by me": the API stores the creator', (await api('/api/artifacts?cards=1&workspace=' + ws.id)).every(a => a.created_by === me.id), me.id)

  // --- focus ring and keyboard ---------------------------------------------------------------------------------------------------------
  await page.focus('[data-tile] a'); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab')
  ok('a tile takes keyboard focus', await page.evaluate(() => !!document.activeElement?.closest('[data-tile]')))
  await shot('p4-03-focus')

  // --- loading: skeleton tiles, no spinner -----------------------------------------------------------------------------------------------
  const key = `**/api/artifacts?cards=1*`
  await page.route('**/api/artifacts?*cards=1*', async (route) => { await new Promise(r => setTimeout(r, 2500)); await route.continue() })
  await page.goto(url + '&x=1'); await page.waitForSelector('[data-skeleton]', { timeout: 4000 }).catch(() => {})
  ok('while loading: skeleton tiles', await page.locator('[data-skeleton-tile]').count() === 8)
  ok('and no spinner', await page.locator('[data-skeleton] .animate-spin').count() === 0)
  ok('the loading state is announced', /Loading/.test(await page.textContent('[data-skeleton] .sr-only')))
  await shot('p4-04-loading', { wait: 100 })
  await page.waitForSelector('[data-tile]', { timeout: 8000 })
  await page.unroute('**/api/artifacts?*cards=1*')

  // --- empty ---------------------------------------------------------------------------------------------------------------------
  await page.goto(`${B}/artifacts?workspace=${wsEmpty.id}`); await page.waitForSelector('[data-state="empty"]')
  const empty = (await page.textContent('[data-state="empty"]')).replace(/\s+/g, ' ')
  ok('empty: the board’s texts', /Nothing here yet/.test(empty) && /Publish a page or a canvas from your agent, or drop files here\./.test(empty), empty)
  ok('empty: New artifact', (await page.textContent('[data-new-artifact]')).trim() === 'New artifact')
  await shot('p4-05-empty')

  // --- error with Retry ----------------------------------------------------------------------------------------------------------------------
  let fail = true
  await page.route('**/api/artifacts?*cards=1*', route => fail ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"statusMessage":"boom"}' }) : route.continue())
  await page.goto(url + '&e=1'); await page.waitForSelector('[data-state="error"]')
  const err = (await page.textContent('[data-state="error"]')).replace(/\s+/g, ' ')
  ok('error: the board’s texts', /Couldn’t load artifacts/.test(err) && /Check your connection and try again\./.test(err), err)
  await shot('p4-06-error')
  fail = false
  await page.click('[data-retry]'); await page.waitForSelector('[data-tile]', { timeout: 6000 })
  ok('Retry loads the tiles', (await tiles()).length === 3)
  await page.unroute('**/api/artifacts?*cards=1*')

  // --- no access -----------------------------------------------------------------------------------------------------------------------
  await page.route('**/api/artifacts?*cards=1*', route => route.fulfill({ status: 403, contentType: 'application/json', body: '{"statusMessage":"Forbidden"}' }))
  await page.goto(url + '&f=1'); await page.waitForSelector('[data-state="forbidden"]')
  const forb = (await page.textContent('[data-state="forbidden"]')).replace(/\s+/g, ' ')
  ok('no access: the board’s texts, and no button', /You don’t have access to this workspace/.test(forb) && /Ask the owner to invite you\./.test(forb) && await page.locator('[data-state="forbidden"] button').count() === 0, forb)
  await shot('p4-07-no-access')
  await page.unroute('**/api/artifacts?*cards=1*')

  // --- drop a .zip --------------------------------------------------------------------------------------------------------------------------
  await page.goto(url + '&d=1'); await page.waitForSelector('[data-tile]'); await page.waitForTimeout(500)
  await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.zip', { type: 'application/zip' })); window.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, cancelable: true })) })
  ok('dragging a file over the page shows the drop area', await page.locator('[data-drop]').count() === 1)
  await shot('p4-08-drop')
  await page.evaluate(() => window.dispatchEvent(new DragEvent('dragleave', { relatedTarget: null })))
  ok('and it goes away when the file leaves', await page.locator('[data-drop]').count() === 0)

  // --- mobile: one column, search above the filters -------------------------------------------------------------------------------------
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(url + '&m=1'); await page.waitForSelector('[data-tile]'); await page.waitForTimeout(800)
  const xs = await page.$$eval('[data-tile]', els => [...new Set(els.map(e => Math.round(e.getBoundingClientRect().left)))])
  ok('one column on a phone', xs.length === 1, xs)
  const ySearch = await page.$eval('input[type="search"]', e => e.getBoundingClientRect().top), yFilter = await page.$eval('ul[aria-label="Filter"]', e => e.getBoundingClientRect().top)
  ok('search sits above the filters', ySearch < yFilter)
  ok('nothing scrolls sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await shot('p4-09-mobile')

  done('P4 BROWSER CHECKS')
}

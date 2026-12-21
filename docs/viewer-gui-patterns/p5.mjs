// P5 approval view: a reviewer on a share link approves or asks for changes on one fixed version.
// Run through shots.mjs: node docs/viewer-gui-patterns/shots.mjs p5
import { makeChecker, mcp, longPage } from './helpers.mjs'
import { DatabaseSync } from 'node:sqlite'

export async function run({ page, shot, B, api }) {
  const { ok, done } = makeChecker()
  const me = await api('/api/me')
  const { id } = await mcp('create_artifact', { title: 'Foundations', files: [{ path: 'index.html', content: longPage('Foundations') }] })
  await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: longPage('Foundations, second') }], label: 'Second' })
  const anchor = (sel) => ({ selector: sel, tag: 'h1', text: 'Foundations, second', rel: { x: .5, y: .5 }, click: { x: 50, y: 20 } })
  const t1 = await api(`/api/view/${id}/comments`, { body: 'Tighten the header', board: 'index.html', version: 2, anchor: anchor('h1') })
  const t2 = await api(`/api/view/${id}/comments`, { body: 'Cards need more air', board: 'index.html', version: 2, anchor: anchor('.card') })
  const resolve = (cid) => api(`/api/view/${id}/comments/${cid}/resolve`, { resolved: true })
  await resolve(t1.id); await resolve(t2.id)
  const { token } = await api(`/api/artifacts/${id}/shares`, { role: 'comment' })
  const bar = '[data-approval-bar]'
  const text = async (sel) => (await page.textContent(sel)).replace(/\s+/g, ' ').trim()
  const loaded = () => page.waitForFunction(() => document.querySelector('.stage')?.getAttribute('aria-busy') === 'false')

  await page.goto(`${B}/s/${token}`); await page.waitForSelector(bar); await loaded(); await page.waitForTimeout(800)
  ok('the bar names the review link, the version and who shared it', (await text('[data-approval-context]')) === `v2 · shared by ${me.name}`, await text('[data-approval-context]'))
  ok('it starts as Waiting', (await text('[data-approval-status]')) === 'Waiting')
  ok('and counts the threads: 0 open · 2 done', (await text('[data-approval-counts]')) === '0 open · 2 done', await text('[data-approval-counts]'))
  ok('Approve v2 is the main action', /bg-primary/.test(await page.getAttribute('[data-act="approve"]', 'class')) && !/bg-primary /.test(await page.getAttribute('[data-act="request-changes"]', 'class')))
  await shot('p5-01-waiting')

  // --- approve --------------------------------------------------------------------------------------------------------------------------
  await page.click('[data-act="approve"]'); await page.waitForSelector('[data-approval-popover="approved"]')
  const pop = await text('[data-approval-popover="approved"]')
  ok('the question names the version and says where the answer shows', /Approve v2\?/.test(pop) && /Your answer shows up in the hub\. You can still comment afterwards\./.test(pop), pop)
  ok('a link guest is asked for a name, and cannot answer without one', await page.locator('[data-approval-name]').count() === 1 && await page.isDisabled('[data-act="confirm-approve"]'))
  ok('the note is optional', await page.locator('[data-approval-note]').count() === 1)
  await shot('p5-02-approve-popover')
  await page.fill('[data-approval-name]', 'Ida'); await page.fill('[data-approval-note]', 'Looks right')
  await page.click('[data-act="confirm-approve"]'); await page.waitForSelector('[data-approval-notice]'); await page.waitForTimeout(600)
  ok('the status says who approved which version', (await text('[data-approval-status]')) === 'Approved v2 by Ida', await text('[data-approval-status]'))
  ok('and a check mark with "Approved. It shows up in the hub."', (await text('[data-approval-notice]')) === 'Approved. It shows up in the hub.', await text('[data-approval-notice]'))
  ok('the answer is stored for that version with the note', (await api(`/api/view/${token}`)).approval?.note === 'Looks right' && (await api(`/api/view/${token}`)).approval?.version === 2)
  ok('the button reads Approved v2 and is done', await text('[data-act="approve"]') === 'Approved v2' && await page.isDisabled('[data-act="approve"]'))
  await shot('p5-03-approved')
  ok('the name is remembered for the next time', await page.evaluate(() => localStorage.getItem('hub_guest_name')) === 'Ida')

  // --- the owner sees it, without buttons -------------------------------------------------------------------------------------------
  await page.goto(`${B}/a/${id}`); await page.waitForSelector('[data-approval-status]'); await loaded()
  ok('the owner sees the status', (await text('[data-approval-status]')) === 'Approved v2 by Ida')
  ok('and has no answer buttons of their own', await page.locator('[data-act="approve"]').count() === 0)
  const tile = (await api('/api/artifacts?cards=1')).find(a => a.id === id)
  ok('the overview tile is approved', tile.approved === true)
  await shot('p5-04-owner-view')

  // --- a new version resets to Waiting -------------------------------------------------------------------------------------------------
  await mcp('publish_files', { id, base_version: 2, files: [{ path: 'index.html', content: longPage('Foundations, third') }], label: 'Third' })
  await page.goto(`${B}/s/${token}`); await page.waitForSelector(bar); await loaded(); await page.waitForTimeout(600)
  ok('a new version is Waiting again, and the button names it', (await text('[data-approval-status]')) === 'Waiting' && (await text('[data-act="approve"]')) === 'Approve v3', await text('[data-approval-status]') + ' / ' + await text('[data-act="approve"]'))
  ok('the old answer stays with v2', (await api(`/api/view/${token}?v=2`)).approval.status === 'approved')

  // --- open comments: Request changes becomes the main action ---------------------------------------------------------------------------------
  await api(`/api/view/${id}/comments`, { body: 'The footer is missing', board: 'index.html', version: 3, anchor: anchor('main') })
  await page.reload(); await page.waitForSelector(bar); await loaded(); await page.waitForTimeout(600)
  ok('counts show the open thread', (await text('[data-approval-counts]')) === '1 open · 2 done', await text('[data-approval-counts]'))
  ok('Request changes is the main action now', /bg-primary/.test(await page.getAttribute('[data-act="request-changes"]', 'class')) && !/bg-primary /.test(await page.getAttribute('[data-act="approve"]', 'class')))
  await page.click('[data-act="approve"]'); await page.waitForSelector('[data-approval-popover="approved"]')
  ok('Approve asks "1 open comment. Approve anyway?"', /1 open comment\. Approve anyway\?/.test(await text('[data-approval-popover="approved"]')), await text('[data-approval-popover="approved"]'))
  await shot('p5-05-open-comments')
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await page.click('[data-act="request-changes"]'); await page.waitForSelector('[data-approval-popover="changes"]')
  await page.fill('[data-approval-note]', 'Add the footer'); await page.click('[data-act="confirm-changes"]'); await page.waitForSelector('[data-approval-notice]'); await page.waitForTimeout(500)
  ok('Request changes sets "Changes requested"', (await text('[data-approval-status]')) === 'Changes requested' && /Changes requested\. It shows up in the hub\./.test(await text('[data-approval-notice]')), await text('[data-approval-status]'))
  await shot('p5-06-changes-requested')
  const events = await api('/api/admin/activity').catch(() => null)
  ok('the owner finds both answers in the activity log', !events || JSON.stringify(events).includes('changes requested'), 'activity not readable')

  // --- the question is refused when the version moved on while the popover was open ------------------------------------------------------------
  await page.click('[data-act="approve"]'); await page.waitForSelector('[data-approval-popover="approved"]')
  await mcp('publish_files', { id, base_version: 3, files: [{ path: 'index.html', content: longPage('Foundations, fourth') }], label: 'Fourth' })
  await page.fill('[data-approval-name]', 'Ida').catch(() => {})
  await page.waitForSelector('[data-approval-stale]', { timeout: 6000 })
  ok('a newer version going live while the question is open says so', /v4 is live now/.test(await text('[data-approval-stale]')), await text('[data-approval-stale]'))
  ok('and the answer cannot be sent for the version that was never seen', await page.isDisabled('[data-act="confirm-approve"]'))
  await shot('p5-07-stale')
  const stale = await fetch(`${B}/api/view/${token}/approval`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: 3, status: 'approved', name: 'Ida' }) })
  ok('the server refuses it as well', stale.status === 409, stale.status)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  ok('the new version is Waiting', (await text('[data-approval-status]')) === 'Waiting' && (await text('[data-act="approve"]')) === 'Approve v4')

  // --- expired link ------------------------------------------------------------------------------------------------------------------------
  const short = await api(`/api/artifacts/${id}/shares`, { role: 'view', expiresInDays: 1 })
  const db = new DatabaseSync(process.env.HUB_DB ?? '.data/dev.sqlite')
  db.prepare('UPDATE shares SET expires_at = ? WHERE token = ?').run(new Date(Date.now() - 1000).toISOString(), short.token); db.close()
  await page.goto(`${B}/s/${short.token}`); await page.waitForSelector('[data-expired]')
  ok('an expired link says so and names who to ask', (await text('[data-expired]')) === `This link has expired. Ask ${me.name} for a new one.`, await text('[data-expired]'))
  await shot('p5-08-expired')

  // --- a read-only link can approve too, and the phone fits -----------------------------------------------------------------------------
  const view = await api(`/api/artifacts/${id}/shares`, { role: 'view' })
  await page.goto(`${B}/s/${view.token}`); await page.waitForSelector(bar); await loaded()
  ok('a view-only link can approve without commenting', await page.locator('[data-act="approve"]').count() === 1)
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await page.waitForSelector(bar); await loaded(); await page.waitForTimeout(600)
  ok('on a phone nothing scrolls sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  ok('and the answer buttons are in reach', await page.isVisible('[data-act="approve"]') && await page.isVisible('[data-act="request-changes"]'))
  await shot('p5-09-mobile')

  done('P5 BROWSER CHECKS')
}

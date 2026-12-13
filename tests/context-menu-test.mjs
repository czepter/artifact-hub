// Right-click inside a board in a real browser: what the frame reports to the viewer, and when the browser keeps its own menu.
// Run: npx tsx tests/context-menu-test.mjs
import http from 'node:http'
import { chromium } from 'playwright-core'
import { instrumentHtml } from '../server/utils/frame.ts'

let fails = 0
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++ }

const page = `<!doctype html><html><body>
  <h1 data-hub-id="title">Orders</h1>
  <p id="plain" data-hub-id="plain">Plain <b>text</b></p>
  <input id="field" value="x">
  <div id="own" oncontextmenu="event.preventDefault()">page menu</div>
  </body></html>`
const host = '<!doctype html><iframe id="f" src="/p.html" style="width:800px;height:600px;border:0"></iframe><script>window.msgs=[];addEventListener("message",e=>{if(e.data&&/^hub:(context-menu|picked)$/.test(e.data.type))msgs.push(e.data)});window.send=m=>document.getElementById("f").contentWindow.postMessage(m,"*")</script>'

const server = http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html')
  res.end(req.url === '/' ? host : instrumentHtml(page))
})
await new Promise(r => server.listen(0, r))
const browser = await chromium.launch()
const pg = await browser.newPage()
pg.on('pageerror', e => { console.log('PAGEERR', e.message); fails++ })
await pg.goto(`http://127.0.0.1:${server.address().port}/`)
const f = pg.frameLocator('#f')
await pg.waitForTimeout(300)

/** Right-clicks and returns the messages it caused. */
async function rightClick(sel, opts = {}) {
  await pg.evaluate(() => { window.msgs.length = 0 })
  await f.locator(sel).click({ button: 'right', ...opts })
  await pg.waitForTimeout(100)
  return pg.evaluate(() => window.msgs)
}
const send = m => pg.evaluate(msg => window.send(msg), m)

let [m] = await rightClick('h1')
ok('right-click reports the element', m?.type === 'hub:context-menu' && m.anchor.selector === '[data-hub-id="title"]' && m.anchor.tag === 'h1' && m.text === 'Orders' && !m.edit, m)
ok('coordinates are inside the frame', m && m.x === m.anchor.click.x && m.x > 0 && m.y > 0, m)
ok('Shift keeps the browser menu', !(await rightClick('h1', { modifiers: ['Shift'] })).length)
ok('text fields keep the browser menu', !(await rightClick('#field')).length)
ok('a page that handles the event itself keeps it', !(await rightClick('#own')).length)

await send({ type: 'hub:comment-mode', enabled: true })
ok('in comment mode text fields are commentable', (await rightClick('#field'))[0]?.anchor.tag === 'input')
await send({ type: 'hub:comment-mode', enabled: false })

const box = await f.locator('h1').boundingBox()
const frame = await pg.locator('#f').boundingBox()
await pg.evaluate(() => { window.msgs.length = 0 })
await send({ type: 'hub:pick', req: 7, x: box.x - frame.x + 3, y: box.y - frame.y + 3 })
await pg.waitForTimeout(100)
;[m] = await pg.evaluate(() => window.msgs)
ok('pick finds the element at a point', m?.type === 'hub:picked' && m.req === 7 && m.anchor.tag === 'h1', m)

await send({ type: 'hub:edit-mode', enabled: true })
;[m] = await rightClick('#plain')
ok('in edit mode the editor reports once', m?.edit === true && (await pg.evaluate(() => window.msgs.length)) === 1, m)

await browser.close()
server.close()
console.log(fails ? `${fails} failed` : 'all passed')
process.exit(fails ? 1 : 0)

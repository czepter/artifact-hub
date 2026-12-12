// Unit tests for the browser pool, board dependencies and publish revisions. No Chromium, no server needed:
//   npx tsx tests/e2e/render-pool-unit.ts
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBrowserPool } from '../../server/utils/render/pool'
import { attemptBoard, settleBoard, type Outcome } from '../../server/utils/render/browser'
import { analyze, extractText, type DepFile } from '../../server/utils/render/deps'

let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 300)); if (!c) fails++ }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

// --- the pool, with a fake browser
function fake() {
  const state = { launches: 0, closes: 0, browsers: [] as any[], failNext: false, delay: 0 }
  const launch = async () => {
    state.launches++
    if (state.delay) await sleep(state.delay)
    if (state.failNext) throw new Error('no browser')
    let handler: (() => void) | undefined
    const b: any = { id: state.launches, connected: true, isConnected: () => b.connected, close: async () => { state.closes++; b.connected = false }, on: (_: string, cb: () => void) => { handler = cb }, die: () => { b.connected = false; handler?.() } }
    state.browsers.push(b)
    return b
  }
  return { state, launch }
}

{ // overlapping uses, then a long one: the old idle timer must not close the browser under it (defect 1)
  const f = fake(), pool = createBrowserPool({ launch: f.launch, idleMs: 60 })
  await Promise.all([pool.use(async () => sleep(5)), pool.use(async () => sleep(5))])
  const long = pool.use(async (b) => { await sleep(200); return b.isConnected() })
  ok('a long use after overlapping uses is not closed midway', await long === true && f.state.launches === 1, f.state)
  await sleep(150)
  ok('closes idleMs after the last use', f.state.closes === 1, f.state)
}
{ // concurrent callers share one launch
  const f = fake(); f.state.delay = 30
  const pool = createBrowserPool({ launch: f.launch, idleMs: 1000 })
  const got = await Promise.all([1, 2, 3, 4].map(() => pool.use(async b => b.id)))
  ok('concurrent callers share a single launch', f.state.launches === 1 && got.every(x => x === 1), [f.state.launches, got])
  await pool.use(async b => { f.state.browsers[0].die() })
  const after = await Promise.all([1, 2, 3].map(() => pool.use(async b => b.id)))
  ok('concurrent callers after a disconnect launch exactly one browser', f.state.launches === 2 && after.every(x => x === 2), [f.state.launches, after])
}
{ // one at a time, FIFO, a throwing use does not block
  const f = fake(), pool = createBrowserPool({ launch: f.launch, idleMs: 1000 })
  let now = 0, peak = 0; const order: number[] = []
  const job = (i: number, throws = false) => pool.use(async () => { now++; peak = Math.max(peak, now); order.push(i); await sleep(10); now--; if (throws) throw new Error('boom') })
  const res = await Promise.allSettled([job(1), job(2, true), job(3), job(4)])
  ok('never more than one use at once, in order', peak === 1 && order.join() === '1,2,3,4', [peak, order])
  ok('a throwing use rejects for its caller only and does not block the lane', res.map(r => r.status).join() === 'fulfilled,rejected,fulfilled,fulfilled', res.map(r => r.status))
}
{ // a failed launch is not retried at once
  const f = fake(); f.state.failNext = true
  const pool = createBrowserPool({ launch: f.launch, idleMs: 1000, retryMs: 80 })
  const a = await pool.use(async () => 1), b = await pool.use(async () => 1)
  ok('a failed launch gives null and is not retried at once', a === null && b === null && f.state.launches === 1 && !(await pool.available()), f.state)
  f.state.failNext = false; await sleep(100)
  ok('...but is retried after the wait', await pool.use(async () => 7) === 7 && f.state.launches === 2, f.state)
}
{ // available(): without canLaunch it starts a browser and still ends in an idle close; with canLaunch it starts none
  const f = fake(), pool = createBrowserPool({ launch: f.launch, idleMs: 40 })
  ok('available() launches when it cannot tell otherwise', await pool.available() && f.state.launches === 1)
  await sleep(100)
  ok('...and that browser closes when idle', f.state.closes === 1, f.state)
  const g = fake(), p2 = createBrowserPool({ launch: g.launch, idleMs: 40, canLaunch: () => true })
  ok('available() with canLaunch starts no browser', await p2.available() && g.state.launches === 0)
  const h = fake(), p3 = createBrowserPool({ launch: h.launch, idleMs: 40, canLaunch: () => false })
  ok('available() is false when canLaunch says so', !(await p3.available()))
}
{ // discard
  const f = fake(), pool = createBrowserPool({ launch: f.launch, idleMs: 1000 })
  await pool.use(async b => pool.discard(b))
  ok('discard closes the browser and the next use gets a fresh one', f.state.closes === 1 && await pool.use(async b => b.id) === 2, f.state)
}

// --- one board's try, retry and classification (fake browser)
{
  const shot = { uri: 'data:x', w: 1, h: 1 }
  const mk = (o: { connected?: boolean, ctxDelay?: number } = {}) => {
    const st = { discards: 0, ctxClosed: 0, ctxMade: 0 }
    const browser = { isConnected: () => o.connected !== false }
    const newContext = async () => { if (o.ctxDelay) await sleep(o.ctxDelay); st.ctxMade++; return { close: async () => { st.ctxClosed++ } } }
    return { st, browser, newContext }
  }
  const run = (m: ReturnType<typeof mk>, draw: () => Promise<any>, ms = 50) => attemptBoard({ browser: m.browser, discard: () => { m.st.discards++ }, newContext: m.newContext, setup: async () => {}, draw, ms, closeMs: 20, label: 't' })
  const quiet = console.warn; console.warn = () => {}
  const a = mk(), ra = await run(a, async () => shot)
  ok('attempt: a drawn board is ok and its context is closed', ra.kind === 'ok' && a.st.ctxClosed === 1)
  const b = mk(), rb = await run(b, () => sleep(500) as any)
  ok('attempt: a timeout on a live browser is the board\'s own failure', rb.kind === 'broken' && b.st.discards === 0 && b.st.ctxClosed === 1, rb)
  const c = mk({ connected: false }), rc = await run(c, async () => { throw new Error('Target closed') })
  ok('attempt: an error on a dead browser is "gone"', rc.kind === 'gone', rc)
  const d = mk({ ctxDelay: 200 }), rd = await run(d, async () => shot)
  ok('attempt: no context within the deadline is "gone" and discards the frozen browser', rd.kind === 'gone' && d.st.discards === 1, [rd, d.st])
  await sleep(250)
  ok('attempt: a context that arrives late is closed, not leaked', d.st.ctxMade === 1 && d.st.ctxClosed === 1, d.st)
  let hang = 0
  const e: any = { isConnected: () => true }, re = await attemptBoard({ browser: e, discard: () => { hang++ }, newContext: async () => ({ close: () => new Promise(() => {}) }), setup: async () => {}, draw: async () => shot, ms: 50, closeMs: 20, label: 't' })
  ok('attempt: a context that will not close discards the browser, the picture stays', re.kind === 'ok' && hang === 1, [re, hang])
  console.warn = quiet

  let n = 0
  const seq = (...r: (Outcome | null)[]) => async () => r[n++] ?? null
  n = 0; ok('settle: ok first time is not retried', (await settleBoard(seq({ kind: 'ok', shot })))?.kind === 'ok' && n === 1)
  n = 0; ok('settle: gone then ok is the retry\'s result', (await settleBoard(seq({ kind: 'gone' }, { kind: 'ok', shot })))?.kind === 'ok' && n === 2)
  n = 0; ok('settle: gone twice (a board that kills the browser) is broken', (await settleBoard(seq({ kind: 'gone' }, { kind: 'gone' })))?.kind === 'broken' && n === 2)
  n = 0; ok('settle: gone then no browser at all is null, not broken', (await settleBoard(seq({ kind: 'gone' }, null))) === null)
  n = 0; ok('settle: no browser at all is null and not retried', (await settleBoard(seq(null))) === null && n === 1)
  n = 0; ok('settle: broken is not retried', (await settleBoard(seq({ kind: 'broken' })))?.kind === 'broken' && n === 1)
}

// --- board dependencies
const file = (path: string, rev: number, text?: string): DepFile => {
  const html = /\.html?$/.test(path)
  return { path, rev, html, asset: !html && path !== 'canvas.json', text: text === undefined ? null : extractText(text) }
}
const base = () => [
  file('a.html', 1, '<link rel="stylesheet" href="css/a.css"><img src="img/a.png">'),
  file('b.html', 1, '<link rel="stylesheet" href="b.css">'),
  file('css/a.css', 2, 'body{background:url(../img/bg.png)}'), file('b.css', 3, 'p{color:red}'),
  file('img/a.png', 4), file('img/bg.png', 5),
  file('canvas.json', 9, '{"boards":{"a.html":{},"b.html":{}},"notes":{"n":{"src":"assets/x.png"}}}'), file('assets/x.png', 8),
]
{
  const d = analyze(base())
  ok('css used by one board only: the other does not depend on it', d.of('a.html').assets === 5 && d.of('b.html').assets === 3, [d.of('a.html'), d.of('b.html')])
  ok('transitive: css -> image counts for the board that uses the css', analyze(base().map(f => f.path === 'img/bg.png' ? { ...f, rev: 7 } : f)).of('a.html').assets === 7)
  ok('a canvas note image (named by canvas.json only) is no board dependency', d.of('a.html').assets !== 8 && d.of('b.html').assets !== 8)
  ok('no _shared mention: shared library does not matter', !d.of('a.html').shared)
}
{
  const fs = [...base(), file('img/runtime.png', 20)]
  ok('an asset named by no text file counts for every board', analyze(fs).of('b.html').assets === 20 && analyze(fs).of('a.html').assets === 20)
}
{
  const d = analyze([file('a.html', 1, '<dc-import name="buttons"><link href="a.css">'), file('b.html', 1, 'plain'), file('a.css', 2, 'x'), file('other.png', 30), file('c.html', 1, '<img src="other.png">')])
  ok('dc-import: the board depends on all assets and the shared library', d.of('a.html').assets === 30 && d.of('a.html').shared, d.of('a.html'))
  ok('dc-import in another page of the closure counts too', analyze([file('a.html', 1, '<a href="c.html">'), file('c.html', 1, '<dc-import name="x">'), file('z.png', 40), file('q.html', 1, 'x.png z.png')]).of('a.html').assets === 40)
  ok('...but not for a board that does not reach it', d.of('b.html').assets === 0 && !d.of('b.html').shared, d.of('b.html'))
}
{
  const fs = [file('a.html', 1, '<img src="my photo.png">'), file('b.html', 1, 'x'), file('my photo.png', 6), file('c.png', 1), file('d.png', 1)]
  ok('a name with a space is not missed (counts for every board)', analyze(fs).of('b.html').assets >= 6 && analyze(fs).of('a.html').assets === 6)
  const enc = analyze([file('a.html', 1, '<img src="caf%C3%A9.png">'), file('b.html', 1, '<img src="c.png">'), file('café.png', 6), file('c.png', 2)])
  ok('percent-encoded references match the real name', enc.of('a.html').assets === 6 && enc.of('b.html').assets === 2, [enc.of('a.html'), enc.of('b.html')])
  ok('an extensionless asset counts for every board', analyze([file('a.html', 1, 'x'), file('LICENSE', 12)]).of('a.html').assets === 12)
}
{
  const s = analyze([file('a.html', 1, '<link href="_shared/tokens.css">'), file('b.html', 1, '<link href="b.css">'), file('b.css', 2, '')]), s2 = analyze([file('a.html', 1, '<link href="a.css">'), file('a.css', 2, '@import "../_shared/x.css"')])
  ok('_shared in the page: shared matters', s.of('a.html').shared && !s.of('b.html').shared)
  ok('_shared in a stylesheet of the closure: shared matters', s2.of('a.html').shared)
}

{
  const j = analyze([file('a.html', 1, '<script src="app.jsx">'), file('b.html', 1, '<img src="img.png">'), file('app.jsx', 2, 'import "img.png"'), file('img.png', 9)])
  ok('text of any non-binary type is scanned (.jsx names an image)', j.of('a.html').assets === 9 && j.of('b.html').assets === 9)
  ok('...so a board that does not reach it is not affected', analyze([file('a.html', 1, '<script src="app.jsx">'), file('b.html', 1, 'x'), file('app.jsx', 2, 'img.png'), file('img.png', 9)]).of('b.html').assets === 0)
  const r = analyze([file('a.html', 1, 'x'), file('b.html', 1, 'x'), file('runtime.js', 3, 'load("foo.png")'), file('foo.png', 11)])
  ok('an unnamed asset that is text is walked: what it names counts for every board', r.of('a.html').assets === 11 && r.of('b.html').assets === 11, [r.of('a.html'), r.of('b.html')])
  ok('...and its dc-import or _shared mention applies to every board', analyze([file('a.html', 1, 'x'), file('runtime.js', 3, 'fetch("_shared/x.css")')]).of('a.html').shared)
}

// --- publish keeps the revision of an unchanged file (throwaway database)
const dir = mkdtempSync(join(tmpdir(), 'hub-pool-unit-'))
process.env.HUB_DB = join(dir, 'hub.sqlite')
;(globalThis as any).createError = (o: any) => Object.assign(new Error(o.statusMessage), o)
const { publish, listFiles } = await import('../../server/utils/store')
const { thumbInfo } = await import('../../server/utils/render/thumb')
const rev = (id: string, v: number, p: string) => listFiles(id, v).find(f => f.path === p)!.rev
const canvas = JSON.stringify({ boards: { 'a.html': { x: 0, y: 0, w: 400, h: 300 }, 'b.html': { x: 500, y: 0, w: 400, h: 300 } }, order: ['a.html', 'b.html'], notes: {} })
const f1 = [{ path: 'canvas.json', content: canvas }, { path: 'a.html', content: '<link href="a.css"><img src="p.png">' }, { path: 'b.html', content: '<link href="b.css">' }, { path: 'a.css', content: 'a{}' }, { path: 'b.css', content: 'b{}' }, { path: 'p.png', content: Buffer.from('png1').toString('base64'), encoding: 'base64' as const }]
const v1 = publish({ title: 'T', files: f1 })
const id = v1.id
const k = (v: number, p: string) => thumbInfo(id, v, p)!.key
const v2 = publish({ id, baseVersion: 1, files: [{ path: 'a.css', content: 'a{}' }, { path: 'p.png', content: Buffer.from('png1').toString('base64'), encoding: 'base64' }] })
ok('identical files sent again keep their revision', rev(id, 2, 'a.css') === 1 && rev(id, 2, 'p.png') === 1, listFiles(id, 2))
ok('...and so the pictures keep their keys', k(1, 'a.html') === k(2, 'a.html') && k(1, 'b.html') === k(2, 'b.html'))
publish({ id, baseVersion: 2, files: [{ path: 'a.css', content: 'a{color:red}' }, { path: 'p.png', content: Buffer.from('png1').toString('base64'), encoding: 'base64' }] })
ok('changed content bumps the revision, unchanged stays', rev(id, 3, 'a.css') === 3 && rev(id, 3, 'p.png') === 1, listFiles(id, 3))
ok('only the board using the changed css gets a new key', k(3, 'a.html') !== k(2, 'a.html') && k(3, 'b.html') === k(2, 'b.html'))
publish({ id, baseVersion: 3, files: [{ path: 'b.css', content: 'b{}' }] })
ok('a single identical file sent alone keeps its revision', rev(id, 4, 'b.css') === 1)
publish({ id, baseVersion: 4, files: [{ path: 'p.png', content: Buffer.from('png2').toString('base64'), encoding: 'base64' }] })
ok('a changed image redraws only the board that names it', k(5, 'a.html') !== k(4, 'a.html') && k(5, 'b.html') === k(4, 'b.html'))
// replace: true copies nothing, but the previous version is still the reference
const v6 = publish({ id, baseVersion: 5, replace: true, files: [...f1.filter(f => f.path !== 'p.png'), { path: 'p.png', content: Buffer.from('png2').toString('base64'), encoding: 'base64' }, { path: 'a.css', content: 'a{color:red}' }] })
ok('replace: true keeps the revision of identical files', rev(id, v6.version, 'a.css') === 3 && rev(id, v6.version, 'p.png') === 5 && rev(id, v6.version, 'b.css') === 1, listFiles(id, v6.version))
ok('replace: true bumps a file whose content changed', rev(id, v6.version, 'a.html') === 1 && (() => { const v = publish({ id, baseVersion: 6, replace: true, files: [...f1.filter(f => f.path !== 'a.html'), { path: 'a.html', content: '<link href="a.css">new' }] }); return rev(id, v.version, 'a.html') === v.version && rev(id, v.version, 'b.html') === 1 })(), listFiles(id, 7))
rmSync(dir, { recursive: true, force: true })

console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASS'); process.exit(fails ? 1 : 0)

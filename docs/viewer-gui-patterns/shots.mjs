// Screenshots of the viewer states for docs/viewer-gui-patterns. Needs `PORT=3111 npm run dev:login` and a seeded hub
// (node tests/e2e/seed.mjs http://localhost:3111 devtoken). Usage: node docs/viewer-gui-patterns/shots.mjs t1
import { launch, api, B } from '../../tests/e2e/bh.mjs'
import { mkdirSync } from 'node:fs'
const out = new URL('./img/', import.meta.url).pathname
mkdirSync(out, { recursive: true })
const which = process.argv[2] || 'all'
const artifacts = await api('/api/artifacts')
const single = artifacts.find(a => a.title === 'Single page'), canvas = artifacts.find(a => a.title === 'Test canvas')
const { browser, page, logs } = await launch({ viewport: { width: 1440, height: 900 } })
const shot = async (name, opts = {}) => { await page.waitForTimeout(opts.wait ?? 500); await page.screenshot({ path: out + name + '.png', ...opts.shot }); console.log('shot', name) }
export { page, shot, single, canvas, B, api, out, browser, logs }
if (which === 't1') await (await import('./t1.mjs')).run({ page, shot, single, canvas, B, api, logs })
if (which === 't1c') await (await import('./t1-comments.mjs')).run({ page, shot, single, canvas, B, api, logs })
if (which === 't2') await (await import('./t2.mjs')).run({ page, shot, single, canvas, B, api, logs })
if (which === 'p1') await (await import('./p1.mjs')).run({ page, shot, single, canvas, B, api, logs, browser })
if (which === 'p2') await (await import('./p2.mjs')).run({ page, shot, single, canvas, B, api, logs, browser })
if (which === 'p4') await (await import('./p4.mjs')).run({ page, shot, single, canvas, B, api, logs, browser })
if (which === 'p5') await (await import('./p5.mjs')).run({ page, shot, single, canvas, B, api, logs, browser })
if (which === 'ux') await (await import('./ux.mjs')).run({ page, shot, single, canvas, B, api, logs, browser })
if (which === 't4') await (await import('./t4.mjs')).run({ page, shot, single, canvas, B, api, logs })
if (which === 't3') await (await import('./t3.mjs')).run({ page, shot, single, canvas, B, api, logs })
await browser.close()
if (logs.length) console.log(logs.join('\n'))

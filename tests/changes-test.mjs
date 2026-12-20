// "Changed in vN": what a version changed (files, line counts, the board's source before and after) and the version a Claude reply is stored with.
// Run against a dev server:  PORT=3111 npm run dev:login   then   HUB=http://localhost:3111 node tests/changes-test.mjs
const B = process.env.HUB || 'http://localhost:3111', A = { authorization: 'Bearer devtoken' }
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x); if (!c) process.exitCode = 1 }
const J = { 'content-type': 'application/json' }
const mcp = async (name, args) => { const r = await fetch(`${B}/mcp`, { method: 'POST', headers: { ...J, accept: 'application/json, text/event-stream', ...A }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const t = await r.text(); const res = JSON.parse(t.match(/data: (.*)/)[1]).result; return JSON.parse(res.content[0].text) }
const changes = (id, q) => fetch(`${B}/api/view/${id}/changes?${q}`, { headers: A })
const comments = id => fetch(`${B}/api/view/${id}/comments`, { headers: A }).then(r => r.json())

const v1 = '<h1>Pricing</h1>\n<p>Start free.</p>\n<p>Cancel any time.</p>\n'
const { id } = await mcp('create_artifact', { title: 'Changes test', files: [{ path: 'index.html', content: v1 }, { path: 'keep.txt', content: 'stays' }, { path: 'old.txt', content: 'one\ntwo' }] })
const anchor = { selector: 'h1', tag: 'h1', text: 'Pricing', rel: { x: .5, y: .5 }, click: { x: 10, y: 10 } }
const thread = (await (await fetch(`${B}/api/view/${id}/comments`, { method: 'POST', headers: { ...J, ...A }, body: JSON.stringify({ body: 'Make this clearer', board: 'index.html', anchor, version: 1 }) })).json()).id

// a reply before anything was published is stored at the live version
const early = (await mcp('reply_comment', { id, comment_id: thread, body: 'Looking at it' })).id
await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: '<h1>Pricing that scales</h1>\n<p>Start free.</p>\n<p>No card needed.</p>\n<p>Cancel any time.</p>\n' }, { path: 'style.css', content: 'h1{color:#0d6fd6}' }] })
const late = (await mcp('reply_comment', { id, comment_id: thread, body: 'Done: headline is clearer' })).id
const person = await fetch(`${B}/api/view/${id}/comments`, { method: 'POST', headers: { ...J, ...A }, body: JSON.stringify({ body: 'Thanks', parentId: thread }) }).then(r => r.json())
const all = await comments(id)
const at = Object.fromEntries(all.map(c => [c.id, c.at_version]))
ok('a Claude reply is stored with the live version at that moment', at[early] === 1 && at[late] === 2, JSON.stringify(at))
ok('a person reply has none', at[person.id] === null)
ok('the thread itself has none', at[thread] === null)

let r = await changes(id, 'v=2&path=index.html')
const c2 = await r.json()
ok('v2 lists the files it changed, not the ones it left alone', r.status === 200 && c2.files.map(f => f.path).sort().join() === 'index.html,style.css', JSON.stringify(c2.files))
const html = c2.files.find(f => f.path === 'index.html'), css = c2.files.find(f => f.path === 'style.css')
ok('index.html: changed, +2 -1', html.status === 'changed' && html.added === 2 && html.removed === 1, JSON.stringify(html))
ok('style.css: added, +1 -0', css.status === 'added' && css.added === 1 && css.removed === 0, JSON.stringify(css))
ok('the board source comes along, before and after', /<h1>Pricing<\/h1>/.test(c2.before) && /Pricing that scales/.test(c2.after) && c2.version === 2 && c2.previous === 1)
const noPath = await (await changes(id, 'v=2')).json()
ok('without a path no source is sent', noPath.before === null && noPath.after === null)

await mcp('publish_files', { id, base_version: 2, files: [], remove: ['old.txt'] })
const c3 = await (await changes(id, 'v=3')).json()
ok('a removed file is listed with its lines', c3.files.length === 1 && c3.files[0].path === 'old.txt' && c3.files[0].status === 'removed' && c3.files[0].removed === 2, JSON.stringify(c3.files))

ok('v1 has nothing before it', (await changes(id, 'v=1')).status === 400)
ok('a version that does not exist is refused', (await changes(id, 'v=9')).status === 400)
ok('garbage is refused', (await changes(id, 'v=abc')).status === 400)
ok('an unknown artifact is refused', (await changes('nope', 'v=2')).status >= 400)

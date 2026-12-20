// A comment stores the screen size it was written at; garbage is dropped, replies follow their thread, old comments have none.
// Run against a dev server:  PORT=3111 npm run dev:login   then   HUB=http://localhost:3111 node tests/viewer-sizes-test.mjs
const B = process.env.HUB || 'http://localhost:3111', A = { authorization: 'Bearer devtoken' }
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x); if (!c) process.exitCode = 1 }
const J = { 'content-type': 'application/json' }
const mcp = async (name, args) => { const r = await fetch(`${B}/mcp`, { method: 'POST', headers: { ...J, accept: 'application/json, text/event-stream', ...A }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const t = await r.text(); const res = JSON.parse(t.match(/data: (.*)/)[1]).result; return JSON.parse(res.content[0].text) }

const { id } = await mcp('create_artifact', { title: 'Sizes test', files: [{ path: 'index.html', content: '<h1>x</h1>' }] })
const post = (body, extra = {}) => fetch(`${B}/api/view/${id}/comments`, { method: 'POST', headers: { ...J, ...A }, body: JSON.stringify({ body, ...extra }) }).then(r => r.json())
const list = () => fetch(`${B}/api/view/${id}/comments`, { headers: A }).then(r => r.json())

const mobile = (await post('on a phone', { size: 'mobile', version: 1 })).id
const laptop = (await post('on a laptop', { size: 'laptop' })).id
const junk = (await post('weird size', { size: 'watch' })).id
const none = (await post('no size at all')).id
const reply = (await post('a reply', { parentId: mobile, size: 'tablet' })).id

const all = await list(), by = Object.fromEntries(all.map(c => [c.id, c]))
ok('mobile is stored', by[mobile].size === 'mobile', by[mobile])
ok('laptop is stored', by[laptop].size === 'laptop')
ok('an unknown size is dropped', by[junk].size === null, by[junk].size)
ok('a comment without a size has none (older clients)', by[none].size === null)
ok('a reply takes no size of its own', by[reply].size === null, by[reply].size)

const thread = await (await fetch(`${B}/api/comments/${mobile}`, { headers: A })).json()
ok('the thread endpoint carries the size', thread.size === 'mobile', thread.size)

const viaMcp = await mcp('read_comments', { id })
ok('Claude sees the size in read_comments', viaMcp.find(c => c.id === mobile)?.size === 'mobile' && viaMcp.find(c => c.id === none)?.size === null, JSON.stringify(viaMcp.map(c => c.size)))

// Approving a version through a share link, and links that run out.
// Run against a dev server:  PORT=3111 npm run dev:login   then   HUB=http://localhost:3111 node tests/approval-test.mjs
const B = process.env.HUB || 'http://localhost:3111', A = { authorization: 'Bearer devtoken' }
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x); if (!c) process.exitCode = 1 }
const J = { 'content-type': 'application/json' }
const mcp = async (name, args) => { const r = await fetch(`${B}/mcp`, { method: 'POST', headers: { ...J, accept: 'application/json, text/event-stream', ...A }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const t = await r.text(); const res = JSON.parse(t.match(/data: (.*)/)[1]).result; if (res.isError) throw new Error(res.content[0].text); return JSON.parse(res.content[0].text) }
const view = (ref) => fetch(`${B}/api/view/${ref}`, { headers: ref.length > 30 ? A : {} }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }))
const answer = (ref, body) => fetch(`${B}/api/view/${ref}/approval`, { method: 'POST', headers: { ...J }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => null) }))
const share = (id, body) => fetch(`${B}/api/artifacts/${id}/shares`, { method: 'POST', headers: { ...J, ...A }, body: JSON.stringify(body) }).then(r => r.json())
const cards = (id) => fetch(`${B}/api/artifacts?cards=1`, { headers: A }).then(r => r.json()).then(l => l.find(x => x.id === id))

const { id } = await mcp('create_artifact', { title: 'Approval test', files: [{ path: 'index.html', content: '<h1>one</h1>' }] })
const { token } = await share(id, { role: 'comment' })

let v = await view(token)
ok('a fresh version is waiting', v.body.approval.status === 'waiting' && v.body.approval.version === 1, JSON.stringify(v.body.approval))
ok('the view says who shared the link', 'sharedBy' in v.body)

let r = await answer(token, { version: 1, status: 'approved' })
ok('a guest must give a name', r.status === 400 && /name/i.test(r.body.statusMessage), JSON.stringify(r))
r = await answer(token, { version: 1, status: 'maybe', name: 'Ida' })
ok('the status is checked', r.status === 400, JSON.stringify(r))
r = await answer(token, { version: 1, status: 'changes', name: 'Ida', note: 'Header is too tall' })
ok('requesting changes is taken', r.status === 200 && r.body.approval.status === 'changes' && r.body.approval.by === 'Ida' && r.body.approval.note === 'Header is too tall', JSON.stringify(r))
ok('the viewer sees it', (await view(token)).body.approval.status === 'changes')
ok('the tile does not count it as approved', (await cards(id)).approved === false)

r = await answer(token, { version: 1, status: 'approved', name: 'Ida' })
ok('approving afterwards replaces the status', r.status === 200 && r.body.approval.status === 'approved' && (await view(token)).body.approval.status === 'approved')
ok('the tile is approved now', (await cards(id)).approved === true)

await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: '<h1>two</h1>' }] })
v = await view(token)
ok('a new version starts waiting again', v.body.approval.version === 2 && v.body.approval.status === 'waiting', JSON.stringify(v.body.approval))
ok('and the tile is no longer approved', (await cards(id)).approved === false)
const old = await view(`${token}?v=1`)
ok('v1 keeps its answer', old.body.approval.version === 1 && old.body.approval.status === 'approved', JSON.stringify(old.body.approval))
r = await answer(token, { version: 1, status: 'approved', name: 'Ida' })
ok('an answer for a version that is no longer live is refused', r.status === 409 && /v2 is live/.test(r.body.statusMessage), JSON.stringify(r))
r = await answer(token, { version: 2, status: 'approved', name: 'Ida' })
ok('the live version can be answered', r.status === 200)

// a member needs no name
r = await fetch(`${B}/api/view/${id}/approval`, { method: 'POST', headers: { ...J, ...A }, body: JSON.stringify({ version: 2, status: 'changes' }) }).then(async x => ({ status: x.status, body: await x.json() }))
ok('a signed-in member is named by the account', r.status === 200 && r.body.approval.by && r.body.approval.status === 'changes', JSON.stringify(r))

// expiry
const short = await share(id, { role: 'view', expiresInDays: 1 })
ok('a link with an end works before it', (await view(short.token)).status === 200)
const { DatabaseSync } = await import('node:sqlite')
const db = new DatabaseSync(process.env.HUB_DB ?? '.data/dev.sqlite')
db.prepare('UPDATE shares SET expires_at = ? WHERE token = ?').run(new Date(Date.now() - 1000).toISOString(), short.token)
db.close()
const gone = await view(short.token)
ok('an expired link answers 410 and says so', gone.status === 410 && /expired/.test(gone.body.statusMessage), JSON.stringify(gone))
ok('and it tells who to ask', gone.body.data && 'sharedBy' in gone.body.data, JSON.stringify(gone.body))
const frame = await fetch(`${B}${(await view(token)).body.frameBase.replace(token, short.token)}index.html`)
ok('its frames are gone too', frame.status === 404, frame.status)
r = await answer(short.token, { version: 2, status: 'approved', name: 'Ida' })
ok('and it cannot approve', r.status === 410, JSON.stringify(r))
ok('a link that never existed is still a 404', (await view('nope-nope-nope')).status === 404)

// "Make vN live": an earlier version's files are published as a new version; nothing is lost.
// Run against a dev server:  PORT=3111 npm run dev:login   then   HUB=http://localhost:3111 node tests/make-live-test.mjs
const B = process.env.HUB || 'http://localhost:3111', A = { authorization: 'Bearer devtoken' }
const ok = (n, c, x = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x); if (!c) process.exitCode = 1 }
const J = { 'content-type': 'application/json' }
const mcp = async (name, args) => { const r = await fetch(`${B}/mcp`, { method: 'POST', headers: { ...J, accept: 'application/json, text/event-stream', ...A }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }); const t = await r.text(); const res = JSON.parse(t.match(/data: (.*)/)[1]).result; return JSON.parse(res.content[0].text) }
const live = (id, version, baseVersion) => fetch(`${B}/api/artifacts/${id}/make-live`, { method: 'POST', headers: { ...J, ...A }, body: JSON.stringify({ version, baseVersion }) })
const view = (id, v) => fetch(`${B}/api/view/${id}${v ? `?v=${v}` : ''}`, { headers: A }).then(r => r.json())

const { id } = await mcp('create_artifact', { title: 'Make live test', files: [{ path: 'index.html', content: '<h1>one</h1>' }, { path: 'extra.txt', content: 'only in v1' }] })
await mcp('publish_files', { id, base_version: 1, files: [{ path: 'index.html', content: '<h1>two</h1>' }], remove: ['extra.txt'] })
await mcp('publish_files', { id, base_version: 2, files: [{ path: 'index.html', content: '<h1>three</h1>' }, { path: 'new.txt', content: 'new in v3' }] })

let r = await live(id, 1, 3)
const out = await r.json()
ok('make live answers with the new version number', r.status === 200 && out.version === 4, JSON.stringify(out))

const v = await view(id)
ok('the new version is live', v.artifact.live === 4 && v.artifact.version === 4)
ok('the new version knows what it copies', v.versions[0].version === 4 && v.versions[0].restored_from === 1 && v.versions[0].label === 'Restored from v1', JSON.stringify(v.versions[0]))
ok('all earlier versions stay', v.versions.map(x => x.version).join() === '4,3,2,1')
ok('v4 has the files of v1, not those of v3', v.files.map(f => f.path).sort().join() === 'extra.txt,index.html', JSON.stringify(v.files))
const v3 = await view(id, 3)
ok('v3 still has its own files', v3.files.map(f => f.path).sort().join() === 'index.html,new.txt', JSON.stringify(v3.files))
const sourceOf = async (ver, path) => (await fetch(`${B}${(await view(id, ver)).frameBase}${path}`)).text()
ok('index.html of v4 is the one of v1', /one/.test(await sourceOf(4, 'index.html')) && !/three/.test(await sourceOf(4, 'index.html')))
ok('v3 is untouched', /three/.test(await sourceOf(3, 'index.html')))

r = await live(id, 1, 4)
ok('a version that is already live in effect is refused', r.status === 409 && /already live/.test((await r.json()).statusMessage))
r = await live(id, 2, 3)
ok('a stale base version is refused', r.status === 409, r.status)
r = await live(id, 4, 4)
ok('the live version itself cannot be restored', r.status === 400, r.status)
r = await live(id, 0, 4)
ok('an invalid version is refused', r.status === 400, r.status)
r = await live(id, 9, 4)
ok('a version that does not exist is refused', r.status === 400, r.status)

r = await live(id, 2, 4)
ok('another version can follow', r.status === 200 && (await r.json()).version === 5)
const after = await view(id)
ok('the newest copy is the live one', after.artifact.live === 5 && after.versions[0].restored_from === 2)

import { draftHeading, draftNumber, draftsKey, isSendable, parseDrafts, partialLabel, retryLabel, sendAll, sendLabel, sendable, serializeDrafts, type DraftBase } from '../../shared/drafts'
let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 400)); if (!c) fails++ }

const d = (id: string, body = '', over: Partial<DraftBase> = {}): DraftBase => ({ id, body, files: [], status: 'saved', error: '', ...over })

// --- what can be sent
ok('text makes a draft sendable', isSendable(d('a', 'Make it shorter')))
ok('only spaces does not', !isSendable(d('a', '  \n ')))
ok('an empty marker does not', !isSendable(d('a')))
ok('a file alone does', isSendable({ body: '', files: [{ id: 'f1' }] }))
const list = [d('a', 'one'), d('b'), d('c', 'three'), d('e', 'sending now', { status: 'sending' }), d('f', 'failed one', { status: 'failed', error: 'x' })]
ok('Send N counts drafts with content that are not on their way', sendable(list).map(x => x.id).join() === 'a,c,f', sendable(list).map(x => x.id))
ok('a failed draft is offered again', sendable(list).some(x => x.id === 'f'))

// --- numbers and texts
ok('a draft gets the next free number, then one more each', draftNumber(1, 0) === 2 && draftNumber(1, 1) === 3 && draftNumber(0, 0) === 1)
ok('heading counts drafts', draftHeading(1) === '1 draft' && draftHeading(3) === '3 drafts')
ok('button and retry say how many', sendLabel(3) === 'Send 3' && retryLabel(1) === 'Retry 1' && retryLabel(2) === 'Retry 2')
ok('partial success is named', partialLabel(2, 1) === '2 sent · 1 failed')

// --- sending
const order: string[] = []
const r1 = await sendAll([d('a', 'x'), d('b', 'y'), d('c', 'z')], async (x) => { order.push(x.id) })
ok('all sent, in order', r1.sent.join() === 'a,b,c' && r1.failed.length === 0 && order.join() === 'a,b,c')
const r2 = await sendAll([d('a', 'x'), d('b', 'y'), d('c', 'z')], async (x) => { if (x.id === 'b') throw new Error('Server said no') })
ok('one failing draft does not stop the others', r2.sent.join() === 'a,c' && r2.failed.length === 1 && r2.failed[0]!.id === 'b', r2)
ok('the failure keeps its reason', r2.failed[0]!.error === 'Server said no')
const started: string[] = []
await sendAll([d('a', 'x'), d('b', 'y')], async () => {}, x => started.push(x.id))
ok('each draft is announced when its turn comes', started.join() === 'a,b')
const r3 = await sendAll([], async () => { throw new Error('never') })
ok('nothing to send, nothing happens', r3.sent.length === 0 && r3.failed.length === 0)
let n = 0
const r4 = await sendAll([d('a', 'x'), d('b', 'y')], async () => { n++; await new Promise(r => setTimeout(r, 5)) })
ok('drafts go one after the other, not at once', n === 2 && r4.sent.length === 2)

// --- kept on the device
const stored = serializeDrafts([d('a', 'keep me', { status: 'sending' }), d('b'), d('c', 'and me', { status: 'failed', error: 'x' })])
const back = parseDrafts<DraftBase>(stored, () => true)
ok('only drafts with content are stored', back.map(x => x.id).join() === 'a,c', back)
ok('they come back as saved, without an old error', back.every(x => x.status === 'saved' && x.error === ''))
ok('the text survives', back[0]!.body === 'keep me')
ok('nothing stored is no drafts', parseDrafts(null, () => true).length === 0 && parseDrafts('', () => true).length === 0)
ok('damaged JSON is no drafts', parseDrafts('{not json', () => true).length === 0)
ok('a value that is not a list is no drafts', parseDrafts('{"a":1}', () => true).length === 0)
ok('entries that do not look like drafts are dropped', parseDrafts<DraftBase>(JSON.stringify([{ id: 'a', body: 'ok', files: [] }, { id: 5 }, null, 'x', { id: 'b', body: 1, files: [] }, { id: 'c', body: 'no files' }]), () => true).map(x => x.id).join() === 'a')
ok('the caller can veto an entry', parseDrafts<DraftBase>(JSON.stringify([{ id: 'a', body: 'x', files: [] }, { id: 'b', body: 'y', files: [] }]), x => x.id === 'b').map(x => x.id).join() === 'b')
ok('the storage key is per artifact', draftsKey('abc') === 'hub_drafts_abc' && draftsKey('abc') !== draftsKey('abd'))

console.log(fails ? `${fails} FAILED` : 'drafts-unit: all passed')
process.exit(fails ? 1 : 0)

import { approvalOf, approveInfo, approveLabel, approveQuestion, approveWarning, approvedNotice, changesNotice, checkAnswer, countsLine, expiredNotice, primaryAction, sharerName, statusLabel, threadCounts, type ApprovalRow } from '../../shared/approval'
let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 400)); if (!c) fails++ }

const rows: ApprovalRow[] = [
  { version: 3, status: 'approved', name: 'Ida', note: null, created_at: '2026-12-01' },
  { version: 4, status: 'changes', name: 'Ida', note: 'Fix the header', created_at: '2026-12-02' },
  { version: 4, status: 'approved', name: 'Cato', note: 'ok', created_at: '2026-12-03' },
]
ok('a version nobody answered is waiting', approvalOf(rows, 5).status === 'waiting' && approvalOf(rows, 5).by === null)
ok('a new version resets to waiting even when the one before was approved', approvalOf(rows, 4).status === 'approved' && approvalOf(rows, 5).status === 'waiting')
ok('the latest answer wins', approvalOf(rows, 4).by === 'Cato' && approvalOf(rows, 4).note === 'ok')
ok('answers belong to their own version', approvalOf(rows, 3).by === 'Ida' && approvalOf(rows, 3).status === 'approved')
ok('no rows at all is waiting', approvalOf([], 1).status === 'waiting')

ok('status: Waiting', statusLabel(approvalOf(rows, 5)) === 'Waiting')
ok('status: Approved v4 by Cato', statusLabel(approvalOf(rows, 4)) === 'Approved v4 by Cato')
ok('status: Changes requested', statusLabel(approvalOf([rows[1]!], 4)) === 'Changes requested')

const threads = [{ parent_id: null, resolved: 0 }, { parent_id: null, resolved: 1 }, { parent_id: 'x', resolved: 0 }, { parent_id: null, resolved: 1 }]
ok('only threads are counted, not replies', JSON.stringify(threadCounts(threads)) === '{"open":1,"done":2}')
ok('the counts read "0 open · 2 done"', countsLine({ open: 0, done: 2 }) === '0 open · 2 done')
ok('no open comments: Approve is the main action', primaryAction(0) === 'approve')
ok('open comments: Request changes is', primaryAction(3) === 'changes')
ok('the warning counts and pluralises', approveWarning(2) === '2 open comments. Approve anyway?' && approveWarning(1) === '1 open comment. Approve anyway?' && approveWarning(0) === null)
ok('the texts are the board’s', approveLabel(4) === 'Approve v4' && approveQuestion(4) === 'Approve v4?' && approveInfo === 'Your answer shows up in the hub. You can still comment afterwards.')
ok('after the answer', approvedNotice === 'Approved. It shows up in the hub.' && changesNotice === 'Changes requested. It shows up in the hub.')
ok('no text claims that somebody was told', [approveInfo, approvedNotice, changesNotice].every(t => !/notified|will be told/i.test(t)))
ok('an expired link names who to ask', expiredNotice('Christian') === 'This link has expired. Ask Christian for a new one.')
ok('without a known sharer it says "the owner"', sharerName(null) === 'the owner' && sharerName('  ') === 'the owner' && expiredNotice(undefined) === 'This link has expired. Ask the owner for a new one.')

const base = { status: 'approved', version: 4, live: 4, name: 'Ida', guest: true }
ok('a valid answer passes', checkAnswer(base) === null)
ok('a guest must give a name', checkAnswer({ ...base, name: '  ' }) === 'Enter your name')
ok('a member needs no name field', checkAnswer({ ...base, name: '', guest: false }) === null)
ok('only the live version can be answered', checkAnswer({ ...base, version: 3 }) === 'v4 is live now. Reload to review it.')
ok('the status is checked', checkAnswer({ ...base, status: 'maybe' }) === 'Choose approve or request changes')
ok('the version must be a number', checkAnswer({ ...base, version: '4' }) === 'Say which version')

process.exit(fails ? 1 : 0)

import { FILTERS, STATE_TEXT, countLine, pageState, passes, tileBadge, tileMeta } from '../../shared/hubOverview'
let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 400)); if (!c) fails++ }

ok('the filters come in the order of the board, then the two kept ones', FILTERS.map(f => f.label).join() === 'All,Needs review,Mine,Approved,Shared,Canvas')
const t = { open_comments: 2, created_by: 'u1' }
ok('All lets everything through', passes('all', t, null))
ok('Needs review is "has open threads"', passes('review', t, null) && !passes('review', { open_comments: 0 }, null))
ok('Mine compares the creator with the signed-in member', passes('mine', t, 'u1') && !passes('mine', t, 'u2'))
ok('without a member nothing is mine, and an unowned artifact is nobody’s', !passes('mine', t, null) && !passes('mine', { open_comments: 0, created_by: null }, 'u1') && !passes('mine', { open_comments: 0 }, 'u1'))
ok('Approved, Shared and Canvas read their flags', passes('approved', { open_comments: 0, approved: true }, null) && !passes('approved', t, null) && passes('shared', { open_comments: 0, shared: true }, null) && passes('canvas', { open_comments: 0, canvas: true }, null))

ok('open threads are named in text', tileBadge({ open_comments: 2, approved: false })?.text === '2 open')
ok('open threads win over approved', tileBadge({ open_comments: 5, approved: true })?.tone === 'open')
ok('an approved tile says Approved', tileBadge({ open_comments: 0, approved: true })?.text === 'Approved')
ok('a quiet tile has no badge', tileBadge({ open_comments: 0, approved: false }) === null)
ok('the meta line reads version, Live, age', tileMeta(34, '3 h ago') === 'v34 · Live · 3 h ago')

ok('loading wins', pageState({ loading: true, errorStatus: null, hasError: false, count: 0 }) === 'loading')
ok('a failure with nothing to show is an error', pageState({ loading: false, errorStatus: 500, hasError: true, count: 0 }) === 'error')
ok('a network failure without a status is an error too', pageState({ loading: false, errorStatus: null, hasError: true, count: 0 }) === 'error')
ok('401 and 403 are "no access"', pageState({ loading: false, errorStatus: 403, hasError: true, count: 0 }) === 'forbidden' && pageState({ loading: false, errorStatus: 401, hasError: true, count: 0 }) === 'forbidden')
ok('a failed refresh keeps showing what we have', pageState({ loading: false, errorStatus: 500, hasError: true, count: 3 }) === 'ready')
ok('no artifacts and no error is empty', pageState({ loading: false, errorStatus: null, hasError: false, count: 0 }) === 'empty')
ok('the texts are the board’s', STATE_TEXT.empty.title === 'Nothing here yet' && STATE_TEXT.error.action === 'Retry' && STATE_TEXT.forbidden.body === 'Ask the owner to invite you.' && STATE_TEXT.forbidden.action === null)
ok('singular and plural', countLine(1) === '1 artifact' && countLine(12) === '12 artifacts')

process.exit(fails ? 1 : 0)

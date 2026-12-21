import { changeLabel, countsLabel, lineDiffCounts } from '../../shared/versionDiff'
import { brief, sameText, squash } from '../../shared/elementMatch'
let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 400)); if (!c) fails++ }
const eq = (a: string, b: string, added: number, removed: number) => { const r = lineDiffCounts(a, b); return r.added === added && r.removed === removed }

ok('identical text has no change', eq('a\nb\nc', 'a\nb\nc', 0, 0))
ok('one line replaced is +1 -1', eq('a\nb\nc', 'a\nB\nc', 1, 1))
ok('two added, one removed', eq('a\nb\nc', 'a\nc\nd\ne', 2, 1), lineDiffCounts('a\nb\nc', 'a\nc\nd\ne'))
ok('everything added to an empty file', eq('', 'x\ny', 2, 0))
ok('everything removed', eq('x\ny\nz', '', 0, 3))
ok('a moved line counts as removed and added once', eq('a\nb\nc\nd', 'b\nc\nd\na', 1, 1), lineDiffCounts('a\nb\nc\nd', 'b\nc\nd\na'))
ok('repeated lines are matched one to one', eq('x\nx\nx', 'x\nx', 0, 1))
ok('an inserted block in the middle', eq('1\n2\n3\n4', '1\n2\nA\nB\nC\n3\n4', 3, 0))
ok('a trailing newline is a line', eq('a\n', 'a', 0, 1))
// a file too big for the exact table still answers, close to the truth
const big = Array.from({ length: 2500 }, (_, i) => `line ${i}`).join('\n')
const bigEdited = big.replace('line 1200', 'changed 1200').replace('line 2000', 'changed 2000')
ok('large files: exact when the changes are in the middle of a shared prefix and suffix', eq(big, bigEdited, 2, 2), lineDiffCounts(big, bigEdited))
const shuffledA = Array.from({ length: 2500 }, (_, i) => `a${i}`).join('\n'), shuffledB = Array.from({ length: 2500 }, (_, i) => `b${i}`).join('\n')
ok('large files with nothing in common: all lines on both sides', eq(shuffledA, shuffledB, 2500, 2500))

const f = (added: number, removed: number) => ({ path: 'x', status: 'changed' as const, added, removed })
ok('label: one file', changeLabel(5, [f(2, 1)]) === 'Changed in v5 · 1 file · +2 \u22121', changeLabel(5, [f(2, 1)]))
ok('label: sums over files, plural', changeLabel(3, [f(1, 0), f(4, 2)]) === 'Changed in v3 · 2 files · +5 \u22122')
ok('counts: lines added and removed over the files', countsLabel([f(2, 1)]) === '+2 \u22121' && countsLabel([f(1, 0), f(4, 2)]) === '+5 \u22122' && countsLabel([]) === '+0 \u22120')
ok('label: nothing counted', changeLabel(2, [f(0, 0)]) === 'Changed in v2 · 1 file · +0 \u22120')

// --- finding the element again by its text
ok('text is squashed like the page bridge does', squash('  Pricing \n  that   scales ') === 'Pricing that scales')
ok('same text matches', sameText('Pricing that scales', 'Pricing that scales'))
ok('whitespace does not matter', sameText('Pricing\n  that scales', 'Pricing that scales'))
ok('the fingerprint is only the start of long text', sameText('x'.repeat(300), 'x'.repeat(120)))
ok('a changed text does not match', !sameText('Pricing that scales', 'Prices'))
ok('a longer text that starts the same still matches', sameText('Pricing that scales with you', 'Pricing that scales'))
ok('empty matches only empty', sameText('', '') && !sameText('Pricing', '') && !sameText('', 'Pricing'))
ok('brief cuts long text with an ellipsis', brief('a'.repeat(100), 10) === 'aaaaaaaaa\u2026' && brief('short') === 'short')

console.log(fails ? `\n${fails} FAILED` : '\nall passed')
process.exit(fails ? 1 : 0)

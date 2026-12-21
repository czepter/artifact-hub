import { stepVersion, versionLine } from '../../shared/versionBar'
let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 400)); if (!c) fails++ }

const vs = [1, 2, 3, 4]
ok('back one version', stepVersion(vs, 3, -1) === 2)
ok('forward one version', stepVersion(vs, 3, 1) === 4)
ok('nothing before the first', stepVersion(vs, 1, -1) === null)
ok('nothing after the last', stepVersion(vs, 4, 1) === null)
ok('the list may come in any order, with repeats', stepVersion([4, 2, 2, 1, 3], 2, 1) === 3 && stepVersion([4, 2, 1, 3], 2, -1) === 1)
ok('gaps are skipped', stepVersion([1, 3, 7], 3, 1) === 7 && stepVersion([1, 3, 7], 3, -1) === 1)
ok('a version that is not listed has no neighbours', stepVersion(vs, 9, -1) === null && stepVersion([], 1, 1) === null)
ok('on the live version', versionLine(4, 4) === 'v4 · live')
ok('on an older one the live version is named', versionLine(3, 5) === 'v3 · v5 live')

process.exit(fails ? 1 : 0)

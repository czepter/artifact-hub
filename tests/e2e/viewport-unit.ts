import { DEFAULT_SIZE, SIZE_PRESETS, contextChip, fitScale, frameFor, frameLabel, isSizeKey, narrowNote, presetForDigit, presetOf, sizeName, sizeTitle } from '../../shared/viewport'
let fails = 0
const ok = (n: string, c: any, x: any = '') => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : JSON.stringify(x).slice(0, 400)); if (!c) fails++ }

const win = { w: 1000, h: 700 }

// --- presets
ok('four presets in the order of Ctrl+1..4', SIZE_PRESETS.map(p => p.key).join() === 'desktop,laptop,tablet,mobile' && SIZE_PRESETS.map(p => p.digit).join() === '1,2,3,4')
ok('sizes are exactly the specified ones', SIZE_PRESETS.filter(p => p.w).map(p => `${p.w}x${p.h}`).join() === '1440x900,820x1180,390x844')
ok('keys are validated', isSizeKey('mobile') && !isSizeKey('phone') && !isSizeKey(undefined) && !isSizeKey(4))
ok('an unknown key falls back to desktop', presetOf('nope').key === DEFAULT_SIZE && presetOf(undefined).key === 'desktop')
ok('digits map to presets', presetForDigit('4')?.key === 'mobile' && presetForDigit('1')?.key === 'desktop' && presetForDigit('5') === undefined)

// --- labels
ok('names carry the width', sizeName(presetOf('mobile')) === 'Mobile 390' && sizeName(presetOf('desktop')) === 'Desktop')
ok('tooltip names size and shortcut', sizeTitle(presetOf('mobile')) === 'Mobile 390 × 844 · Ctrl+4' && sizeTitle(presetOf('laptop')) === 'Laptop 1440 × 900 · Ctrl+2', sizeTitle(presetOf('laptop')))
ok('desktop tooltip says it fills the window', /fills the window.*Ctrl\+1/.test(sizeTitle(presetOf('desktop'))))
ok('chip: size and version', contextChip('mobile', 4) === 'Mobile 390 · v4' && contextChip('laptop', 12) === 'Laptop 1440 · v12' && contextChip('desktop', 3) === 'Desktop · v3')
ok('chip: old comments without a size have none', contextChip(null, 4) === null && contextChip(undefined, 4) === null && contextChip('garbage', 4) === null)

// --- frames
const page = { w: 1000, h: 700, fill: true }
ok('desktop fills the window for a page', JSON.stringify(frameFor(presetOf('desktop'), page, win)) === JSON.stringify({ w: 1000, h: 700, narrow: false }))
ok('desktop keeps a fixed board at its own size', JSON.stringify(frameFor(presetOf('desktop'), { w: 860, h: 620, fill: false }, win)) === JSON.stringify({ w: 860, h: 620, narrow: false }))
ok('a preset lays a page out at the full preset size', JSON.stringify(frameFor(presetOf('mobile'), page, win)) === JSON.stringify({ w: 390, h: 844, narrow: false }))
ok('a board wider than the preset is laid out at the preset', JSON.stringify(frameFor(presetOf('tablet'), { w: 1280, h: 800, fill: false }, win)) === JSON.stringify({ w: 820, h: 1180, narrow: false }))
const small = frameFor(presetOf('tablet'), { w: 360, h: 640, fill: false }, win)
ok('a board narrower than the preset keeps its size and says so', small.w === 360 && small.h === 640 && small.narrow === true, small)
ok('a board exactly as wide as the preset is not narrow', frameFor(presetOf('mobile'), { w: 390, h: 500, fill: false }, win).narrow === false)
ok('the note names the width', narrowNote(360) === 'Board is 360 px wide' && narrowNote(359.6) === 'Board is 360 px wide')

// --- scale
ok('a frame that fits is not enlarged', fitScale({ w: 390, h: 400 }, { w: 1000, h: 800 }) === 1)
const k = fitScale({ w: 390, h: 844 }, { w: 1000, h: 700 })
ok('a tall frame is scaled to the area minus the margin', Math.abs(k - (700 - 48) / 844) < 1e-9, k)
ok('a wide frame is scaled by width', Math.abs(fitScale({ w: 1440, h: 400 }, { w: 1000, h: 800 }) - (1000 - 48) / 1440) < 1e-9)
ok('a degenerate area leaves the scale at 1', fitScale({ w: 390, h: 844 }, { w: 0, h: 0 }) === 1 && fitScale({ w: 0, h: 0 }, win) === 1)
ok('the zoom label reads size and percent', frameLabel({ w: 390, h: 844 }, 0.7) === '390 × 844 · 70 %' && frameLabel({ w: 390, h: 844 }, 0.7449) === '390 × 844 · 74 %')

process.exit(fails ? 1 : 0)

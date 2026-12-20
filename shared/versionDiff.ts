// What changed between two versions of an artifact, counted in lines: the numbers on the "Changed in vN" card.
// Pure functions, shared by the server (which counts) and the viewer (which words it).

export interface LineCounts { added: number, removed: number }

const GRID_LIMIT = 4_000_000

/** Lines added and removed going from `a` to `b` (the size of the shortest edit script, by longest common subsequence). */
export function lineDiffCounts(a: string, b: string): LineCounts {
  if (a === b) return { added: 0, removed: 0 }
  const x = a === '' ? [] : a.split('\n')
  const y = b === '' ? [] : b.split('\n')
  let start = 0
  while (start < x.length && start < y.length && x[start] === y[start]) start++
  let endX = x.length, endY = y.length
  while (endX > start && endY > start && x[endX - 1] === y[endY - 1]) { endX--; endY-- }
  const m = x.slice(start, endX), n = y.slice(start, endY)
  if (!m.length || !n.length) return { added: n.length, removed: m.length }
  let common: number
  if (m.length * n.length > GRID_LIMIT) {
    // Too large for the exact table: count lines both sides share, ignoring order. Never above the true common count.
    const left = new Map<string, number>()
    for (const l of m) left.set(l, (left.get(l) ?? 0) + 1)
    common = 0
    for (const l of n) { const c = left.get(l) ?? 0; if (c > 0) { common++; left.set(l, c - 1) } }
  } else {
    let prev = new Uint32Array(n.length + 1), cur = new Uint32Array(n.length + 1)
    for (let i = 1; i <= m.length; i++) {
      for (let j = 1; j <= n.length; j++) cur[j] = m[i - 1] === n[j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!)
      ;[prev, cur] = [cur, prev]
    }
    common = prev[n.length]!
  }
  return { added: n.length - common, removed: m.length - common }
}

export interface ChangedFile { path: string, status: 'added' | 'changed' | 'removed', added: number, removed: number }

/** "+2 −1": lines added and removed over the changed files. */
export function countsLabel(files: readonly ChangedFile[]): string {
  return `+${files.reduce((n, f) => n + f.added, 0)} \u2212${files.reduce((n, f) => n + f.removed, 0)}`
}

/** "Changed in v5 · 1 file · +2 −1" */
export function changeLabel(version: number, files: readonly ChangedFile[]): string {
  const added = files.reduce((n, f) => n + f.added, 0), removed = files.reduce((n, f) => n + f.removed, 0)
  return `Changed in v${version} · ${files.length} ${files.length === 1 ? 'file' : 'files'} · +${added} \u2212${removed}`
}

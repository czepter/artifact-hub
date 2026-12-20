// Stepping through versions and naming where you are. Pure, shared by the viewer and its unit tests.

/** The version `dir` steps away in the list (any order), or null at either end or when `current` is not in the list. */
export function stepVersion(versions: readonly number[], current: number, dir: 1 | -1): number | null {
  const sorted = [...new Set(versions)].sort((a, b) => a - b)
  const i = sorted.indexOf(current)
  if (i < 0) return null
  return sorted[i + dir] ?? null
}

/** "v3 · v4 live" while looking at an older version, "v4 · live" on the live one. */
export const versionLine = (current: number, live: number) => (current === live ? `v${current} · live` : `v${current} · v${live} live`)

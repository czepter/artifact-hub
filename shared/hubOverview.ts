// The hub overview: which filters exist, what each tile says, and which of the four states the page is in. Pure, shared by the page and its unit tests.

export interface Tile {
  open_comments: number
  shared?: boolean
  canvas?: boolean
  approved?: boolean
  created_by?: string | null
}

export type FilterKey = 'all' | 'review' | 'mine' | 'approved' | 'shared' | 'canvas'

export const FILTERS: { key: FilterKey, label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'review', label: 'Needs review' },
  { key: 'mine', label: 'Mine' },
  { key: 'approved', label: 'Approved' },
  { key: 'shared', label: 'Shared' },
  { key: 'canvas', label: 'Canvas' },
]

/** Whether a tile passes a filter. `me` is the signed-in member's id; without one nothing is "mine". */
export function passes(key: FilterKey, t: Tile, me: string | null): boolean {
  switch (key) {
    case 'all': return true
    case 'review': return t.open_comments > 0
    case 'mine': return !!me && t.created_by === me
    case 'approved': return !!t.approved
    case 'shared': return !!t.shared
    case 'canvas': return !!t.canvas
  }
}

/** The badge on a tile's preview: text, not only colour. Nothing when there is nothing to say. */
export function tileBadge(t: Pick<Tile, 'open_comments' | 'approved'>): { text: string, tone: 'open' | 'approved' } | null {
  if (t.open_comments > 0) return { text: `${t.open_comments} open`, tone: 'open' }
  if (t.approved) return { text: 'Approved', tone: 'approved' }
  return null
}

/** "v34 · Live · 3 h ago": the version a tile shows, that it is the live one, and when it last changed. */
export const tileMeta = (version: number, when: string) => `v${version} · Live · ${when}`

export type PageState = 'loading' | 'forbidden' | 'error' | 'empty' | 'ready'

/** Which of the page's states to draw. A 401 or 403 from the list is "no access"; any other failure with nothing to show is "error". */
export function pageState(o: { loading: boolean, errorStatus: number | null, hasError: boolean, count: number }): PageState {
  if (o.loading) return 'loading'
  if (o.hasError && o.count === 0) return o.errorStatus === 401 || o.errorStatus === 403 ? 'forbidden' : 'error'
  return o.count === 0 ? 'empty' : 'ready'
}

export const STATE_TEXT = {
  empty: { title: 'Nothing here yet', body: 'Publish a page or a canvas from your agent, or drop files here.', action: 'New artifact' },
  error: { title: 'Couldn’t load artifacts', body: 'Check your connection and try again.', action: 'Retry' },
  forbidden: { title: 'You don’t have access to this workspace', body: 'Ask the owner to invite you.', action: null },
} as const

/** "12 artifacts" / "1 artifact" under the workspace name. */
export const countLine = (n: number) => `${n} ${n === 1 ? 'artifact' : 'artifacts'}`

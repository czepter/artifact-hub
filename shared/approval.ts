// Approving a version: the status a reviewer sees, the counts in the bar, and the texts of the question. Pure, shared by the viewer, the server and the unit tests.

export type ApprovalStatus = 'waiting' | 'approved' | 'changes'

export interface Approval {
  version: number
  status: ApprovalStatus
  /** Who answered; null while waiting. */
  by: string | null
  at: string | null
  note: string | null
}

export interface ApprovalRow { version: number, status: 'approved' | 'changes', name: string, note: string | null, created_at: string }

/** The status of one version: its latest answer, or "waiting" when nobody has answered (a new version always starts there). Rows come oldest first. */
export function approvalOf(rows: readonly ApprovalRow[], version: number): Approval {
  const mine = rows.filter(r => r.version === version)
  const last = mine[mine.length - 1]
  return last ? { version, status: last.status, by: last.name, at: last.created_at, note: last.note } : { version, status: 'waiting', by: null, at: null, note: null }
}

/** "Waiting", "Approved v4 by Ida", "Changes requested". */
export function statusLabel(a: Approval): string {
  if (a.status === 'approved') return a.by ? `Approved v${a.version} by ${a.by}` : `Approved v${a.version}`
  return a.status === 'changes' ? 'Changes requested' : 'Waiting'
}

/** Threads (not replies) that are still open, and the ones that are done. */
export function threadCounts(comments: readonly { parent_id: string | null, resolved: number | boolean }[]): { open: number, done: number } {
  let open = 0, done = 0
  for (const c of comments) if (!c.parent_id) (c.resolved ? done++ : open++)
  return { open, done }
}

/** "0 open · 2 done". */
export const countsLine = (c: { open: number, done: number }) => `${c.open} open · ${c.done} done`

/** With open comments, asking for changes is the main action; without, approving is. */
export const primaryAction = (open: number): 'approve' | 'changes' => (open > 0 ? 'changes' : 'approve')

export const approveLabel = (version: number) => `Approve v${version}`

/** "2 open comments. Approve anyway?" while threads are open; null when there is nothing to warn about. */
export const approveWarning = (open: number): string | null => (open > 0 ? `${open} open ${open === 1 ? 'comment' : 'comments'}. Approve anyway?` : null)

/** The sharer's name where the board says "Christian"; "the owner" when it is not known. */
export const sharerName = (name: string | null | undefined) => (name && name.trim() ? name.trim() : 'the owner')

export const approveQuestion = (version: number) => `Approve v${version}?`
export const approveInfo = (sharer: string | null | undefined) => `${sharerName(sharer)} will be told. You can still comment afterwards.`
export const approvedNotice = (sharer: string | null | undefined) => `Approved. ${sharerName(sharer)} was notified.`
export const changesNotice = (sharer: string | null | undefined) => `Changes requested. ${sharerName(sharer)} was notified.`
export const expiredNotice = (sharer: string | null | undefined) => `This link has expired. Ask ${sharerName(sharer)} for a new one.`

/** Why an answer cannot be taken, or null when it can. A guest on a link must give a name; the version must still be the live one. */
export function checkAnswer(o: { status: unknown, version: unknown, live: number, name: string, guest: boolean }): string | null {
  if (o.status !== 'approved' && o.status !== 'changes') return 'Choose approve or request changes'
  if (typeof o.version !== 'number' || !Number.isInteger(o.version)) return 'Say which version'
  if (o.version !== o.live) return `v${o.live} is live now. Reload to review it.`
  if (o.guest && !o.name.trim()) return 'Enter your name'
  return null
}

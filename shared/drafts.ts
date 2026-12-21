// Unsent comments of the viewer ("drafts"): markers the reviewer has set, each with its own text, collected until they are
// sent together. Pure logic, shared by the viewer and its unit tests.

export type DraftStatus = 'editing' | 'saved' | 'sending' | 'failed'

/** What the logic needs of a draft; the viewer's draft adds the board, the anchor and the size. */
export interface DraftBase {
  id: string
  body: string
  files: { id: string }[]
  status: DraftStatus
  error: string
}

/** A draft can be sent when it has text or a file. An empty marker is only a proposal. */
export const isSendable = (d: Pick<DraftBase, 'body' | 'files'>) => !!d.body.trim() || d.files.length > 0

/** The drafts that "Send N" would send now, in the order they were placed (which is the order they will be numbered in). */
export const sendable = <T extends DraftBase>(list: readonly T[]): T[] => list.filter(d => d.status !== 'sending' && isSendable(d))

/** The number a draft will get once sent: the next free thread number, then one more for each draft placed before it. */
export const draftNumber = (threads: number, index: number) => threads + index + 1

export const draftHeading = (n: number) => `${n} ${n === 1 ? 'draft' : 'drafts'}`
export const sendLabel = (n: number) => `Send ${n}`
export const retryLabel = (n: number) => `Retry ${n}`
/** After a send in which not every draft arrived: "2 sent · 1 failed". */
export const partialLabel = (sent: number, failed: number) => `${sent} sent · ${failed} failed`

export interface SendOutcome { sent: string[], failed: { id: string, error: string }[] }

/**
 * Sends drafts one after the other, in order, so their thread numbers follow the markers. A draft that fails does not stop
 * the rest: whoever called gets the ids that went through and the ones that did not.
 */
export async function sendAll<T extends DraftBase>(list: readonly T[], send: (d: T) => Promise<void>, onStart?: (d: T) => void): Promise<SendOutcome> {
  const out: SendOutcome = { sent: [], failed: [] }
  for (const d of list) {
    onStart?.(d)
    try { await send(d); out.sent.push(d.id) } catch (e) { out.failed.push({ id: d.id, error: e instanceof Error ? e.message : String(e) }) }
  }
  return out
}

// ---- kept on this device ----------------------------------------------------------------------------------------------

export const draftsKey = (artifactId: string) => `hub_drafts_${artifactId}`

/** What is written to the device: drafts with something to send, as plain data. A draft that was being sent is saved as such again. */
export function serializeDrafts<T extends DraftBase>(list: readonly T[]): string {
  return JSON.stringify(list.filter(isSendable).map(d => ({ ...d, status: 'saved', error: '' })))
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Reads them back, dropping anything that does not look like a draft. Never throws: a damaged value is simply no drafts. */
export function parseDrafts<T extends DraftBase>(raw: string | null | undefined, valid: (d: Record<string, unknown>) => boolean): T[] {
  if (!raw) return []
  let list: unknown
  try { list = JSON.parse(raw) } catch { return [] }
  if (!Array.isArray(list)) return []
  const out: T[] = []
  for (const d of list) {
    if (!isObj(d) || typeof d.id !== 'string' || typeof d.body !== 'string' || !Array.isArray(d.files) || !valid(d)) continue
    out.push({ ...d, status: 'saved', error: '' } as unknown as T)
  }
  return out
}

// A small picture of one board, for the zoomed-out canvas: a live page per board costs a whole document in the
// viewer's browser, a picture costs a decoded image. Drawn when a viewer first asks, stored per board and replaced
// when the board's content changes.
import { createHash } from 'node:crypto'
import { useDb } from '../db'
import { getArtifact, listFiles, readFile } from '../store'
import { sharedRevOfArtifact } from '../sharedFiles'
import { htmlRendererAvailable, shootBoards } from './browser'
import { depsOf } from './deps'

const SCALE = 0.5
const QUALITY = 72

export interface ThumbInfo { key: string, w: number, h: number, tweaks?: Record<string, unknown> }

function boardsOf(id: string, version: number): Record<string, any> | null {
  const raw = readFile(id, version, 'canvas.json')
  if (!raw) return null
  try { return JSON.parse(raw.content.toString('utf8'))?.boards ?? null } catch { return null }
}

/** What a board's picture depends on: its own file, the files it uses (css, js, images; see deps.ts), the shared library if it links it, its size and tweaks. Moving a board or editing another one changes nothing. */
export function thumbInfo(id: string, version: number, path: string, files = listFiles(id, version), boards = boardsOf(id, version)): ThumbInfo | null {
  const b = boards?.[path], own = files.find(f => f.path === path)
  if (!b || !own) return null
  const deps = depsOf(id, version, files).of(path)
  const clamp = (n: number) => Math.min(8000, Math.max(1, n))
  const w = clamp(Math.round(+b.w || 800)), h = clamp(Math.round(+b.h || 600))
  return { key: createHash('sha1').update(JSON.stringify([own.rev, deps.assets, deps.shared ? sharedRevOfArtifact(id) : 0, w, h, b.tweaks ?? null])).digest('base64url').slice(0, 16), w, h, tweaks: b.tweaks }
}

// One at a time, in the order asked: a canvas asks for every board at once, and each picture is a browser page on this server.
let queue: Promise<unknown> = Promise.resolve()
type Drawn = Buffer | null | 'busy'
const running = new Map<string, Promise<Drawn>>()
/** Above one artifact's maximum board count; past it a new draw answers 'busy'. */
const MAX_PENDING = 600
/** Boards that failed by themselves (a hung script, a crashing page): not retried for an hour, so a viewer reload does not redraw them every time. In memory only, so a fixed server or browser starts clean. */
const failed = new Map<string, number>()
const FAILED_MS = 3_600_000, MAX_FAILED = 2000
const hasFailed = (k: string) => { const t = failed.get(k); if (t && t > Date.now()) return true; failed.delete(k); return false }

/** The board's key in the artifact's live version, or null when the board or the artifact is gone. */
function currentKey(id: string, path: string): { version: number, info: ThumbInfo } | null {
  const a = getArtifact(id)
  const info = a && thumbInfo(id, a.current_version, path)
  return a && info ? { version: a.current_version, info } : null
}

async function shoot(id: string, path: string, info: ThumbInfo, k: string): Promise<Drawn> {
  // Queued while the board changed or went away: skip; the viewer asks again on its next version.
  const now = currentKey(id, path)
  if (now?.info.key !== info.key) return 'busy'
  if (!(await htmlRendererAvailable())) return null
  const { shots, broken } = await shootBoards(id, now.version, [{ path, w: info.w, h: info.h }], SCALE, () => info.tweaks, QUALITY)
  const uri = shots.get(path)?.uri
  if (!uri) {
    if (broken.has(path)) { failed.set(k, Date.now() + FAILED_MS); if (failed.size > MAX_FAILED) failed.delete(failed.keys().next().value!) }
    return null // nothing is stored for a failure: a browser that was gone just gets another try
  }
  const jpeg = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64')
  // One row per board: a slow draw of an older key must not replace the row of a newer one.
  if (currentKey(id, path)?.info.key === info.key) useDb().prepare('INSERT OR REPLACE INTO thumbs (artifact_id, path, key, jpeg) VALUES (?, ?, ?, ?)').run(id, path, info.key, jpeg)
  return jpeg
}

/** The stored picture, or (when `draw`) a new one: null when this server cannot draw boards or this board failed, 'busy' when too many draws wait or the board changed meanwhile. */
export function boardThumb(id: string, version: number, path: string, info: ThumbInfo, draw: boolean): Promise<Drawn> {
  // An empty row is what an earlier release stored for a failed board: treated as missing, so the board is tried again.
  const row = useDb().prepare('SELECT jpeg FROM thumbs WHERE artifact_id = ? AND path = ? AND key = ? AND length(jpeg) > 0').get(id, path, info.key) as { jpeg: Uint8Array } | undefined
  if (row) return Promise.resolve(Buffer.from(row.jpeg))
  if (!draw) return Promise.resolve(null)
  const k = `${id}/${path}/${info.key}`
  if (hasFailed(k)) return Promise.resolve(null)
  const busy = running.get(k)
  if (busy) return busy
  if (running.size >= MAX_PENDING) return Promise.resolve('busy')
  const job = queue.then(() => shoot(id, path, info, k)).catch(() => null).finally(() => running.delete(k))
  queue = job
  running.set(k, job)
  return job
}

// A small picture of one board or page, for the zoomed-out canvas and the overview cards: a live page costs a whole
// document in the viewer's browser, a picture costs a decoded image. Stored per board and replaced when the board's
// content changes. Board pictures are drawn when a viewer first asks; card pictures also ahead of time (prerender).
import { createHash } from 'node:crypto'
import { useDb } from '../db'
import { getArtifact, listFiles, readFile } from '../store'
import { sharedRevOfArtifact } from '../sharedFiles'
import { htmlRendererAvailable, shootBoards } from './browser'
import { depsOf } from './deps'

const SCALE = 0.5
const QUALITY = 72
/** Half size, but a narrow board (a phone screen) still gets about 640 pixels of width: a card shows it that wide. */
const scaleFor = (w: number) => Math.min(2, Math.max(SCALE, 640 / w))
/** A page artifact (no canvas.json) is pictured like a one-board canvas: index.html at desktop size. */
const PAGE = { 'index.html': { w: 1280, h: 800 } }

export interface ThumbInfo { key: string, w: number, h: number, tweaks?: Record<string, unknown> }

function boardsOf(id: string, version: number): Record<string, any> | null {
  const raw = readFile(id, version, 'canvas.json')
  if (!raw) return PAGE
  try { return JSON.parse(raw.content.toString('utf8'))?.boards ?? null } catch { return null }
}

/** What a board's picture depends on: its own file, the files it uses (css, js, images; see deps.ts), the shared library if it links it, its size and tweaks. Moving a board or editing another one changes nothing. */
export function thumbInfo(id: string, version: number, path: string, files = listFiles(id, version), boards = boardsOf(id, version)): ThumbInfo | null {
  const b = boards?.[path], own = files.find(f => f.path === path)
  if (!b || !own) return null
  const deps = depsOf(id, version, files).of(path)
  const clamp = (n: number) => Math.min(8000, Math.max(1, n))
  const w = clamp(Math.round(+b.w || 800)), h = clamp(Math.round(+b.h || 600))
  return { key: createHash('sha1').update(JSON.stringify([own.rev, deps.assets, deps.shared ? sharedRevOfArtifact(id) : 0, w, h, b.tweaks ?? null, ...(scaleFor(w) !== SCALE ? [scaleFor(w)] : [])])).digest('base64url').slice(0, 16), w, h, tweaks: b.tweaks }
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
  const { shots, broken } = await shootBoards(id, now.version, [{ path, w: info.w, h: info.h }], scaleFor(info.w), () => info.tweaks, QUALITY)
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

// ---- overview cards ----------------------------------------------------------------------------------------------------
/** What an overview card shows of the live version: a canvas's first board, or a page's index.html. */
export function cardPicture(id: string): { version: number, path: string, info: ThumbInfo } | null {
  const a = getArtifact(id)
  if (!a) return null
  const boards = boardsOf(id, a.current_version)
  const path = boards && Object.keys(boards)[0]
  const info = path ? thumbInfo(id, a.current_version, path, undefined, boards) : null
  return path && info ? { version: a.current_version, path, info } : null
}

/** Changes whenever a card's picture may have to: a new version, or a change to the workspace's shared files. Cheap, so a list can put it in every picture URL. */
export const cardStamp = (id: string, version: number) => `${version}-${sharedRevOfArtifact(id)}`

/** The stored picture of a board, whatever version it shows. */
export function storedThumb(id: string, path: string): { key: string, jpeg: Buffer } | null {
  const row = useDb().prepare('SELECT key, jpeg FROM thumbs WHERE artifact_id = ? AND path = ? AND length(jpeg) > 0').get(id, path) as { key: string, jpeg: Uint8Array } | undefined
  return row ? { key: row.key, jpeg: Buffer.from(row.jpeg) } : null
}

const soon = new Set<string>(), later = new Set<string>()
/** Cards already pictured, by stamp: a list request then costs nothing for them. */
const pictured = new Map<string, string>()
let pumping = false

/**
 * Draws missing card pictures in the background. Only one of them is ever in the draw queue, so a viewer's own board
 * pictures wait for at most one. `urgent` (a card on screen, a fresh publish) goes before the backfill of the rest.
 */
export function prerender(ids: string[], urgent = false) {
  for (const id of ids) (urgent ? soon : later).add(id)
  if (!pumping) void pump()
}

async function pump() {
  pumping = true
  try {
    while (soon.size || later.size) {
      const from = soon.size ? soon : later
      const id = from.values().next().value!
      from.delete(id)
      await new Promise(resolve => setImmediate(resolve)) // a long list must not hold up other requests
      try {
        const a = getArtifact(id)
        if (!a) continue
        const stamp = cardStamp(id, a.current_version)
        if (pictured.get(id) === stamp) continue
        if (!(await htmlRendererAvailable())) { soon.clear(); later.clear(); break }
        const card = cardPicture(id)
        const drawn = card && await boardThumb(id, card.version, card.path, card.info, true)
        if (!card || (drawn && drawn !== 'busy')) pictured.set(id, stamp)
      } catch (e) {
        console.warn(`[render] card ${id} not drawn:`, (e as Error).message.split('\n')[0])
      }
    }
  } finally { pumping = false }
}

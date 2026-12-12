// Which files does a board's picture depend on? Walks from the board's HTML through every file it names (a stylesheet
// that names an image, a script that names a font...), so editing one stylesheet only redraws the boards that use it.
// A stale picture is worse than an extra redraw, so every doubt counts the asset for every board:
//  - an asset no text file names at all (its name is probably built at runtime)
//  - an asset whose name the token scan cannot represent (spaces, brackets, no extension...)
//  - any page in the closure with `<dc-import` (components are named without their extension): all assets, and the shared library
import { listFiles, readFile } from '../store'

export interface TextInfo { tokens: Set<string>, dcImport: boolean, shared: boolean }
export interface DepFile { path: string, rev: number, html: boolean, /** Not HTML and not canvas.json: what a board's picture can pick up from the artifact. */ asset: boolean, text: TextInfo | null }
export interface Deps { /** Highest revision among the assets the board uses. */ assets: number, /** Whether the workspace's shared library can matter. */ shared: boolean }

const TOKEN = /[\p{L}\p{N}._~%-]+/gu
const SIMPLE = /^[\p{L}\p{N}._~%-]+$/u
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1)

/** Filename-like words of a text: runs of letters, digits and `._~%-` that contain a dot, plus their percent-decoded form. Paths split at `/`, so a token is a basename. */
export function extractText(text: string): TextInfo {
  const tokens = new Set<string>()
  const add = (t: string) => { tokens.add(t); const c = t.replace(/^\.+|\.+$/g, ''); if (c && c !== t) tokens.add(c) }
  for (const m of text.matchAll(TOKEN)) {
    const t = m[0]
    if (t.length > 300 || !t.includes('.')) continue
    add(t)
    if (t.includes('%')) { try { const d = decodeURIComponent(t); if (d !== t) add(d) } catch { /* not valid escapes: the raw token stays */ } }
  }
  return { tokens, dcImport: /<dc-import\b/i.test(text), shared: text.includes('_shared') }
}

/** The analysis of one version's files; `.of(board)` is memoized. Pure: no database. */
export function analyze(files: DepFile[]) {
  const names = new Set<string>() // named by some text file (canvas.json too: its notes name the images of the canvas)
  for (const f of files) if (f.text) for (const t of f.text.tokens) names.add(t)
  const everywhere = files.filter(f => f.asset && (!SIMPLE.test(base(f.path)) || !base(f.path).includes('.') || !names.has(base(f.path))))
  const memo = new Map<string, Deps>()
  const maxRev = (fs: DepFile[]) => fs.reduce((m, f) => Math.max(m, f.rev), 0)
  return {
    of(board: string): Deps {
      const hit = memo.get(board)
      if (hit) return hit
      const start = files.find(f => f.path === board)
      // The walk starts at the board and at every file that counts everywhere: whatever such a file names may be used by any board.
      const roots = [...(start ? [start] : []), ...everywhere.filter(f => f !== start)]
      const seen = new Set<string>(roots.map(f => f.path))
      const todo = [...roots]
      const rest = files.filter(f => !seen.has(f.path) && f.path !== 'canvas.json')
      let dcImport = false, shared = false
      for (let f: DepFile | undefined; (f = todo.pop());) {
        if (!f.text) continue
        if (f.text.dcImport) dcImport = true
        if (f.text.shared) shared = true
        for (let i = rest.length - 1; i >= 0; i--) {
          const c = rest[i]!
          if (!f.text.tokens.has(base(c.path))) continue
          rest.splice(i, 1); seen.add(c.path); todo.push(c)
        }
      }
      const used = dcImport ? files.filter(f => f.asset) : [...files.filter(f => seen.has(f.path) && f.asset), ...everywhere]
      const out = { assets: maxRev(used), shared: shared || dcImport }
      memo.set(board, out)
      return out
    },
  }
}

// ---- the reader: contents are immutable per (artifact, path, revision), so a text is scanned once -----------------------
/** Everything but the clearly binary is scanned: .jsx, .ts, .md and unknown types can name files too. */
const BINARY = /^(image\/(?!svg)|font\/|audio\/|video\/|application\/pdf)/
const MAX_TOKENS = 600_000
const tokenCache = new Map<string, TextInfo>()
let cachedTokens = 0
function textOf(id: string, version: number, path: string, rev: number): TextInfo | null {
  const k = `${id}/${path}@${rev}`
  const hit = tokenCache.get(k)
  if (hit) { tokenCache.delete(k); tokenCache.set(k, hit); return hit }
  const f = readFile(id, version, path)
  if (!f) return null
  const info = extractText(f.content.toString('utf8'))
  tokenCache.set(k, info); cachedTokens += info.tokens.size + 1
  for (const [key, e] of tokenCache) { if (cachedTokens <= MAX_TOKENS || key === k) break; tokenCache.delete(key); cachedTokens -= e.tokens.size + 1 }
  return info
}

const analyses = new Map<string, ReturnType<typeof analyze>>()
/** Versions never change, so one analysis per (artifact, version) serves every picture request of it. */
export function depsOf(id: string, version: number, files = listFiles(id, version)) {
  const k = `${id}@${version}`
  const hit = analyses.get(k)
  if (hit) return hit
  const dep: DepFile[] = files.map((f) => {
    const html = f.content_type.startsWith('text/html')
    return { path: f.path, rev: f.rev, html, asset: !html && f.path !== 'canvas.json', text: !BINARY.test(f.content_type) ? textOf(id, version, f.path, f.rev) : null }
  })
  const a = analyze(dep)
  analyses.set(k, a)
  if (analyses.size > 24) analyses.delete(analyses.keys().next().value!)
  return a
}

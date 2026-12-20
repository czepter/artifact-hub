import { resolveAccess } from '../../../utils/auth'
import { listFiles, readFile, requireArtifact } from '../../../utils/store'
import { lineDiffCounts, type ChangedFile } from '../../../../shared/versionDiff'

const SOURCE_LIMIT = 400_000
const isText = (type: string) => /^text\/|json|xml|javascript|svg/.test(type)

// What version `v` changed against the one before it: the files, their line counts, and (for `path`, normally the
// board a thread is on) the source before and after, so the viewer can look the commented element up in both.
export default defineEventHandler((event) => {
  const access = resolveAccess(event, getRouterParam(event, 'ref')!)
  const artifact = requireArtifact(access.artifactId)
  const q = getQuery(event)
  const version = Number(q.v)
  if (!Number.isInteger(version) || version < 2 || version > artifact.current_version) throw createError({ statusCode: 400, statusMessage: 'Pick a version after the first one.' })
  const previous = version - 1
  const now = listFiles(artifact.id, version), before = listFiles(artifact.id, previous)
  if (!now.length || !before.length) throw createError({ statusCode: 404, statusMessage: `v${version} or v${previous} does not exist` })
  const had = new Map(before.map(f => [f.path, f]))
  const text = (v: number, path: string, type: string) => (isText(type) ? readFile(artifact.id, v, path)?.content.toString('utf8') ?? '' : null)

  const files: ChangedFile[] = []
  for (const f of now) {
    if (f.rev !== version) continue // unchanged files keep the revision they were last changed in
    const old = had.get(f.path)
    const a = old ? text(previous, f.path, old.content_type) : '', b = text(version, f.path, f.content_type)
    const n = a !== null && b !== null ? lineDiffCounts(a, b) : { added: 0, removed: 0 }
    files.push({ path: f.path, status: old ? 'changed' : 'added', ...n })
  }
  const kept = new Set(now.map(f => f.path))
  for (const f of before) {
    if (kept.has(f.path)) continue
    const a = text(previous, f.path, f.content_type)
    files.push({ path: f.path, status: 'removed', added: 0, removed: a === null ? 0 : lineDiffCounts(a, '').removed })
  }

  let sources: { before: string | null, after: string | null } = { before: null, after: null }
  const path = typeof q.path === 'string' ? q.path : ''
  if (path && /\.html?$/i.test(path)) {
    const pick = (v: number) => { const c = readFile(artifact.id, v, path)?.content; return c && c.length <= SOURCE_LIMIT ? c.toString('utf8') : null }
    sources = { before: pick(previous), after: pick(version) }
  }
  return { version, previous, files, ...sources }
})

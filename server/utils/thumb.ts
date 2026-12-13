import { signFrameToken } from './auth'
import { readFile } from './store'
import { cardStamp } from './render/thumb'

// What a card previews: a canvas shows its first board at the board's own size, a page shows index.html at desktop size.
// `img` is the prerendered picture (only with `pictures`, a server that can draw); `src` is the live page, shown until there is one.
export function thumbFor(id: string, version: number, pictures: boolean): { src: string, img?: string, w: number, h: number } | null {
  try {
    const img = pictures ? `/api/artifacts/${id}/thumb?v=${cardStamp(id, version)}` : undefined
    const base = `/f/${signFrameToken(id, 3600)}@${version}/`
    const raw = readFile(id, version, 'canvas.json')
    if (raw) {
      const boards = (JSON.parse(raw.content.toString('utf8')).boards ?? {}) as Record<string, { w?: number, h?: number }>
      const [path, b] = Object.entries(boards)[0] ?? []
      return path ? { src: base + path, img, w: b?.w ?? 1280, h: b?.h ?? 800 } : null
    }
    return readFile(id, version, 'index.html') ? { src: base + 'index.html', img, w: 1280, h: 800 } : null
  } catch { return null }
}

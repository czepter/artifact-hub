import { sameText, squash } from '#shared/elementMatch'
import type { ChangedFile } from '#shared/versionDiff'
import type { Anchor } from '~/types'

export interface Changes { version: number, previous: number, files: ChangedFile[], before: string | null, after: string | null }

const requests = new Map<string, Promise<Changes>>()
/** What version `version` changed (and the board's source before and after). One request per thread card is enough: answers are kept. */
export function fetchChanges(refId: string, version: number, board: string | null): Promise<Changes> {
  const key = `${refId}|${version}|${board ?? ''}`
  let p = requests.get(key)
  if (!p) {
    p = $fetch<Changes>(`/api/view/${refId}/changes`, { query: { v: version, ...(board ? { path: board } : {}) } })
    requests.set(key, p)
    p.catch(() => requests.delete(key)) // a failure is not kept: Retry asks again
  }
  return p
}

/** An element found in a page's source: what it says, its markup, and the page's head to render it with. */
export interface FoundElement { tag: string, text: string, html: string, head: string }

const HTML_LIMIT = 6000

/**
 * Looks the commented element up in the source of one version of its page: the stored CSS path first, then any element
 * with the same tag and text. The source is parsed, never run (no scripts execute). A page that builds the element with
 * JavaScript has nothing to find here: the answer is null and the card says so.
 */
export function locateElement(source: string, anchor: Anchor): FoundElement | null {
  const doc = new DOMParser().parseFromString(source, 'text/html')
  let el: Element | null = null
  try { el = doc.querySelector(anchor.selector) } catch { el = null }
  if (!el && anchor.text) el = [...doc.querySelectorAll(anchor.tag || '*')].find(e => sameText(e.textContent ?? '', anchor.text)) ?? null
  if (!el) return null
  doc.querySelectorAll('script, base').forEach(n => n.remove())
  const html = el.outerHTML
  return { tag: el.tagName.toLowerCase(), text: squash(el.textContent ?? ''), html: html.length > HTML_LIMIT ? html.slice(0, HTML_LIMIT) : html, head: doc.head.innerHTML }
}

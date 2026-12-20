// Finding the element a comment points to in another version's source: by its CSS path first, then by its text.
// The text part is pure and shared; the document part lives in app/utils/elementChange.ts (it needs a DOM).

/** The comment's text fingerprint is the element's first 120 characters of text, whitespace squashed (see the page bridge). */
export const FINGERPRINT_LENGTH = 120

export const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Does this element's text carry the comment's fingerprint? An element without text matches only an empty fingerprint. */
export function sameText(elementText: string, fingerprint: string): boolean {
  const a = squash(elementText).slice(0, FINGERPRINT_LENGTH), b = squash(fingerprint)
  return a === b || (!!b && !!a && (a.startsWith(b) || b.startsWith(a)))
}

/** A short single-line form for a caption: "Pricing that scales" or "Pricing that sc…". */
export function brief(text: string, max = 60): string {
  const t = squash(text)
  return t.length > max ? `${t.slice(0, max - 1)}\u2026` : t
}

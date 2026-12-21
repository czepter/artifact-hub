// Putting the focus back after whatever had it went away: a closed popover, a sent comment, a closed compare view.

/** Something that could take the focus back; looked up late, because it may only appear after the data is loaded again. */
export type FocusTarget = () => Element | null | undefined

const usable = (el: Element | null | undefined): el is HTMLElement =>
  el instanceof HTMLElement && el.isConnected && el.getClientRects().length > 0 && !el.matches(':disabled') && !el.closest('[inert]')

/** Nothing, the document or a page frame has it: the control that had the focus is gone. */
export const focusLost = (el: Element | null = document.activeElement) => el === document.body || el instanceof HTMLIFrameElement || !usable(el)

/**
 * Focuses the first target that is there, in the given order, and only if the focus is still lost (someone who has moved on
 * is left alone). `waitForFirst`: how long the first target may take to appear before the next ones are tried.
 */
export async function returnFocus(targets: FocusTarget[], waitForFirst = 0) {
  await nextTick()
  // A confirm dialog keeps its button focused while it fades out: wait until it is gone.
  for (let i = 0; i < 40 && document.activeElement?.closest('[role="alertdialog"]'); i++) await new Promise(resolve => setTimeout(resolve, 50))
  for (const until = Date.now() + waitForFirst; Date.now() < until && !usable(targets[0]?.());) {
    if (!focusLost()) return
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  if (!focusLost()) return
  for (const target of targets) {
    const el = target()
    if (usable(el)) return el.focus({ preventScroll: true }) // the canvas clips: scrolling to the element would shift it
  }
}

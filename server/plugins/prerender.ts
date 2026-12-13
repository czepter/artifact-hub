// Pictures a card ahead of time, shortly after a publish, so the overview does not have to wait for it.
import { onAnyArtifact } from '../utils/bus'
import { prerender } from '../utils/render/thumb'

/** An editing session publishes many versions in a row: only the one that stays is drawn. */
const SETTLE_MS = 5_000

export default defineNitroPlugin(() => {
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  onAnyArtifact((id, ev) => {
    if (ev.type !== 'version') return
    clearTimeout(timers.get(id))
    timers.set(id, setTimeout(() => { timers.delete(id); prerender([id], true) }, SETTLE_MS).unref())
  })
})

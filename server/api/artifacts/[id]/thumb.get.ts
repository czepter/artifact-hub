import { requireMember } from '../../../utils/auth'
import { requireArtifact } from '../../../utils/store'
import { cardPicture, cardStamp, prerender, storedThumb } from '../../../utils/render/thumb'

// The picture on an overview card. Never waits for a drawing: an outdated picture is served while the new one is drawn,
// and 404 (the card then shows the live page) only when there has never been one.
export default defineEventHandler((event) => {
  requireMember(event)
  const artifact = requireArtifact(getRouterParam(event, 'id')!)
  const card = cardPicture(artifact.id)
  const stored = card && storedThumb(artifact.id, card.path)
  const fresh = !!stored && stored.key === card!.info.key
  if (card && !fresh) prerender([artifact.id], true)
  if (!stored) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    throw createError({ statusCode: 404, statusMessage: 'Not drawn yet' })
  }
  // The URL names what it shows (v), so the browser keeps a current picture for good.
  const current = fresh && getQuery(event).v === cardStamp(artifact.id, artifact.current_version)
  setResponseHeader(event, 'Cache-Control', current ? 'private, max-age=31536000, immutable' : 'no-store')
  setResponseHeader(event, 'Content-Type', 'image/jpeg')
  return stored.jpeg
})

import { currentMember, requireEditor } from '../../../../utils/auth'
import { createShare } from '../../../../utils/store'

export default defineEventHandler(async (event) => {
  requireEditor(event)
  const { role, expiresInDays } = await readBody<{ role?: 'view' | 'comment', expiresInDays?: number }>(event)
  const token = createShare(getRouterParam(event, 'id')!, role === 'view' ? 'view' : 'comment', { createdBy: currentMember(event)?.id, expiresInDays })
  return { token, url: `${getRequestURL(event).origin}/s/${token}` }
})

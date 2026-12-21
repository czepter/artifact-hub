import { currentMember, memberName, resolveAccess } from '../../../utils/auth'
import { requireArtifact, getShare } from '../../../utils/store'
import { approvalFor, recordApproval } from '../../../utils/approvals'
import { logEvent } from '../../../utils/events'
import { emitArtifact } from '../../../utils/bus'
import { checkAnswer } from '../../../../shared/approval'

// A reviewer answers for one fixed version: approve, or request changes. A link guest gives a name; a signed-in member is named by their account.
// The version must still be the live one, so an answer can never land on something the reviewer did not see.
export default defineEventHandler(async (event) => {
  const ref = getRouterParam(event, 'ref')!
  const access = resolveAccess(event, ref)
  const b = await readBody<{ version?: unknown, status?: unknown, note?: unknown, name?: unknown }>(event)
  const a = requireArtifact(access.artifactId)
  const member = currentMember(event)
  const guest = !!access.shareToken
  const name = guest || !member ? String(b.name ?? '').trim() : (member.name || member.email)
  const problem = checkAnswer({ status: b.status, version: b.version, live: a.current_version, name, guest: guest || !member })
  if (problem) throw createError({ statusCode: problem.startsWith('v') ? 409 : 400, statusMessage: problem })
  const status = b.status as 'approved' | 'changes'
  recordApproval({ artifactId: a.id, version: a.current_version, status, name, userId: guest ? null : member?.id, note: typeof b.note === 'string' ? b.note : null })
  // The owner finds it in the activity log; open viewers refresh through the artifact's event stream.
  logEvent(status === 'approved' ? 'approved' : 'changes requested', `${a.title} v${a.current_version}`, name)
  emitArtifact(a.id, { type: 'meta' })
  const sharer = memberName(getShare(ref)?.created_by)
  return { approval: approvalFor(a.id, a.current_version), sharedBy: sharer }
})

import { requireEditor } from '../../../utils/auth'
import { makeLive } from '../../../utils/store'

// "Make vN live" in the version compare: publishes the files of an earlier version as a new version.
export default defineEventHandler(async (event) => {
  requireEditor(event)
  const b = await readBody<{ version?: number, baseVersion?: number }>(event)
  return makeLive(getRouterParam(event, 'id')!, Number(b?.version), Number(b?.baseVersion))
})

import { useDb, now } from './db'
import { approvalOf, type ApprovalRow } from '../../shared/approval'

/** Every answer on an artifact, oldest first. */
export function listApprovals(artifactId: string): ApprovalRow[] {
  return useDb().prepare('SELECT version, status, name, note, created_at FROM approvals WHERE artifact_id = ? ORDER BY id').all(artifactId) as unknown as ApprovalRow[]
}

export function approvalFor(artifactId: string, version: number) {
  return approvalOf(listApprovals(artifactId), version)
}

export function recordApproval(o: { artifactId: string, version: number, status: 'approved' | 'changes', name: string, userId?: string | null, note?: string | null }) {
  useDb().prepare('INSERT INTO approvals (artifact_id, version, status, name, user_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(o.artifactId, o.version, o.status, o.name.trim().slice(0, 80), o.userId ?? null, o.note?.trim().slice(0, 1000) || null, now())
}

/** The ids of artifacts whose live version is approved (latest answer for it is "approved"), for the Approved filter. */
export function approvedIds(): Set<string> {
  const rows = useDb().prepare(`
    SELECT a.id FROM artifacts a
    WHERE (SELECT status FROM approvals p WHERE p.artifact_id = a.id AND p.version = a.current_version ORDER BY p.id DESC LIMIT 1) = 'approved'
  `).all() as { id: string }[]
  return new Set(rows.map(r => r.id))
}

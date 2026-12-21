# P5 Approval view (spec v2, board 06)

A reviewer who got a link answers for one fixed version: **Approve vN** or **Request changes**. No restyle: the bar sits in the viewer's own header, the question is the existing popover with the existing input, textarea and buttons.

Reproduce: `node docs/viewer-gui-patterns/shots.mjs p5` (30 checks); API: `HUB=http://localhost:3111 node tests/approval-test.mjs` (21 checks); logic in `shared/approval.ts` (`tests/e2e/approval-unit.ts`, 26 checks). Pictures in `img/`.

## What it does

| Part | Behaviour |
|---|---|
| Bar | "Review link · v4 · shared by Christian", the status, "0 open · 2 done", then Request changes and Approve v4. The counts are threads, not replies. |
| Status | Waiting · Approved v4 by Name (with a check mark) · Changes requested. The owner sees the status too, but has no answer buttons. |
| Main action | One main action. Without open comments it is "Approve v4". With open comments "Request changes" takes over and approving first asks "2 open comments. Approve anyway?". |
| Question | "Approve v4?", "Christian will be told. You can still comment afterwards.", an optional note, Cancel / Approve. "Request changes" asks the same with its own button. |
| Name | A link guest has a name field (remembered in the browser) and cannot answer without it. A signed-in member is named by the account. |
| After | A check mark and "Approved. Christian was notified." (or "Changes requested. …"). The button reads "Approved v4" and is done; Request changes stays available. |
| Fixed version | The answer carries the version that was on screen when the question opened. If a newer one goes live meanwhile the question says "v5 is live now. Close this to review it." and cannot be sent; the server refuses it too (409). A new version starts as Waiting; the old answer stays with its version. |
| Expired link | "This link has expired. Ask Christian for a new one." (HTTP 410, frames and answers refused too). A link that never existed is still "Not available". |
| Overview | An approved live version shows "Approved" on its tile and in the Approved filter (P4). |

## How it works

- `approvals` table: one row per answer (version, status, name, note); the latest row for a version is its status. A version without rows is Waiting, which is how a new version "resets".
- `POST /api/view/<ref>/approval` takes `{version, status, note?, name?}` for a share token or a signed-in member; `GET /api/view/<ref>` carries `approval` (for the version on screen) and `sharedBy`.
- Share links now remember who made them (`created_by`, for "shared by") and may end (`expires_at`; `expiresInDays` on the share API, `expires_in_days` on the MCP `share_link`). There is no screen to set an end yet.
- "Notified" means: the answer is written to the activity log (admin > Activity, as "approved" or "changes requested" with the reviewer's name), and an open viewer of the owner updates live. There is no e-mail or push.

## Not built

- **Commenting by e-mail code.** The board says a link without login reads and approves, and commenting needs a sign-in by e-mail code. Links still let people comment after typing an e-mail address (unchanged, unverified). A code-by-mail sign-in is a larger auth feature and was not part of this pass.
- No setting for the end of a link in the share dialog (API and MCP only).

## Pictures

| State | Picture |
|---|---|
| Waiting, Approve v2 is the main action | ![](img/p5-01-waiting.png) |
| The question, with a name field | ![](img/p5-02-approve-popover.png) |
| Approved, "Dev was notified." | ![](img/p5-03-approved.png) |
| The owner sees the status | ![](img/p5-04-owner-view.png) |
| Open comment: "1 open comment. Approve anyway?" | ![](img/p5-05-open-comments.png) |
| Changes requested | ![](img/p5-06-changes-requested.png) |
| A newer version went live while asking | ![](img/p5-07-stale.png) |
| Expired link | ![](img/p5-08-expired.png) |
| Phone | ![](img/p5-09-mobile.png) |

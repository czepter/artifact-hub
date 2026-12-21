# UX follow-ups after P1–P5

Findings of the UX acceptance on `6872b31`. All three were still there on `main` (`53b0038`) and are fixed here.

## 1. A comment from a phone was saved as "Desktop"

"Desktop" means the page fills the window, so a phone window was stored under that name. A comment on a page that follows
the window (a plain page, or a fill board that is open) now stores what the window is:

| Window | Saved as |
|---|---|
| up to 640 px wide | Mobile |
| up to 1024 px wide with a touch screen | Tablet |
| anything else | Desktop |

A preset the reviewer picked is kept. Opening a "Mobile" comment on a phone keeps the page full screen.

Not changed: comments already stored stay as they are, and a canvas board with a fixed width keeps "Desktop" (it is laid
out at its own width on every device).

## 2. Texts that promised a message

No e-mail or push goes out, so no text says so any more:

| Where | Before | Now |
|---|---|---|
| Question | "Christian will be told. You can still comment afterwards." | "Your answer shows up in the hub. You can still comment afterwards." |
| After | "Approved. Christian was notified." | "Approved. It shows up in the hub." |
| After | "Changes requested. Christian was notified." | "Changes requested. It shows up in the hub." |

"Shows up" means: the status on the artifact, the "Approved" badge on its tile and the entry in the activity log. There
is no tile badge for "Changes requested".

## 3. Focus after Esc, Send and Approve

Focus moves only when the control that had it is gone (`app/utils/returnFocus.ts`).

| Action | Focus goes to |
|---|---|
| Esc / ✕ on a new marker | the Review button |
| Esc / ✕ on a thread | the marker or panel row it was opened from |
| Send (Ctrl+Enter or button), "Send N" | the new marker, or the draft that failed |
| Reply, comment from the panel | the field it was written in |
| Approve | stays on the button, now "Approved vN" (`aria-disabled`, still focusable) |
| Close compare | the button that opened it |
| Make vN live | the version select |

Not covered: the ‹ arrow of the version bar drops focus when it reaches the first version.

## Also

- A tall popover (reply with the before/after card) is moved up so it ends inside the page area.
- On a phone the approval bar shows who shared the link and the open comments; it wraps to three lines.

## Pictures

| State | Picture |
|---|---|
| Phone comment, chip "Mobile · v1" | ![](img/ux-01-phone-thread.png) |
| Focus back on the marker after Esc | ![](img/ux-02-focus-on-marker.png) |
| Focus on "Approved v2", new notice | ![](img/ux-03-approved-focus.png) |
| Before/after card fully in view | ![](img/ux-04-card-in-view.png) |
| Approval bar on a phone | ![](img/ux-05-phone-bar.png) |

Checks: `node docs/viewer-gui-patterns/shots.mjs ux` (30 checks, see `ux.mjs`).

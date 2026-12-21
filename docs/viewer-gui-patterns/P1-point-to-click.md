# P1 Point-to-click (spec v2, boards 01 and 05)

Review is switched on with **C** (or the Review button), you point at an element, click, write, send. Several markers collect as drafts and go out together with **Send N**. This builds on the markers and composer of T4; nothing was restyled.

Reproduce: `node docs/viewer-gui-patterns/shots.mjs p1` (52 checks, pictures in `img/p1-*.png`).

## What it does

| Step | Behaviour |
|---|---|
| Switch on | **C** toggles Review, also when the focus is inside the page. Esc leaves it. The pointer is a crosshair on the page. The Review tooltip reads "Review mode (C)". |
| Point | The outline carries a chip with the element and its size (`h1 · 326 × 42`). |
| Click | A marker is set with the next free number and the composer opens at the marker with the cursor in the field. The header reads "Comment on **h1** · Desktop · v1", the field asks "What should change here?". "Comment" stays disabled while the field is empty. Ctrl/⌘+Enter sends this one marker, Esc discards it. |
| Collect | Clicking another element keeps the marker that has text as a draft (white marker with a blue ring, row in the panel). An empty marker is dropped. The panel lists "3 drafts" with a "Send 3" button; each row can be opened again or discarded. **Delete** on a focused marker removes it. |
| Send N | Drafts go out one after the other in the order they were placed, so the thread numbers follow the markers. Drafts that arrive turn into blue open pins. |
| Pins | blue = open, grey = resolved, white with a blue ring = not sent. At least 28 px (32 px on touch and ≤ 640 px), reachable with Tab, label "Comment 2, open". |

## States (board 05)

| State | Picture | Text and behaviour |
|---|---|---|
| Seite lädt | [p1-01-loading](img/p1-01-loading.png) | The stage is `aria-busy`, the Review button is disabled ("Loading page…" in its tooltip), C does nothing, a click on the page sets no marker. |
| Keine Kommentare | [p1-02-empty](img/p1-02-empty.png) | "No comments yet — Press C, then click anything on the page to leave the first one." with "Start review (C)". Inside Review: "Click anything on the page to leave the first one." |
| Element nicht klickbar | [p1-03-not-selectable](img/p1-03-not-selectable.png) | Over an iframe, canvas, object or embed the outline moves to the nearest parent and the line says "Can’t select inside this element. Comment on the whole block instead." A click comments on the parent. |
| Composer | [p1-04-composer](img/p1-04-composer.png) | As above. |
| Mehrere Marker | [p1-05-three-drafts](img/p1-05-three-drafts.png) | "3 drafts", "Send 3". |
| Senden fehlgeschlagen | [t4-04-send-error](img/t4-04-send-error.png) | Text and marker stay, "Couldn’t send. Your text is still here.", the button becomes "Retry" (announced as an alert). |
| Teilerfolg | [p1-06-partial](img/p1-06-partial.png) | "2 sent · 1 failed", the failed marker stays white with a red ring and its text, button "Retry 1". |
| Keine Schreibrechte | [t4-07-read-only](img/t4-07-read-only.png) | The outline stays, a click shows "Ask the owner for comment access"; no composer, no Send. |
| Offline | [p1-07-offline](img/p1-07-offline.png) | Banner "You’re offline — Drafts are saved on this device and sent when you’re back." Sending keeps the draft (and stores it in the browser); "Send N" is disabled. When the connection returns the drafts go out by themselves. Drafts with text also survive a reload. |
| Verwaist | [p1-08-moved](img/p1-08-moved.png) | The marker stays where it was placed, grey and dashed. The row and the thread carry "Moved · v2" and the thread says "The element changed. Showing the comment at its last place." |
| Mobil | [p1-09-mobile-composer](img/p1-09-mobile-composer.png) | No hover: the first tap outlines, the second sets the marker. The composer is a sheet at the bottom, markers are 32 px, and on a phone Review does not open the comments panel over the page (the panel becomes a full-screen sheet when opened; with drafts a "Send N" bar sits at the bottom). |

## Where the code is

- `shared/drafts.ts`: what counts as sendable, numbering, labels, sending in order with partial results, storage on the device. Unit tests: `tests/e2e/drafts-unit.ts` (25 checks).
- `server/utils/frame.ts` (the script injected into pages): crosshair, parent of unpickable elements, two taps on touch, C key.
- `Viewer.vue` (drafts, key C, offline, loading), `Canvas.vue` (draft and moved pins), `ReviewPanel.vue` (drafts section, empty state), `ThreadPopover.vue` (composer).

## Differences from the board

- "3 draft" in the board reads "3 drafts" (and "1 draft") here.
- The composer keeps the "Cancel" button out (the ✕ and Esc discard) and keeps the line "Esc discards · Ctrl Enter sends" under the field.
- The chip shows the existing format "Desktop · v1" / "Laptop 1440 · v4"; the board draws "Laptop · v4". P2 settles the chip text together with the toolbar.
- On a 390 px phone the toolbar of the viewer is still wider than the screen (the four size buttons); the page is scaled down by the browser. The Viewport dropdown of P2 replaces them.

# P3 Version compare and result card (spec v2, board 03)

Two versions side by side, and the card that answers "did Claude fix it?". No restyle: the compare view and the card keep their components and tokens; labels, counters and one outline are new.

Reproduce: `node docs/viewer-gui-patterns/shots.mjs t2` (compare view, 33 checks) and `node docs/viewer-gui-patterns/shots.mjs t3` (card, 24 checks). Pictures in `img/`.

## What it does

| Part | Behaviour |
|---|---|
| Compare bar | Tag "Compare", pair "v3 vs v4 · Live", "Make v4 live" (reads "Live" and is disabled when v4 already is), "Close · Esc". Arrow keys step the pair. Without write access there is no Make live. |
| Frame labels | Each side is named "v3 · Laptop · 1440 × 900" at the size chosen in the viewport menu. Both frames scroll together. |
| One version only | The compare buttons stay in place, are marked disabled and say "Needs a second version" (tooltip and menu hint). |
| A side fails | That side shows "Could not load v3" with Retry; the other side is untouched. |
| Make vN live | Dialog "Make v4 live?" with "Everyone with the link will see v4. You can switch back anytime." and the buttons Cancel / Make v4 live. |
| Result card | Heading "Changed in v5", the element before and after, "+1 −1 · 1 element changed", and Compare / Looks good / Not yet. Announced politely to screen readers. Looks good resolves the thread, Not yet puts the cursor in the reply field. |
| Element not found | Heading "Changed in v5 · element not found" and Compare only, since there is nothing to judge. |
| Thread line | Above the card: "Claude published v5 · affects comment 2". |
| From the card | Compare opens the pair and outlines the element the thread is about in green in the newer page, scrolled into view. |

## Notes

- The outline is a new bridge message (`hub:outline`, selector and text); the same element lookup as the markers finds it, so it works only for pages whose markup contains the element.
- The board draws the bar as a floating toolbar. The existing bar is kept and only its content changed.
- "v5 draft" in the board's version bar has no counterpart: the hub has no draft versions.

## Pictures

| State | Picture |
|---|---|
| Card with before and after | ![](img/t3-01-card.png) |
| Compare opened from the card, element outlined | ![](img/t3-02-compare-opened.png) |
| Resolved | ![](img/t3-03-resolved.png) |
| Element not found | ![](img/t3-04-element-gone.png) |
| Loading, read-only | ![](img/t3-06-loading.png), ![](img/t3-07-read-only.png) |
| Compare v3 and v4 | ![](img/t2-03-compare-v3-v4.png) |
| Make live question | ![](img/t2-05-make-live-question.png) |
| One version only | ![](img/t2-01-no-earlier-version.png) |
| A side fails to load | ![](img/t2-08-frame-error.png) |

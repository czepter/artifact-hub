# T3: before and after in the thread

When Claude answers a thread after publishing a version, the reply carries a card: **Changed in v2 · 1 file · +1 −1**, the element the thread is about before and after, and three buttons.

- **Compare** opens the compare view of ticket 2 with the two versions (v1 on the left, v2 on the right).
- **Looks good** resolves the thread.
- **Not yet** puts the cursor in the reply field. The thread stays open.
- **Counters:** files changed in that version against the one before it, and the lines added and removed across them (a removed file counts its lines as removed).

## How it knows

- A reply by Claude is stored with the live version at the moment it is written (`at_version`, set by `reply_comment`). The card belongs to replies whose version is later than the thread's own. A reply written before anything was published has no card.
- `GET /api/view/<ref>/changes?v=N&path=<board>` lists what vN changed (files with their line counts) and returns the board's source in vN-1 and vN.
- The viewer looks the element up in both sources: first by the CSS path stored with the comment, then by tag and text. It only parses the source, nothing runs. Each side is drawn in a sandboxed frame without scripts, using the head (styles) of its own version, so a style-only change shows too.

**Feasibility, as checked before building:** this works for pages whose markup contains the element. It does not for elements a script builds at run time: the source has nothing to find, and the card says "Element changed or removed" and keeps Compare. Comments on a board as a whole (no element) get the counters and buttons without the before/after area.

## States

| State | Picture |
|---|---|
| Card with before and after, counters, three buttons | ![](img/t3-01-card.png) |
| After Compare: the pair v1 and v2 | ![](img/t3-02-compare-opened.png) |
| After Looks good: thread resolved, card keeps Compare only | ![](img/t3-03-resolved.png) |
| Element not found: "Element changed or removed", Compare stays | ![](img/t3-04-element-gone.png) |
| Reply from before the change: text only | ![](img/t3-05-text-only.png) |
| Loading: skeletons | ![](img/t3-06-loading.png) |
| Read-only viewer: Compare only | ![](img/t3-07-read-only.png) |

If the changes cannot be loaded the card says "Could not load what changed." and keeps Compare (checked in the script, no picture).

## Decisions worth knowing

- Read-only means the two answering buttons are hidden; Compare stays, as it does in the compare view of ticket 2.
- The card is in the viewer's thread popover. The inbox's thread view (`ThreadDetail`) shows replies as plain text; it was not part of the ticket.
- A new nullable column, `comments.at_version`, is added by the usual additive migration. Older replies have none and show as text.
- The line counts are exact up to about 4 million line pairs per file and a close upper bound above that (lines both sides share, ignoring order).

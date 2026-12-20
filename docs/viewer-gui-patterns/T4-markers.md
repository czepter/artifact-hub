# T4: markers and composer

In Review, every element under the pointer is outlined and named. A click puts a marker on the page and opens the composer at that marker.

- **Hover outline:** azure outline with a label above it, `h1 · 1076 × 42` (tag, then the size on screen). The label moves inside the box when the element touches the top edge. The old outline was orange; it now uses the brand azure.
- **Marker and composer:** the click sets a marker with the next free number (not the next number of the clicked board: the numbers are shared across the page). The composer opens beside it with the text field focused.
- **Keys:** Ctrl+Enter (⌘+Enter on a Mac) sends, Esc discards the marker and the text. The keys are written under the field. An empty text cannot be sent. Attachments alone can (that already worked, and is kept).
- **Panel:** selecting a pin scrolls the panel to its thread. Hovering a pin lights up its row, and hovering a row lights up its pin; keyboard focus does the same.
- **Pin states:** blue = open, grey = resolved, white with a blue ring = not sent yet. Pins are 28 px, reachable with Tab, and read `Comment 2, open` / `Comment 2, resolved` / `Comment 2, not sent yet`. Enter opens the thread.
- **Without write access:** Review is still offered. The outline stays; a click shows `Ask the owner for comment access` and opens nothing. The panel lists the threads as before.
- **Send error:** the text and attached files stay in the field, a line says what went wrong (`Internal Server Error. Your text is still here.`), and the button reads **Retry**. This applies to the popover and to the panel's composer. The field is only cleared once the server has the comment.

## States

| State | Picture |
|---|---|
| Hover outline with element and size | ![](img/t4-01-hover-outline.png) |
| Marker (number 2) and empty composer, send disabled | ![](img/t4-02-marker-composer-empty.png) |
| Composer with text | ![](img/t4-03-composer-text.png) |
| Send failed: text stays, hint, Retry | ![](img/t4-04-send-error.png) |
| Pin and thread lit together | ![](img/t4-05-hover-pin-thread.png) |
| Open and resolved pins | ![](img/t4-06-pin-states.png) |
| Read-only: outline, "Ask the owner for comment access" | ![](img/t4-07-read-only.png) |

## Decisions worth knowing

- Review used to be hidden for view-only links. It is now offered to everyone who can open the page, so the outline and the existing threads are available; only writing needs the comment role. The read-only case is tested by rewriting the `role` in the page's own data request, because the dev login signs every request in as the owner.
- The number of an unsent marker is `threads + 1`. If someone else posts while the composer is open, the number the server gives can differ from the one shown; the pin then takes its real number when the list reloads.

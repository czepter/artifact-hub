> The size control is now a menu and the chip reads "Laptop · v4": see [P2-viewer-shell.md](P2-viewer-shell.md). The rest of this note still applies.

# T1: screen sizes

A segmented switch in the viewer bar: Desktop (fills the window), Laptop 1440 × 900, Tablet 820 × 1180, Mobile 390 × 844.
The page is laid out at the full size of the preset and shown scaled to fit, never enlarged. The zoom is shown next to the switch: `390 × 844 · 95 %`.

- **Shortcuts:** Ctrl+1 to Ctrl+4, also while the focus is inside a page (the page forwards the key). The tooltip names size and shortcut: `Mobile 390 × 844 · Ctrl+4`.
- **Per board:** the choice belongs to the board and stays when you move between boards. It is remembered per artifact in the browser. On a wall of boards, picking a size opens the board in use (a size has nothing to apply to on the wall).
- **Comment context:** a new comment stores the size and the version it was written at. Threads show a chip `Mobile 390 · v4`. A click on the chip puts the view back (board, size, version). Older comments have no chip. Claude sees the size in `read_comments` and `wait_for_comments`.
- **Keyboard:** the segments are buttons with `aria-pressed`; the pressed one is the tab stop, arrow keys move the focus, Enter or Space picks.

## States

| State | Picture |
|---|---|
| Desktop, nothing else shown | ![](img/t1-01-desktop.png) |
| Mobile | ![](img/t1-02-mobile.png) |
| Tablet | ![](img/t1-03-tablet.png) |
| Laptop | ![](img/t1-04-laptop.png) |
| Tooltip with size and shortcut | ![](img/t1-05-tooltip.png) |
| Loading: skeleton in the frame | ![](img/t1-06-loading.png) |
| Error: message in the frame, switch still usable | ![](img/t1-07-error.png) |
| Board narrower than the preset: own size and `Board is 560 px wide` | ![](img/t1-08-narrow.png) |
| Composer at the marker names size and version | ![](img/t1-09-composer-chip.png) |
| Thread with the chip, older thread without | ![](img/t1-10-thread-chip.png) |

## Decisions worth knowing

- A board wider than the preset is laid out at the preset's width (that is the point: seeing a desktop board at phone width). A board narrower keeps its own size.
- A frame counts as failed when its page finished loading but never announced itself (an error answer instead of a page), after 2.5 seconds. Retry reloads it.
- Ctrl+1 to Ctrl+4 switch tabs in Chrome and Firefox on Windows and Linux. A page can only override that where the browser lets it; on macOS (Ctrl, not Cmd) there is no clash. The switch works by click everywhere.
- The switch is hidden while editing and presenting.

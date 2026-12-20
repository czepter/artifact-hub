# P2 Viewer shell (spec v2, board 02)

The bar around the page gets quieter, the screen size moves into a menu, the page sits in a frame on a grey surface, and a bar under the page steps through the versions. No restyle: tokens and components are the existing ones (dropdown menu, buttons, tooltips).

Reproduce: `node docs/viewer-gui-patterns/shots.mjs t1` (viewport menu and frame, 28 checks) and `node docs/viewer-gui-patterns/shots.mjs p2` (bar and versions, 21 checks). Pictures in `img/`.

## What it does

| Part | Behaviour |
|---|---|
| Icon bar | The modes View / Edit / Review are icons with a tooltip; only the active one carries its name (Review reads "Review · C"). The tooltips also show on keyboard focus. The active mode is now actually highlighted (it was not before: the tooltip trigger overwrote the toggle's state attribute, so the highlight is read from `aria-pressed`). A Compare icon sits next to the version menu. Only the viewport and the version stay as text. |
| Viewport menu | One button with the current size ("Laptop · 1440 × 900", "Desktop · fills") and the zoom beside it ("70 %"). The menu lists Desktop / Laptop 1440 × 900 / Tablet 820 × 1180 / Mobile 390 × 844 with Ctrl+1 to Ctrl+4. Arrow keys, Enter and typeahead are the menu's own. The choice is kept per board. |
| Frame | A preset is laid out at its full size and shown scaled, with a border on the grey dotted surface. The label above it reads "Laptop · 1440 × 900 · 70 %". When the window cannot hold the preset the bar says so: "Window is smaller than 1440 px · showing 62 %" (or "shorter than 900 px" when only the height is short). A board narrower than the preset keeps its size: "Board is 560 px wide". |
| Version bar | Under the page, bottom left: ‹ "v3 · v4 live" › and "Make v3 live". On the live version it reads "v4 · live" and the button "Live", disabled. ‹ and › stop at the first and last version. Only shown when there is more than one version. |
| Make vN live | Asks first ("Make v2 live?"), then publishes v2 as a new version (every version stays) and moves the view to it ("v2 is live as v4"). Not offered without write access. |
| Comment chip | A comment stores size and version and shows the chip "Laptop · v4"; older comments have none. The chip puts the view back at that size and version. |

## Pictures

| State | Picture |
|---|---|
| Desktop, nothing but the button | [t1-01-desktop](img/t1-01-desktop.png) |
| Mobile frame, label and zoom | [t1-02-mobile](img/t1-02-mobile.png) |
| Tablet, Laptop | [t1-03-tablet](img/t1-03-tablet.png), [t1-04-laptop](img/t1-04-laptop.png) |
| Viewport menu with shortcuts | [t1-05-menu](img/t1-05-menu.png) |
| Loading, error | [t1-06-loading](img/t1-06-loading.png), [t1-07-error](img/t1-07-error.png) |
| Board narrower than the preset | [t1-08-narrow](img/t1-08-narrow.png) |
| Window smaller than the preset | [t1-09-small-window](img/t1-09-small-window.png) |
| Version bar on the live version | [p2-01-version-bar-live](img/p2-01-version-bar-live.png) |
| On an older version | [p2-02-version-bar-older](img/p2-02-version-bar-older.png) |
| Make live: the question | [p2-03-make-live-ask](img/p2-03-make-live-ask.png) |
| After Make live | [p2-04-made-live](img/p2-04-made-live.png) |
| Phone (390 px): the bar fits | [p2-05-mobile](img/p2-05-mobile.png) |

## Where the code is

- `shared/viewport.ts` (labels, caption, fit note), `shared/versionBar.ts` (stepping, the line). Unit tests: `tests/e2e/viewport-unit.ts` (32 checks), `tests/e2e/version-bar-unit.ts` (9).
- `app/components/ViewportMenu.vue` (replaces the segmented size switch), `VersionBar.vue`, `ReviewModeSwitch.vue`, `Canvas.vue` (frame label), `Viewer.vue`.

## Differences from the board

- The board draws one floating toolbar over the grey surface. The viewer keeps its existing header (back, title, version, modes) and only changes what is in it; no layout restyle.
- "v5 draft" in the version bar of the board has no counterpart: the hub has no draft versions, so the bar shows the live version only.
- The version menu in the header stays (it also holds the labels of the versions and "Compare with previous"); its live entry now reads "v4 · Live".
- On a phone the Present button is hidden and the viewport button shows the preset name only, so the bar fits 390 px.

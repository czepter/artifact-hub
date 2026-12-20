# T2: version compare

Open it from the version menu (**Compare with previous**, relative to the version on screen). The earlier version is on the left, the chosen one on the right, in two frames of the same size that scroll together.

- **Bar:** `Comparing`, ‹ `v3 ↔ v4` ›, `4 of 4 versions · 1 file changed`, **Close** (Esc), **Make v4 live**.
- **Keys:** ← and → move to the previous or next pair, Esc closes. They also work while the focus is inside one of the pages.
- **Size:** the screen-size switch of ticket 1 stays usable; both frames follow it.
- **Make vN live** (owners and editors only) asks first. It publishes the files of vN as a new version (`Restored from vN`); every version stays in the menu. When vN is live, in effect or as the newest version, the button reads **Live** and is disabled.
- **Markers:** the page behind the compare view is inert and hidden from assistive technology, so markers cannot be reached.
- **Not built:** per-file diff counters and cross-fade (outside the MVP).

## States

| State | Picture |
|---|---|
| Only one version: entry disabled, "No earlier version" | ![](img/t2-01-no-earlier-version.png) |
| Version menu with the entry | ![](img/t2-02-version-menu.png) |
| Compare v3 and v4 (v4 is live: button is `Live`) | ![](img/t2-03-compare-v3-v4.png) |
| Scrolled together | ![](img/t2-04-scrolled.png) |
| Make live asks first | ![](img/t2-05-make-live-question.png) |
| After confirming: published as a new version, button `Live` | ![](img/t2-06-after-make-live.png) |
| Loading: two skeletons | ![](img/t2-07-loading.png) |
| One side cannot be loaded: message with Retry, the other is fine | ![](img/t2-08-frame-error.png) |
| Read-only viewer: can compare, no Make live | ![](img/t2-09-read-only.png) |
| Same size in both frames (Mobile) | ![](img/t2-10-mobile-size.png) |

## Decisions worth knowing

- Versions are append-only (publishing requires the live version as base, undo republishes old content). "Make live" therefore copies an old version forward instead of moving a pointer: moving it back would let the next publish collide with the numbers already used. The new version stores which one it copies (`restored_from`), which is how "already live" is recognized.
- A board that does not exist in the earlier version (it was added later) shows "This board does not exist in v3." on that side. The other side still loads.
- Scroll positions are synchronized in pixels. When one page is shorter, the other follows as far as it can; the pair does not drift back and forth (a short quiet period after each hand-over).

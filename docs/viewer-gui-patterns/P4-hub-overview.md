# P4 Hub overview (spec v2, board 04)

The Artifacts page shows tiles with a preview instead of rows. No restyle: the tile, the filter chips and the search are the existing components; the badge, the meta line, the filters and the states are what changed.

Reproduce: `node docs/viewer-gui-patterns/shots.mjs p4` (27 checks); the logic is in `shared/hubOverview.ts` (`tests/e2e/hub-unit.ts`, 19 checks). Pictures in `img/`.

## What it does

| Part | Behaviour |
|---|---|
| Header | Workspace name, "Workspace · 12 artifacts", search "Search artifacts" (press `/`), primary "New artifact" (creates an empty canvas, as "New canvas" did) and Import .zip. |
| Tile | Preview, title, "v34 · Live · 3 h ago", whole tile is the link, visible focus ring, actions menu on the corner. A dashed "+ New artifact" tile closes the grid. |
| Badge | On the preview: "2 open" while threads are open, otherwise "Approved". Text, never colour alone. Open threads win over approved. |
| Filters | All, Needs review (open threads), Mine (created by you), Approved, then the two that were already there (Shared, Canvas). Each chip carries its count. The filter and the search combine. |
| Loading | Eight skeleton tiles, no spinner, announced as "Loading…". The counts stay hidden until the list is there. |
| Empty | "Nothing here yet" / "Publish a page or a canvas from your agent, or drop files here." / New artifact. A .zip dropped on the page is imported (a dashed overlay says so while dragging). |
| Error | "Couldn’t load artifacts" / "Check your connection and try again." / Retry. Before, a failed list silently looked empty. |
| No access | "You don’t have access to this workspace" / "Ask the owner to invite you." (a 401 or 403 from the list), no button. |
| Phone | One column, the search above the filters (the chip row scrolls sideways), nothing overflows. |

## Notes

- **Mine** needed new data: artifacts now remember the member who created them (`created_by`, set by the web app, the .zip import and the MCP `create_artifact`). Artifacts from before this change have no creator, so they are in nobody's "Mine".
- **Approved** is fed by P5 (approvals); until a version is approved the count is 0.
- "Draft" in the board's meta line has no counterpart: the hub has no draft versions, so a tile always reads "Live".
- "today 09:12" is the existing relative age ("3 h ago", then a date).
- Roles are global (owner, editor, commenter), there are no per-workspace permissions, so "no access" is what the server answers with 401/403.

## Pictures

| State | Picture |
|---|---|
| Tiles with badge, filters, dashed tile | ![](img/p4-01-tiles.png) |
| Needs review | ![](img/p4-02-needs-review.png) |
| Focus ring | ![](img/p4-03-focus.png) |
| Loading | ![](img/p4-04-loading.png) |
| Empty | ![](img/p4-05-empty.png) |
| Error | ![](img/p4-06-error.png) |
| No access | ![](img/p4-07-no-access.png) |
| Dropping a .zip | ![](img/p4-08-drop.png) |
| Phone | ![](img/p4-09-mobile.png) |

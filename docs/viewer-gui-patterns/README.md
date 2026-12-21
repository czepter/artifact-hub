# Viewer: patterns from the spec boards

Four changes to the artifact viewer, from the spec boards 01 to 04. No restyle: tokens and components are the existing ones.

| Ticket | Note | What it covers |
|---|---|---|
| T1 | [T1-sizes.md](T1-sizes.md) | Screen-size presets, comment context chip |
| T2 | [T2-compare.md](T2-compare.md) | Version compare, Make live |
| T4 | [T4-markers.md](T4-markers.md) | Hover outline, markers, composer, pin states |
| T3 | [T3-before-after.md](T3-before-after.md) | "Changed in vN" card in the thread |
| P1 | [P1-point-to-click.md](P1-point-to-click.md) | Spec v2: Review on C, markers that collect as drafts, Send N, states of board 05 |
| P2 | [P2-viewer-shell.md](P2-viewer-shell.md) | Spec v2: icon bar, viewport menu, frame label, version bar, Make live |
| P3 | [P3-compare.md](P3-compare.md) | Spec v2: compare bar and frame labels, Make vN live dialog, result card "Changed in vN", outline of the element |
| P4 | [P4-hub-overview.md](P4-hub-overview.md) | Spec v2: tile grid with preview, "N open" badge, filters, skeleton, empty / error / no-access |
| P5 | [P5-approval.md](P5-approval.md) | Spec v2: Approve vN / Request changes on a fixed version, status, share links that expire |
| UX | [UX-followups.md](UX-followups.md) | Size of phone comments, approval texts, focus after Esc / Send / Approve |

## Reproducing the screenshots

```bash
PORT=3111 npm run dev:login                      # one terminal
node tests/e2e/seed.mjs http://localhost:3111 devtoken
node docs/viewer-gui-patterns/shots.mjs t1       # states of ticket 1, with the checks they make
node docs/viewer-gui-patterns/shots.mjs t1c      # comment chip
node docs/viewer-gui-patterns/shots.mjs t2       # version compare
node docs/viewer-gui-patterns/shots.mjs t4       # markers and composer
node docs/viewer-gui-patterns/shots.mjs t3       # before/after card
node docs/viewer-gui-patterns/shots.mjs p1       # point-to-click (spec v2)
node docs/viewer-gui-patterns/shots.mjs p2       # viewer shell (spec v2)
node docs/viewer-gui-patterns/shots.mjs p4       # hub overview (spec v2)
node docs/viewer-gui-patterns/shots.mjs p5       # approval (spec v2)
node docs/viewer-gui-patterns/shots.mjs ux       # UX follow-ups
```

Each script prints one line per check (`OK` or `FAIL`) and writes its pictures to `img/`.

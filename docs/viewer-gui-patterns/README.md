# Viewer: patterns from the spec boards

Four changes to the artifact viewer, from the spec boards 01 to 04. No restyle: tokens and components are the existing ones.

| Ticket | Note | What it covers |
|---|---|---|
| T1 | [T1-sizes.md](T1-sizes.md) | Screen-size presets, comment context chip |
| T2 | [T2-compare.md](T2-compare.md) | Version compare, Make live |

## Reproducing the screenshots

```bash
PORT=3111 npm run dev:login                      # one terminal
node tests/e2e/seed.mjs http://localhost:3111 devtoken
node docs/viewer-gui-patterns/shots.mjs t1       # states of ticket 1, with the checks they make
node docs/viewer-gui-patterns/shots.mjs t1c      # comment chip
node docs/viewer-gui-patterns/shots.mjs t2       # version compare
```

Each script prints one line per check (`OK` or `FAIL`) and writes its pictures to `img/`.

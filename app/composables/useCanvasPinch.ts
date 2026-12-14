/**
 * Two fingers on the canvas zoom and pan it (the canvas turns the browser's own pinch off).
 * `down`, `move` and `up` say whether the event belonged to the pinch and is not for anyone else.
 */
export function useCanvasPinch(o: { zoomAt: (factor: number, x: number, y: number) => void, pan: (dx: number, dy: number) => void, origin: () => { left: number, top: number }, start: () => void, end: () => void }) {
  type P = { x: number, y: number }
  const fingers = new Map<number, P>()
  let pinching = false // stays on until the last finger lifts, so the one left over does not start dragging

  const two = () => {
    const [a, b] = [...fingers.values()] as [P, P]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  function down(e: PointerEvent) {
    if (e.pointerType !== 'touch') return false
    if (e.isPrimary) { fingers.clear(); pinching = false } // a first finger: whatever was left over is stale
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size === 2 && !pinching) { pinching = true; o.start() }
    return pinching
  }
  function move(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return false
    const before = pinching && fingers.size >= 2 ? two() : null
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (before) {
      const now = two(), r = o.origin()
      o.pan(now.x - before.x, now.y - before.y)
      if (before.d > 0 && now.d > 0) o.zoomAt(now.d / before.d, now.x - r.left, now.y - r.top)
    }
    return pinching
  }
  function up(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return false
    const was = pinching
    if (was && !fingers.size) { pinching = false; o.end() }
    return was
  }
  return { down, move, up }
}

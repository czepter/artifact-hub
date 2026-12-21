<script setup lang="ts">
import { Archive, ArchiveRestore, Columns2, X, ArrowLeft, ChevronDown, Copy, Download, ImageIcon, PanelRight, Pencil, Pin, Play, RefreshCw, Share2, Trash2, Library, ArrowRightLeft } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { Anchor, Attachment, Comment, DraftItem, ViewData, EditSel, PageMenu } from '~/types'
import { CONTAINER_TAGS, paletteHtml, type PaletteKind } from '#shared/palette'
import { applyCanvasOps, mergeOps, type CanvasOp } from '#shared/canvasOps'
import type { TreeNode } from './LayerTree.vue'

import { TOOL_KEYS, TOOL_LABELS, TOOL_ORDER, type Tool } from '~/utils/canvasTools'
import type { PaletteCommand } from '~/components/CanvasCommandPalette.vue'
import type { ViewerMode } from '~/components/ReviewModeSwitch.vue'
import type { PageAction } from '~/components/PageContextMenu.vue'
import { draftsKey, parseDrafts, sendAll, sendable, serializeDrafts, isSendable, sendLabel } from '#shared/drafts'
import { focusLost, returnFocus, type FocusTarget } from '~/utils/returnFocus'
import { DEFAULT_SIZE, commentSize, contextChip, isSizeKey, narrowNote, presetForDigit, zoomLabel, type SizeKey } from '#shared/viewport'
import { expiredNotice, threadCounts } from '#shared/approval'

const props = defineProps<{ refId: string }>()

interface CanvasApi {
  centerOn: (x: number, y: number) => void
  pins: Record<string, { x: number, y: number }>
  broadcast: (m: unknown) => void
  view: { tx: number, ty: number, k: number }
  draftPos: { x: number, y: number } | null
  loading: boolean
  startPresent: () => void
  exitFocus: () => void
  navKeys: (enabled: boolean) => void
  editCmd: (board: string, msg: Record<string, unknown>) => void
  reloadBoard: (path: string) => void
  firstBoard: string | null
  frameInfo: { path: string, w: number, h: number, k: number, narrow: boolean, caption: string, note: string } | null
  retryBoard: (path: string) => void
  selectedBoardPath: string | null
  focusBoard: string | null
  enterFocus: (path: string, mode?: 'fit' | 'play') => void
  boardAtPoint: (x: number, y: number) => { path: string, x: number, y: number } | null
  selectBoard: (path: string | null) => void
  selectNote: (id: string | null) => void
  zoomToSelection: () => void
  zoomAt: (factor: number) => void
  fit: (animated?: boolean) => void
  align: (mode: 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom') => void
  distribute: (axis: 'x' | 'y') => void
}

const data = ref<ViewData | null>(null)
const error = ref<{ status: number, message: string, sharedBy?: string | null } | null>(null)
const pinnedVersion = ref<number | null>(null)
const COMPARE = '__compare'
const versionKey = computed<string>({ get: () => (pinnedVersion.value ? String(pinnedVersion.value) : 'live'), set: (v) => { if (v === COMPARE) startCompare(); else pinnedVersion.value = v === 'live' ? null : Number(v) } })
const commentMode = ref(false)
// Markers set and not sent yet. One has its composer open (`draft`); the others wait, with their text, in the panel.
const drafts = ref<DraftItem[]>([])
const activeDraftId = ref<string | null>(null)
const draft = computed(() => drafts.value.find(d => d.id === activeDraftId.value) ?? null)
/** After a "Send N" in which some drafts arrived and some did not. */
const outcome = ref<{ sent: number, failed: number } | null>(null)
const selectedId = ref<string | null>(null)
const showResolved = ref(false)
const located = reactive<Record<string, boolean>>({})
const canvasRef = ref<CanvasApi>()
const shellRef = ref<HTMLElement>()
const stageRef = ref<HTMLElement>()
const stage = reactive({ w: 800, h: 600 })
const busy = ref(false)
const formError = ref('')
const sidebarOpen = ref(false)
const presenting = ref(false)

// ---- visual editor (owner) ---------------------------------------------------------------------
// Two levels. Canvas level: boards, notes and shapes (saved to canvas.json). Element level: inside one board
// (saved as small operations replayed on the board's source). Both are batched, previewed optimistically and
// saved as one version per burst of edits through the same serialised queue.
const editMode = ref(false)
const sel = ref<EditSel | null>(null)
const editStatus = ref<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>('idle')
const editMessage = ref('')
const editNote = ref('')
const history = ref<{ paths: string[], toVersion: number }[]>([])
const pending = new Map<string, Record<string, unknown>[]>()
const tool = ref<Tool>('select')
const toolLock = ref(false)
const paletteOpen = ref(false)
const keyOfTool = (t: Tool) => Object.entries(TOOL_KEYS).find(([, v]) => v === t)?.[0]?.toUpperCase()
/** What Ctrl+K offers right now: tools and canvas actions while editing, view and panel commands always. */
const paletteCommands = computed<PaletteCommand[]>(() => {
  const c = canvasRef.value, canvas = hasBoards.value && !c?.focusBoard
  const list: PaletteCommand[] = []
  if (editMode.value && canvas) for (const t of TOOL_ORDER) list.push({ id: 'tool-' + t, group: 'Tools', label: TOOL_LABELS[t], shortcut: keyOfTool(t), run: () => (tool.value = t) })
  if (canvas) list.push({ id: 'fit', group: 'View', label: 'Fit everything', shortcut: '0', run: () => c?.fit(true) }, { id: 'zin', group: 'View', label: 'Zoom in', shortcut: '+', run: () => c?.zoomAt(1.2) }, { id: 'zout', group: 'View', label: 'Zoom out', shortcut: '-', run: () => c?.zoomAt(1 / 1.2) })
  if (editMode.value && canvas) list.push({ id: 'zsel', group: 'View', label: 'Zoom to selection', shortcut: 'Shift 2', run: () => c?.zoomToSelection() })
  if (editMode.value && canvas) list.push({ id: 'addboard', group: 'Canvas', label: 'Add a board', run: () => addBoardAtEnd() }, { id: 'undo', group: 'Canvas', label: 'Undo', shortcut: 'Ctrl Z', run: () => void undo() })
  list.push({ id: 'present', group: 'Canvas', label: 'Present', run: () => void present() })
  for (const [m, label] of [['view', 'View'], ['edit', 'Edit'], ['review', 'Review']] as const) if (m !== mode.value && modeAllowed(m)) list.push({ id: 'mode-' + m, group: 'Mode', label: `Switch to ${label}`, run: () => void setMode(m) })
  list.push({ id: 'comments', group: 'Panels', label: sidebarOpen.value ? 'Hide comments' : 'Show comments', run: () => (sidebarOpen.value = !sidebarOpen.value) })
  if (editMode.value) for (const [id, label] of [['props', 'Properties'], ['code', 'Code'], ['tweaks', 'Tweaks']] as const) list.push({ id: 'tab-' + id, group: 'Panels', label: `${label} panel`, run: () => (panelTab.value = id) })
  return list
})
function addBoardAtEnd() {
  const xs = Object.values(effectiveCanvas.value?.boards ?? {}).map((b: any) => (+b.x || 0) + (+b.w || 0))
  onCanvasOp({ type: 'addBoard', title: 'Board', x: (xs.length ? Math.max(...xs) : 1280) + 120, y: 0, w: 1280, h: 800 })
}
watch(tool, () => (toolLock.value = false)) // picking any tool releases the lock
// Dragging moves things freely by default; 'flow' makes a drag reorder elements inside the page flow instead.
const dragMode = ref<'free' | 'flow'>('free')
onMounted(() => { try { if (localStorage.getItem('hub_dragmode') === 'flow') dragMode.value = 'flow' } catch {} })
watch(dragMode, (m) => { try { localStorage.setItem('hub_dragmode', m) } catch {} })
const panelTab = ref<'props' | 'code' | 'tweaks'>('props')
const canvasDraft = ref<any | null>(null)
const canvasSel = ref<{ type: 'board' | 'note', id: string }[]>([])
const layerTree = reactive<Record<string, TreeNode>>({})
const tweaksByBoard = reactive<Record<string, { defs: Record<string, any> | null, values: Record<string, unknown> }>>({})
const codeBusy = ref(false)
const codeError = ref('')
let canvasPending: CanvasOp[] = []
/** Full batches set aside so the next one cannot push a save past the server's 200-operation limit. */
const overflow: { ops: CanvasOp[], files?: { path: string, content: string }[] }[] = []
let commitTimer: ReturnType<typeof setTimeout> | undefined
let noteTimer: ReturnType<typeof setTimeout> | undefined
let baseVersion = 0
let chain: Promise<void> = Promise.resolve()
let enteredFocus = false

/** The saved canvas with not-yet-saved canvas edits applied (so the preview never waits for the server). */
const effectiveCanvas = computed(() => canvasDraft.value ?? data.value?.canvas ?? null)
const hasBoards = computed(() => !!effectiveCanvas.value?.boards)
/** Editing inside one board (a focused board, or a plain single page), as opposed to arranging boards. */
const elementLevel = computed(() => editMode.value && (!hasBoards.value || !!canvasRef.value?.focusBoard))
const activeBoard = computed(() => sel.value?.board ?? (canvasSel.value.length === 1 && canvasSel.value[0]!.type === 'board' ? canvasSel.value[0]!.id : null) ?? canvasRef.value?.focusBoard ?? canvasRef.value?.selectedBoardPath ?? canvasRef.value?.firstBoard ?? null)
const activeTree = computed(() => (activeBoard.value ? layerTree[activeBoard.value] ?? null : null))
const activeTweaks = computed(() => (activeBoard.value ? tweaksByBoard[activeBoard.value] ?? null : null))
/** The workspace's shared-files library: a canvas like any other, but it cannot be renamed, moved, duplicated or deleted. */
const isLibrary = computed(() => data.value?.artifact.kind === 'shared')
/** Back returns to the artifact's workspace. The default one only catches what was never filed, so it leads to the full list. */
const backToWorkspace = computed(() => isLibrary.value || (!!data.value && data.value.artifact.workspaceId !== 'default'))
const textFiles = computed(() => (data.value?.files ?? []).map(f => f.path))

async function toggleEdit() {
  if (editMode.value) return stopEdit()
  await load()
  if (!data.value || data.value.role !== 'owner' || data.value.artifact.version !== data.value.artifact.live) return
  commentMode.value = false
  closePopover()
  baseVersion = data.value.artifact.live
  history.value = []
  editStatus.value = 'idle'; editMessage.value = ''; editNote.value = ''; sel.value = null; canvasSel.value = []
  tool.value = 'select'; toolLock.value = false; panelTab.value = 'props'
  editMode.value = true
  const c = canvasRef.value
  const n = Object.keys(data.value.canvas?.boards ?? {}).length
  // One board (or a plain page): edit its content straight away. Several boards: start by arranging them.
  if (data.value.canvas?.boards && c && !c.focusBoard && n === 1) {
    const target = c.selectedBoardPath ?? c.firstBoard
    if (target) { c.enterFocus(target); enteredFocus = true }
  }
}
async function stopEdit() {
  await flush()
  editMode.value = false
  sel.value = null; canvasSel.value = []; canvasDraft.value = null
  if (enteredFocus) { canvasRef.value?.exitFocus(); enteredFocus = false }
}

function onEditSelect(board: string, info: Record<string, unknown> | null) {
  sel.value = info ? ({ board, ...info } as unknown as EditSel) : null
}
function queueSave(immediate = false) {
  editStatus.value = 'dirty'; editMessage.value = ''
  clearTimeout(commitTimer)
  commitTimer = setTimeout(() => { void flush() }, immediate ? 0 : 1200)
}
function onEditOp(board: string, op: Record<string, unknown>) {
  const list = pending.get(board) ?? []
  list.push(op)
  pending.set(board, list)
  queueSave()
}
/** One user gesture = one call: the ops are applied to the preview together (all or none) and saved in one batch. */
let lastMerge = ''
function onCanvasOps(ops: CanvasOp[], merge = '', files?: { path: string, content: string }[]) {
  if (!ops.length) return
  if (ops.length > 200) { onEditNote('That is too many items for one change (200 at most). Select fewer.'); return }
  const base = canvasDraft.value ?? data.value?.canvas ?? null
  try {
    canvasDraft.value = applyCanvasOps(base, [...(data.value?.files ?? []).map(f => f.path), ...(files ?? []).map(f => f.path)], ops).canvas
  } catch (e: any) { onEditNote(e?.message ?? 'That change is not allowed'); return }
  // The server takes at most 200 operations per save: save what is pending first rather than overflow it and lose it.
  // Each gesture is its own save and undo step; only repeats of the same kind (a held arrow key, a slider drag) fold together.
  const continues = !!merge && merge === lastMerge
  lastMerge = merge
  if (canvasPending.length && !continues) { overflow.push({ ops: canvasPending }); canvasPending = [] }
  if (canvasPending.length + ops.length > 180) { overflow.push({ ops: canvasPending }); canvasPending = []; void flush() }
  if (files?.length) { overflow.push({ ops, files }); queueSave(true); return } // pictures travel with the operation that places them, as a save of their own
  canvasPending = mergeOps(canvasPending, ops)
  // Adding or removing a board changes files, so it is saved at once; everything else waits for a pause.
  queueSave(ops.some(op => op.type === 'addBoard' || op.type === 'removeBoard' || op.type === 'duplicateBoard'))
}
const onCanvasOp = (op: CanvasOp, merge = '') => onCanvasOps([op], merge)
function onEditNote(text: string) {
  editNote.value = text
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => (editNote.value = ''), 5000)
}

function flush(): Promise<void> {
  clearTimeout(commitTimer)
  chain = chain.then(commitAll)
  return chain
}
const errText = (e: any, fallback: string) => e?.data?.statusMessage ?? e?.statusMessage ?? fallback
async function commitAll() {
  const id = data.value?.artifact.id
  if (!id) return
  // 1. canvas-level edits (set-aside batches first, then what is pending now)
  while (overflow.length || canvasPending.length) {
    const batch = overflow.shift() ?? { ops: canvasPending }
    if (batch.ops === canvasPending) canvasPending = []
    if (!batch.ops.length) continue
    editStatus.value = 'saving'
    try {
      const r = await $fetch<{ version: number, removed: string[] }>(`/api/artifacts/${id}/canvas`, { method: 'POST', body: { baseVersion, ops: batch.ops, ...(batch.files ? { files: batch.files } : {}) } })
      history.value.push({ paths: ['canvas.json', ...r.removed], toVersion: baseVersion })
      baseVersion = r.version
      editStatus.value = 'saved'
      await load()
      if (!canvasPending.length && !overflow.length) canvasDraft.value = null
    } catch (e: any) {
      editStatus.value = 'error'; editMessage.value = errText(e, 'Could not save')
      canvasDraft.value = null; canvasPending = []; overflow.length = 0
      await resync([])
      return
    }
  }
  // 2. element-level edits, per board
  for (const [board, ops] of [...pending.entries()]) {
    if (!ops.length) continue
    pending.set(board, [])
    editStatus.value = 'saving'
    try {
      const r = await $fetch<{ version: number, warnings: string[] }>(`/api/artifacts/${id}/edit`, { method: 'POST', body: { path: board, baseVersion, ops } })
      history.value.push({ paths: [board], toVersion: baseVersion })
      baseVersion = r.version
      editStatus.value = 'saved'
      if (r.warnings?.length) onEditNote(`Some changes were skipped: ${r.warnings[0]}`)
    } catch (e: any) {
      editStatus.value = 'error'; editMessage.value = errText(e, 'Could not save')
      await resync([board]) // what the editor shows no longer matches what is stored
      return
    }
  }
}
async function resync(boards: string[]) {
  await load()
  baseVersion = data.value?.artifact.live ?? baseVersion
  sel.value = null
  for (const b of boards) canvasRef.value?.reloadBoard(b)
}

async function undo() {
  if (!editMode.value) return
  clearTimeout(commitTimer)
  const dirty = [...pending.entries()].filter(([, o]) => o.length).map(([b]) => b)
  if (dirty.length || canvasPending.length || overflow.length) { // unsaved changes: discard them and show the stored state again
    dirty.forEach(b => pending.set(b, []))
    canvasPending = []; overflow.length = 0; canvasDraft.value = null
    editStatus.value = 'idle'
    await resync(dirty)
    return
  }
  await chain
  const h = history.value.pop()
  if (!h) return
  editStatus.value = 'saving'
  try {
    for (const path of h.paths) {
      const r = await $fetch<{ version: number }>(`/api/artifacts/${data.value!.artifact.id}/revert`, { method: 'POST', body: { path, toVersion: h.toVersion, baseVersion } })
      baseVersion = r.version
    }
    editStatus.value = 'saved'
    sel.value = null
    await load()
    for (const path of h.paths) canvasRef.value?.reloadBoard(path)
  } catch (e: any) {
    history.value.push(h)
    editStatus.value = 'error'
    editMessage.value = errText(e, 'Could not undo')
  }
}

function panelCmd(c: Record<string, unknown>) {
  const board = sel.value?.board ?? activeBoard.value
  if (!board) return
  canvasRef.value?.editCmd(board, { id: sel.value?.id, ...c })
}
function addElement(kind: PaletteKind) {
  const board = sel.value?.board ?? canvasRef.value?.focusBoard ?? canvasRef.value?.firstBoard ?? 'index.html'
  const id = 'n' + Math.random().toString(36).slice(2, 8)
  const target = sel.value ? { id: sel.value.id, position: CONTAINER_TAGS.has(sel.value.tag) ? 'inside' : 'after' } : undefined
  const op = { type: 'insert', kind, id, ...(target ? { target } : {}) }
  canvasRef.value?.editCmd(board, { cmd: 'insert', op, html: paletteHtml(kind, id) })
}
// Picking an element in the canvas-wide layers opens its board for editing and selects it there.
function pickElement(p: { board: string, id: string }) {
  canvasRef.value?.enterFocus(p.board)
  setTimeout(() => canvasRef.value?.editCmd(p.board, { cmd: 'select', id: p.id }), 450)
}
function onLayerHover(id: string | null) { if (activeBoard.value) canvasRef.value?.editCmd(activeBoard.value, { cmd: 'hover', id }) }
function onEditTree(board: string, tree: unknown) { layerTree[board] = tree as TreeNode }
function onEditTweaks(board: string, t: { defs: Record<string, unknown> | null, values: Record<string, unknown> }) { tweaksByBoard[board] = t as { defs: Record<string, any> | null, values: Record<string, unknown> } }
function onTweakChange(values: Record<string, unknown>) {
  const board = activeBoard.value
  if (!board) return
  canvasRef.value?.tweaksUpdate(board, values) // live preview in the board, no reload
  tweaksByBoard[board] = { defs: tweaksByBoard[board]?.defs ?? null, values }
  onCanvasOp({ type: 'updateBoard', path: board, patch: { tweaks: Object.keys(values).length ? values : null } }, 'tweak:' + board)
}
async function onOpenTweaks(path: string) {
  if (data.value?.role !== 'owner') return
  if (!editMode.value) await toggleEdit()
  if (!editMode.value) return
  canvasRef.value?.selectBoard(path)
  panelTab.value = 'tweaks'
}
function playBoard(path: string) {
  const go = () => canvasRef.value?.enterFocus(path, 'play')
  if (editMode.value) void stopEdit().then(go); else go()
}
function editContent(path: string) { canvasRef.value?.enterFocus(path) }
async function onEditExport(html: string) {
  try { await navigator.clipboard.writeText(html); onEditNote('HTML copied to the clipboard') } catch { onEditNote('Could not copy: your browser blocked clipboard access') }
}
async function exportBoard(path: string) {
  try {
    const r = await $fetch<{ source: string }>(`/api/artifacts/${data.value!.artifact.id}/source`, { query: { path } })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([r.source], { type: 'text/html' }))
    a.download = path.split('/').pop() || 'board.html'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  } catch (e: any) { onEditNote(errText(e, 'Could not download the board')) }
}
const templateBusy = ref(false), templateError = ref('')
/** Template panel: loops, conditions, holes and attributes are source changes. Saved at once, then the board reloads and the element is selected again. */
async function applyTemplate(p: { board: string, ops: Record<string, unknown>[] }) {
  templateBusy.value = true; templateError.value = ''
  const keep = sel.value?.id
  try {
    await flush()
    for (const op of p.ops) onEditOp(p.board, op)
    await flush()
    if (editStatus.value === 'error') throw new Error(editMessage.value)
    await resync([p.board])
    if (keep) setTimeout(() => canvasRef.value?.editCmd(p.board, { cmd: 'select', id: keep }), 700)
  } catch (e: any) { templateError.value = e?.message && !e?.data ? e.message : errText(e, 'Could not apply the change') } finally { templateBusy.value = false }
}
async function applyCode(p: { mode: 'element' | 'file', path: string, id: string | null, text: string }) {
  codeBusy.value = true; codeError.value = ''
  try {
    await flush()
    if (p.mode === 'element' && p.id) {
      onEditOp(p.path, { type: 'replace', id: p.id, html: p.text })
      await flush()
      if (editStatus.value === 'error') throw new Error(editMessage.value)
    } else {
      const before = baseVersion
      const r = await $fetch<{ version: number }>(`/api/artifacts/${data.value!.artifact.id}/source`, { method: 'POST', body: { path: p.path, baseVersion, source: p.text } })
      history.value.push({ paths: [p.path], toVersion: before })
      baseVersion = r.version
      editStatus.value = 'saved'
    }
    canvasDraft.value = null
    await resync([p.path])
  } catch (e: any) { codeError.value = e?.message && !e?.data ? e.message : errText(e, 'Could not apply the change') } finally { codeBusy.value = false }
}
// Drag a palette item onto a board. The pointer is captured on the button so it keeps reporting while it is over
// the board's iframe; the frame draws the drop indicator and does the insertion.
const LABELS: Record<PaletteKind, string> = { heading: 'Heading', text: 'Text', button: 'Button', link: 'Link', image: 'Image', box: 'Box', divider: 'Divider', input: 'Input' }
const dragGhost = ref<{ label: string, x: number, y: number } | null>(null)
let drag: { kind: PaletteKind, x0: number, y0: number, moved: boolean, over: string | null } | null = null

function startPaletteDrag(kind: PaletteKind, e: PointerEvent) {
  if (e.button !== 0 || !editMode.value) return
  try { (e.target as HTMLElement).setPointerCapture(e.pointerId) } catch {}
  drag = { kind, x0: e.clientX, y0: e.clientY, moved: false, over: null }
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragCancel)
  window.addEventListener('keydown', onDragKey)
}
function stopDragListeners() {
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragCancel)
  window.removeEventListener('keydown', onDragKey)
  dragGhost.value = null
}
function onDragMove(e: PointerEvent) {
  if (!drag) return
  if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return
  drag.moved = true
  dragGhost.value = { label: LABELS[drag.kind], x: e.clientX + 14, y: e.clientY + 14 }
  const hit = canvasRef.value?.boardAtPoint(e.clientX, e.clientY) ?? null
  if (drag.over && drag.over !== hit?.path) canvasRef.value?.editCmd(drag.over, { cmd: 'drag-leave' })
  drag.over = hit?.path ?? null
  if (hit) canvasRef.value?.editCmd(hit.path, { cmd: 'drag-over', x: hit.x, y: hit.y })
}
function onDragEnd(e: PointerEvent) {
  const d = drag
  drag = null
  stopDragListeners()
  if (!d) return
  if (!d.moved) { addElement(d.kind); return } // a plain click adds at the default place
  const hit = canvasRef.value?.boardAtPoint(e.clientX, e.clientY) ?? null
  if (d.over && d.over !== hit?.path) canvasRef.value?.editCmd(d.over, { cmd: 'drag-leave' })
  if (!hit) return
  const id = 'n' + Math.random().toString(36).slice(2, 8)
  canvasRef.value?.editCmd(hit.path, { cmd: 'drag-drop', kind: d.kind, id, html: paletteHtml(d.kind, id), x: hit.x, y: hit.y })
}
function onDragCancel() {
  const d = drag
  drag = null
  stopDragListeners()
  if (d?.over) canvasRef.value?.editCmd(d.over, { cmd: 'drag-leave' })
}
function onDragKey(e: KeyboardEvent) { if (e.key === 'Escape') onDragCancel() }

// Last chance to save when the tab closes.
function onPageHide() {
  if (canvasPending.length && data.value) void fetch(`/api/artifacts/${data.value.artifact.id}/canvas`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ baseVersion, ops: canvasPending }) })
  for (const [board, ops] of pending) {
    if (!ops.length || !data.value) continue
    void fetch(`/api/artifacts/${data.value.artifact.id}/edit`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: board, baseVersion, ops }) })
  }
}

async function load() {
  try {
    const next = await $fetch<ViewData>(`/api/view/${props.refId}`, { query: pinnedVersion.value ? { v: pinnedVersion.value } : {} })
    // Keep the current frame base while its token is still good, so a refresh never changes iframe URLs.
    const cur = data.value
    if (cur && cur.artifact.id === next.artifact.id && cur.artifact.version === next.artifact.version && cur.frameBase !== next.frameBase) {
      const exp = Number(/^\/f\/ft_[^.]+\.(\d+)\./.exec(cur.frameBase)?.[1])
      if (!(exp && exp < Date.now() / 1000 + 1800)) next.frameBase = cur.frameBase
    }
    // Skip no-op updates so refreshing never rebuilds iframes.
    if (!data.value || JSON.stringify(next) !== JSON.stringify(data.value)) data.value = next
    error.value = null
  } catch (e: any) {
    error.value = { status: e?.statusCode ?? e?.status ?? 0, message: e?.statusMessage ?? e?.message ?? 'Failed to load', sharedBy: e?.data?.data?.sharedBy ?? null }
  }
}

// ---- live updates: SSE, with a slow poll as a safety net ----------------------------------------
let timer: ReturnType<typeof setInterval> | undefined
let source: EventSource | undefined
let ro: ResizeObserver | undefined
onMounted(async () => {
  await load()
  if (data.value && data.value.role === 'owner') $fetch(`/api/artifacts/${data.value.artifact.id}/opened`, { method: 'POST' }).catch(() => {})
  timer = setInterval(() => { if (!document.hidden && !draft.value) load() }, 30000)
  source = new EventSource(`/api/view/${props.refId}/events`)
  let opened = false
  source.addEventListener('ready', () => { if (opened) load(); opened = true }) // resync after a reconnect
  const refresh = () => { if (!draft.value) load() }
  source.addEventListener('version', refresh)
  // Comment events only refetch the comments, not the whole view (canvas, flow, versions).
  source.addEventListener('comments', async () => {
    if (draft.value) return
    try {
      const comments = await $fetch<ViewData['comments']>(`/api/view/${props.refId}/comments`)
      if (data.value && JSON.stringify(comments) !== JSON.stringify(data.value.comments)) data.value = { ...data.value, comments }
    } catch { refresh() }
  })
  source.addEventListener('meta', refresh)
  source.addEventListener('data', (e) => {
    try {
      const d = JSON.parse((e as MessageEvent).data)
      canvasRef.value?.broadcast({ type: 'hub:data-changed', scope: d.scope, keys: d.keys })
    } catch {}
  })
  document.addEventListener('keydown', onDocKey)
  window.addEventListener('pagehide', onPageHide)
})
watch(stageRef, (el) => {
  ro?.disconnect()
  if (!el) return
  ro = new ResizeObserver(([e]) => { stage.w = e!.contentRect.width; stage.h = e!.contentRect.height })
  ro.observe(el)
})
onBeforeUnmount(() => {
  clearInterval(timer); source?.close(); ro?.disconnect()
  document.removeEventListener('keydown', onDocKey)
  window.removeEventListener('pagehide', onPageHide)
  clearTimeout(commitTimer); clearTimeout(noteTimer)
})
watch(pinnedVersion, load)

// window.artifact support: frames ask, we answer with this viewer's session.
function hello() {
  const d = data.value
  if (!d) return null
  return {
    artifactId: d.artifact.id, version: d.artifact.version, live: d.artifact.live,
    viewer: { name: d.role === 'owner' ? (d.email ?? 'owner') : d.email, role: d.role, canWrite: d.role !== 'view' && !!d.email },
  }
}
function rpc(req: { op: string, scope: string, key?: unknown, value?: unknown, prefix?: unknown }) {
  return $fetch(`/api/view/${props.refId}/data`, { method: 'POST', body: req })
}

// ---- comments ----------------------------------------------------------------------------------
const roots = computed(() => (data.value?.comments ?? []).filter(c => !c.parent_id))
const openCount = computed(() => roots.value.filter(r => !r.resolved).length)
const repliesOf = (id: string) => (data.value?.comments ?? []).filter(c => c.parent_id === id)
const canComment = computed(() => !!data.value && data.value.role !== 'view')
const needsEmail = computed(() => !!data.value && data.value.role === 'comment' && !data.value.email)
const isLive = computed(() => !!data.value && data.value.artifact.version === data.value.artifact.live)
const selected = computed(() => roots.value.find(c => c.id === selectedId.value))

// ---- modes: View, Edit, Review ------------------------------------------------------------------
// Review is comment mode with the comments panel open; leaving it puts the panel back the way it was.
const mode = computed<ViewerMode>(() => (editMode.value ? 'edit' : commentMode.value ? 'review' : 'view'))
// Whoever can open the page can look at Review (outlines, existing threads); writing needs canReview.
const canReview = computed(() => canComment.value || needsEmail.value)
const canInspect = computed(() => !!data.value)
const editBlocked = computed(() => !isLive.value || presenting.value)
function modeAllowed(m: ViewerMode) { return m === 'view' || (m === 'edit' ? isOwner.value && !editBlocked.value : canInspect.value) }
let panelBeforeReview: boolean | null = null
/** A phone-sized viewer shows the comments as a full-screen sheet, so Review must not open it over the page. */
const compactViewer = () => import.meta.client && window.innerWidth <= 640
watch(commentMode, (on) => {
  if (on) { panelBeforeReview = sidebarOpen.value; if (!compactViewer()) sidebarOpen.value = true }
  else if (panelBeforeReview !== null) { sidebarOpen.value = panelBeforeReview; panelBeforeReview = null }
})
async function setMode(m: ViewerMode) {
  if (m === mode.value || !modeAllowed(m)) return
  if (m === 'edit') return toggleEdit() // turns comment mode off itself
  if (editMode.value) await stopEdit()
  if (m === 'review') { if (pageLoading.value) return; commentMode.value = true; return }
  commentMode.value = false
  blockedHover.value = false
  closePopover()
}
/** The page is still loading: Review waits until there is something to point at. */
const pageLoading = computed(() => !data.value || !!canvasRef.value?.loading)
/** C switches Review on and off. */
function toggleReview() {
  if (editMode.value || presenting.value || compare.value) return
  void setMode(mode.value === 'review' ? 'view' : 'review')
}
/** The pointer is over something that cannot be picked (a nested page, a drawing surface). */
const blockedHover = ref(false)
/** The line over the page in Review: what to do, or why a click will not do it. */
const hintText = computed(() => {
  if (noAccess.value) return 'Ask the owner for comment access'
  if (pageLoading.value) return 'Loading page…'
  if (blockedHover.value) return 'Can’t select inside this element. Comment on the whole block instead.'
  return canReview.value ? 'Click anything on the page to comment on it' : 'Read-only: you can look at comments, not add them'
})

// ---- board scoping: which board "This board" and a new panel comment refer to -------------------
const boardTitles = computed<Record<string, string>>(() => (hasBoards.value ? Object.fromEntries(Object.entries(effectiveCanvas.value?.boards ?? {}).map(([p, b]: [string, any]) => [p, b?.title || p])) : {}))
const threadScope = ref<'all' | 'board'>('all')
const scoped = computed(() => Object.keys(boardTitles.value).length > 1)
/** The board last pointed at: picked on the canvas, commented on, or the board of the thread opened last. */
const lastBoard = ref<string | null>(null)
watch(() => canvasRef.value?.selectedBoardPath, (p) => { if (p) lastBoard.value = p })
const reviewBoard = computed(() => {
  const c = canvasRef.value
  if (!hasBoards.value) return c?.firstBoard ?? null
  const p = c?.focusBoard ?? draft.value?.board ?? lastBoard.value
  return p && p in boardTitles.value ? p : c?.firstBoard ?? null
})
// ---- screen size: per board, kept while switching between boards ----------------------------------
const sizeByBoard = reactive<Record<string, SizeKey>>({})
const sizeBoard = computed(() => reviewBoard.value ?? 'index.html')
const currentSize = computed<SizeKey>(() => sizeByBoard[sizeBoard.value] ?? DEFAULT_SIZE)
/** The size switch works on a board shown in View or Review; not while editing or presenting. */
const sizeEnabled = computed(() => !editMode.value && !presenting.value)
const sizeStorageKey = computed(() => (data.value ? `hub_sizes_${data.value.artifact.id}` : ''))
watch(sizeStorageKey, (key) => {
  if (!key) return
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>
    for (const [p, v] of Object.entries(saved)) if (isSizeKey(v) && !(p in sizeByBoard)) sizeByBoard[p] = v
  } catch {}
}, { immediate: true })
watch(sizeByBoard, () => { if (sizeStorageKey.value) try { localStorage.setItem(sizeStorageKey.value, JSON.stringify(sizeByBoard)) } catch {} }, { deep: true })
function setSize(key: SizeKey) {
  if (!sizeEnabled.value) return
  // On a wall of boards a size has nothing to apply to until a board is open: open the one in use.
  if (key !== DEFAULT_SIZE && hasBoards.value && !canvasRef.value?.focusBoard) canvasRef.value?.enterFocus(sizeBoard.value)
  sizeByBoard[sizeBoard.value] = key
}
/** "70 %" beside the viewport button, and the note when the page is shown smaller than its preset (narrow board, small window). */
const sizeLabel = computed(() => {
  const f = canvasRef.value?.frameInfo
  return f ? zoomLabel(f.k) : ''
})
const sizeNote = computed(() => {
  const f = canvasRef.value?.frameInfo
  return f ? (f.narrow ? narrowNote(f.w) : f.note) : ''
})
const sizeHint = computed(() => (hasBoards.value && !canvasRef.value?.focusBoard && currentSize.value !== DEFAULT_SIZE ? 'Open the board to see it at this size' : ''))

// ---- version compare: the earlier version next to the chosen one -----------------------------------
const compare = ref<{ from: number, to: number } | null>(null)
const compareNotice = ref('')
/** The question is open while `makeLiveAsk` is set; the version stays for the answer, which arrives as the dialog closes. */
const makeLiveAsk = ref<number | null>(null)
const makeLiveVersion = ref(0)
let makeLiveOpener: Element | null = null
watch(makeLiveAsk, (v) => { if (v !== null) makeLiveOpener = document.activeElement })
/** The version before the one on screen, for "Compare with previous". */
const previousVersion = computed(() => {
  const at = data.value?.artifact.version ?? 0
  return Math.max(0, ...(data.value?.versions ?? []).map(v => v.version).filter(v => v < at)) || null
})
/** The element a thread is about, outlined in the newer page while comparing from its card. */
const compareFocus = ref<{ selector: string, text: string } | null>(null)
/** What the compare view was opened from, and the thread whose card did it (its popover closes underneath). */
let compareOpener: { el: Element | null, thread: string | null } = { el: null, thread: null }
function closeCompare() {
  compare.value = null
  const { el, thread } = compareOpener
  void returnFocus([() => el, ...(thread ? [pinOf(thread), rowOf(thread)] : []), find('[data-compare-btn]'), find('[aria-label="Version"]')])
}
function startCompare(to?: number, from?: number, focus?: Anchor | null) {
  compareFocus.value = focus ? { selector: focus.selector, text: focus.text } : null
  const d = data.value
  if (!d) return
  const target = to ?? d.artifact.version
  const before = from ?? Math.max(0, ...d.versions.map(v => v.version).filter(v => v < target))
  if (!before) return
  compareOpener = { el: document.activeElement, thread: selectedId.value }
  closePopover()
  compareNotice.value = ''
  compare.value = { from: before, to: target }
}
function comparePair(to: number) {
  const before = Math.max(0, ...(data.value?.versions ?? []).map(v => v.version).filter(v => v < to))
  if (before) compare.value = { from: before, to }
  compareNotice.value = ''
}
async function makeLive() {
  const v = makeLiveVersion.value
  const d = data.value
  if (!v || !d) return
  try {
    const r = await $fetch<{ version: number }>(`/api/artifacts/${d.artifact.id}/make-live`, { method: 'POST', body: { version: v, baseVersion: d.artifact.live } })
    compareNotice.value = `v${v} is live as v${r.version}`
    void invalidate('artifacts', 'dashboard')
    if (!compare.value) pinnedVersion.value = null // out of the old version, onto the new live one
    await load()
  } catch (e: any) { compareNotice.value = errText(e, 'Could not make this version live') }
  // The button that asked is gone or reads "Live" now.
  void returnFocus([() => makeLiveOpener, find('[data-compare] [data-act="close-compare"]'), find('[aria-label="Version"]')])
}

/** Open threads per board, for the count next to each board title on the canvas. */
const openByBoard = computed(() => {
  const m: Record<string, number> = {}
  for (const r of roots.value) if (!r.resolved && r.board) m[r.board] = (m[r.board] ?? 0) + 1
  return m
})
provide('openThreadsByBoard', openByBoard)

/** A plain page and a fill board are laid out as wide as the window; any other board keeps its own width. */
const fillsWindow = (board: string) => !hasBoards.value || effectiveCanvas.value?.boards?.[board]?.expand === 'fill'
const windowSize = () => commentSize(DEFAULT_SIZE, window.innerWidth, window.matchMedia('(pointer: coarse)').matches)
/** What a comment on `board` is saved with: the chosen size, or what the window is when the page just follows it. */
function sizeFor(board: string): SizeKey {
  const chosen = sizeByBoard[board] ?? DEFAULT_SIZE
  // A fill board on the wall (not opened) is laid out at its own width, not at the window's.
  const following = fillsWindow(board) && (!hasBoards.value || canvasRef.value?.focusBoard === board)
  return following ? commentSize(chosen, window.innerWidth, window.matchMedia('(pointer: coarse)').matches) : chosen
}

/** A comment from the panel's composer: on the active board as a whole, not on one element. */
async function commentOnBoard(body: string) {
  const field = fieldInUse()
  busy.value = true
  formError.value = ''
  try {
    const board = reviewBoard.value
    await post('comments', { body, ...(board ? { board } : {}), version: data.value!.artifact.version, size: sizeFor(board ?? 'index.html') })
    await load()
  } catch (e: any) { formError.value = e?.statusMessage ?? 'Could not post' } finally { busy.value = false }
  void returnFocus([field])
}

// Without write access Review still outlines elements; a click says who to ask instead of opening a composer.
const noAccess = ref(false)
let noAccessTimer: ReturnType<typeof setTimeout> | undefined
function showNoAccess() {
  noAccess.value = true
  clearTimeout(noAccessTimer)
  noAccessTimer = setTimeout(() => (noAccess.value = false), 4000)
}
onBeforeUnmount(() => clearTimeout(noAccessTimer))

/** The thread under the pointer, in the panel or on a pin: both light up together. */
const hoverId = ref<string | null>(null)

// ---- focus: back to where it came from once a popover, a button or a view goes away ---------------------
/** The control a popover was opened from (a pin, a panel row). A click in the page itself leaves none. */
let opener: HTMLElement | null = null
function rememberOpener() {
  const el = document.activeElement
  opener = el instanceof HTMLElement && !focusLost(el) && !el.closest('.popover') ? el : null
}
const find = (selector: string): FocusTarget => () => document.querySelector(selector)
const pinOf = (id: string) => find(`[data-pin="${CSS.escape(id)}"]`)
const draftPinOf = (id: string) => find(`[data-draft="${CSS.escape(id)}"]`)
const rowOf = (id: string) => find(`[data-thread="${CSS.escape(id)}"] button`)
/** Where the focus goes when nothing more precise is left. */
const reviewButton = find('.modes [aria-label="Review"]')

const newDraftId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** The marker being edited stays when it has something to send (it waits in the panel) and goes when it is empty. */
function parkActiveDraft() {
  const d = draft.value
  if (!d) return
  if (isSendable(d)) { if (d.status === 'editing') d.status = 'saved' }
  else drafts.value = drafts.value.filter(x => x.id !== d.id)
  activeDraftId.value = null
}

function onTarget(t: { board: string, anchor: Anchor }) {
  if (!canReview.value) return showNoAccess()
  if (pageLoading.value || !data.value) return
  rememberOpener()
  parkActiveDraft()
  const d: DraftItem = { id: newDraftId(), board: t.board, anchor: t.anchor, body: '', files: [], size: sizeFor(t.board), version: data.value.artifact.version, status: 'editing', error: '' }
  drafts.value = [...drafts.value, d]
  activeDraftId.value = d.id
  lastBoard.value = t.board
  selectedId.value = null
  formError.value = ''
  outcome.value = null
}

function selectDraft(id: string) {
  if (activeDraftId.value === id) return
  parkActiveDraft()
  const d = drafts.value.find(x => x.id === id)
  if (!d) return
  rememberOpener()
  if (d.status === 'saved') d.status = 'editing'
  activeDraftId.value = id
  selectedId.value = null
  lastBoard.value = d.board
  if (!sidebarOpen.value && !commentMode.value) void setMode('review')
}
function removeDraft(id: string) {
  drafts.value = drafts.value.filter(d => d.id !== id)
  if (activeDraftId.value === id) activeDraftId.value = null
  if (!drafts.value.length) outcome.value = null
}
function onDraftChange(body: string, files: Attachment[]) {
  const d = draft.value
  if (!d) return
  d.body = body; d.files = files
  if (d.status === 'failed') { d.status = 'editing'; d.error = '' } // editing again clears the error of the last try
}

async function post(path: string, body?: unknown) {
  const r = await $fetch(`/api/view/${props.refId}/${path}`, { method: 'POST', body })
  // The signed-in lists and the nav badge cache comment counts: mark them stale (they revalidate on their next visit).
  if (path.startsWith('comments')) void invalidate('comments', 'comment-count', 'dashboard', 'artifacts')
  return r
}

const postDraft = (d: DraftItem) => post('comments', { body: d.body.trim(), attachmentIds: d.files.map(f => f.id), board: d.board, anchor: d.anchor, version: d.version, size: d.size })

// ---- offline: drafts stay on this device and go out when the connection is back --------------------------------
const online = ref(true)
onMounted(() => {
  online.value = navigator.onLine
  const up = () => { online.value = true; if (canReview.value && sendable(drafts.value).length) void sendDrafts() }
  const down = () => { online.value = false }
  window.addEventListener('online', up); window.addEventListener('offline', down)
  onBeforeUnmount(() => { window.removeEventListener('online', up); window.removeEventListener('offline', down) })
})
const storeKey = computed(() => (data.value ? draftsKey(data.value.artifact.id) : ''))
watch(storeKey, (key) => {
  if (!key || drafts.value.length) return
  try {
    const saved = parseDrafts<DraftItem>(localStorage.getItem(key), d => typeof d.board === 'string' && isSizeKey(d.size) && typeof d.version === 'number' && !!d.anchor && typeof (d.anchor as any).tag === 'string' && typeof (d.anchor as any).click?.x === 'number')
    if (saved.length) drafts.value = saved
  } catch {}
}, { immediate: true })
watch(drafts, () => { if (storeKey.value) try { localStorage.setItem(storeKey.value, serializeDrafts(drafts.value)) } catch {} }, { deep: true })

/** The composer's own send: this one marker, now (or, offline, once the connection is back). */
async function submitDraft(body?: string, attachmentIds?: string[]) {
  const d = draft.value
  if (!d || d.status === 'sending') return
  void body; void attachmentIds // the text and files are already on the draft (onDraftChange)
  if (!online.value) { d.status = 'saved'; activeDraftId.value = null; return returnFocus([draftPinOf(d.id), reviewButton]) }
  d.status = 'sending'; d.error = ''
  try {
    const sent = await postDraft(d) as { id: string }
    removeDraft(d.id)
    await load()
    void returnFocus([pinOf(sent.id), rowOf(sent.id), reviewButton], 1500)
  } catch (e: any) {
    d.status = 'failed'; d.error = errText(e, 'Could not post')
    void returnFocus([find('.popover textarea')])
  }
}

let sendingAll = false
/**
 * "Send N": every draft with something to send, one after the other. Drafts that fail stay, marked, for a retry.
 * `fromButton`: the reviewer pressed the button (a send on reconnect leaves the focus alone).
 */
async function sendDrafts(fromButton = false) {
  if (sendingAll || !online.value) return
  const todo = sendable(drafts.value)
  if (!todo.length) return
  sendingAll = true
  outcome.value = null
  formError.value = ''
  let last = ''
  try {
    const r = await sendAll(todo, d => postDraft(d).then((sent) => { last = (sent as { id: string }).id }).catch((e) => { throw new Error(errText(e, 'Could not post')) }), (d) => { d.status = 'sending'; d.error = '' })
    for (const f of r.failed) { const d = drafts.value.find(x => x.id === f.id); if (d) { d.status = 'failed'; d.error = f.error } }
    drafts.value = drafts.value.filter(d => !r.sent.includes(d.id))
    if (activeDraftId.value && !drafts.value.some(d => d.id === activeDraftId.value)) activeDraftId.value = null
    outcome.value = r.failed.length && r.sent.length ? { sent: r.sent.length, failed: r.failed.length } : null
    if (r.sent.length) await load()
    const failed = r.failed[0]?.id
    if (fromButton) void returnFocus([failed ? draftPinOf(failed) : pinOf(last), reviewButton], 1500)
  } finally { sendingAll = false }
}

/** The text field a comment was written in (side panel or popover), to hand the focus back after sending. */
const fieldInUse = () => find(document.activeElement?.closest('aside.side') ? 'aside.side textarea' : '.popover textarea')

async function reply(body: string, attachmentIds: string[] = []) {
  if (!selected.value) return
  const field = fieldInUse()
  busy.value = true
  formError.value = ''
  try {
    await post('comments', { body, attachmentIds, parentId: selected.value.id })
    await load()
  } catch (e: any) { formError.value = e?.statusMessage ?? 'Could not post' } finally { busy.value = false }
  void returnFocus([field]) // the Reply button is disabled while sending
}

async function toggleResolve() {
  const c = selected.value
  if (!c) return
  await post(`comments/${c.id}/resolve`, { resolved: !c.resolved })
  await load()
  void returnFocus([find('.popover [data-act="resolve"]'), pinOf(c.id), reviewButton]) // "Looks good" goes away
}

async function saveEmail(email: string) {
  formError.value = ''
  try {
    await $fetch('/api/identity', { method: 'POST', body: { email } })
    await load()
  } catch (e: any) { formError.value = e?.statusMessage ?? 'Invalid e-mail' }
}

function select(id: string) {
  const same = selectedId.value === id
  if (!same) rememberOpener()
  selectedId.value = same ? null : id
  const b = roots.value.find(c => c.id === id)?.board
  if (!same && b) lastBoard.value = b
  parkActiveDraft()
  formError.value = ''
  const p = canvasRef.value?.pins[id]
  if (p && !same) canvasRef.value?.centerOn(p.x, p.y)
}

function deselect() {
  // A comment being written is only dropped by its Cancel/close button, never by a stray click.
  selectedId.value = null
  formError.value = ''
}

function closePopover() {
  selectedId.value = null
  parkActiveDraft()
  formError.value = ''
}
/** Esc or the close button: a marker being written is thrown away, an open thread is just closed. */
function dismissPopover() {
  const thread = selectedId.value, from = opener
  if (draft.value) removeDraft(draft.value.id)
  closePopover()
  void returnFocus([() => from, ...(thread ? [pinOf(thread), rowOf(thread)] : []), reviewButton])
}

// The popover sits at the marker, in stage coordinates, and follows pan and zoom.
const anchor = computed(() => {
  const c = canvasRef.value
  if (!c) return null
  const w = draft.value ? c.draftPos : selectedId.value ? c.pins[selectedId.value] : null
  if (!w) return null
  return { x: c.view.tx + w.x * c.view.k, y: c.view.ty + w.y * c.view.k }
})
const popoverOpen = computed(() => !!draft.value || !!selected.value)
// Its height, so a tall one (a reply with the before/after card) is moved up instead of running out at the bottom.
const popover = ref<{ $el: HTMLElement }>()
const popoverHeight = ref(0)
const popoverObserver = import.meta.client ? new ResizeObserver(([e]) => { popoverHeight.value = (e!.target as HTMLElement).offsetHeight }) : null
watch(() => popover.value?.$el, (el) => { popoverObserver?.disconnect(); popoverHeight.value = 0; if (el instanceof HTMLElement) popoverObserver?.observe(el) })
onBeforeUnmount(() => popoverObserver?.disconnect())
const popoverStyle = computed(() => {
  const W = 320
  const a = anchor.value
  if (!a) return { right: '12px', top: '12px' } // detached thread: dock top-right
  let left = a.x + 22
  if (left + W > stage.w - 8) left = a.x - 22 - W
  left = Math.max(8, Math.min(left, stage.w - W - 8))
  const top = Math.max(8, Math.min(a.y - 40, stage.h - Math.max(200, popoverHeight.value + 8)))
  return { left: `${left}px`, top: `${top}px` }
})

// ---- right-click inside a page -----------------------------------------------------------------
const pageMenu = ref<(PageMenu & { key: number }) | null>(null)
let pageMenuSeq = 0
function onPageMenu(m: PageMenu) {
  if (m.edit !== editMode.value) return
  pageMenu.value = { ...m, key: ++pageMenuSeq }
}
const pageLayout = computed(() => (!hasBoards.value ? 'page' : canvasRef.value?.focusBoard ? 'focus' : 'wall'))
watch([mode, presenting], () => (pageMenu.value = null))

/** A comment started from a right-click: switch to Review and open the composer on that element (or on the board). */
async function commentAt(board: string, at: Anchor | null) {
  await setMode('review')
  if (!commentMode.value) return
  lastBoard.value = board
  if (at) onTarget({ board, anchor: at })
}

function onPageAction(action: PageAction) {
  const m = pageMenu.value
  if (!m) return
  pageMenu.value = null
  const run: Record<PageAction, () => unknown> = {
    'comment': () => commentAt(m.board, m.anchor),
    'copy-text': () => navigator.clipboard.writeText(m.text).catch(() => {}),
    'toggle-comments': () => (sidebarOpen.value = !sidebarOpen.value),
    'open': () => canvasRef.value?.enterFocus(m.board),
    'back': () => canvasRef.value?.exitFocus(),
    'edit': () => setMode('edit'),
    'present': present,
    'exit-present': endPresent,
    'download': () => exportBoard(m.board),
    'parent': () => panelCmd({ cmd: 'select', id: sel.value?.parentId }),
    'duplicate': () => panelCmd({ cmd: 'duplicate' }),
    'up': () => panelCmd({ cmd: 'move', dir: 'up' }),
    'down': () => panelCmd({ cmd: 'move', dir: 'down' }),
    'group': () => panelCmd({ cmd: 'group' }),
    'ungroup': () => panelCmd({ cmd: 'ungroup' }),
    'copy-html': () => panelCmd({ cmd: 'export-html' }),
    'delete': () => panelCmd({ cmd: 'delete' }),
  }
  void run[action]()
}

// ---- artifact menu (owner) ---------------------------------------------------------------------
const menuOpen = ref(false)
const renaming = ref(false)
const renameValue = ref('')
const renameInput = ref<{ $el: HTMLInputElement }>()
const isOwner = computed(() => data.value?.role === 'owner')
// Reviewing: counts for the bar, and answering. A share link is a guest (asks for a name); a signed-in member is named by the account.
const isGuestLink = computed(() => !isOwner.value && props.refId.length < 30)
const threadTotals = computed(() => threadCounts((data.value?.comments ?? []).map(c => ({ parent_id: c.parent_id ?? null, resolved: c.resolved }))))
const approvalBusy = ref(false)
const approvalError = ref('')
async function answerApproval(status: 'approved' | 'changes', note: string, name: string, version: number) {
  if (!data.value) return
  approvalBusy.value = true; approvalError.value = ''
  try {
    await $fetch(`/api/view/${props.refId}/approval`, { method: 'POST', body: { version, status, note, name } })
    await load()
  } catch (e: any) { approvalError.value = errText(e, 'Could not send your answer'); await load() } finally { approvalBusy.value = false }
}

const icons: Record<string, string> = {
  share: 'M8 10V2M5 5l3-3 3 3M3 9v4h10V9',
  export: 'M8 2v8M5 7l3 3 3-3M3 13h10',
  duplicate: 'M5.5 5.5h7v7h-7zM3.5 10.5v-7h7',
  rename: 'M3 13l.7-3L11 2.7a1.4 1.4 0 012 2L5.7 12 3 13z',
  pin: 'M9.5 2l4.5 4.5-2.2.7-2.6 2.6.4 3.2-1 1L6 10.5 2.5 14 2 13.5 5.5 10 2.3 7.8l1-1 3.2.4 2.6-2.6z',
  refresh: 'M13 8a5 5 0 11-1.6-3.7M13 2.5v3h-3',
  trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5',
  play: 'M5 3l8 5-8 5z',
  check: 'M3 8.5l3.2 3.2L13 4.5',
  comment: 'M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z',
  list: 'M3 4h10M3 8h10M3 12h6',
}

function closeMenu() { menuOpen.value = false; shareOpen.value = false }
// Esc closes an open comment popover first, then leaves comment mode.
function onEscape() {
  if (draft.value || selectedId.value) dismissPopover()
  else if (commentMode.value) void setMode('view')
}
function onDocKey(e: KeyboardEvent) {
  if ((e.target as HTMLElement)?.closest?.('[role="menu"]')) return // an open menu owns the keyboard
  if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && onSizeKey(e.key) && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) e.preventDefault()
  if (compare.value) return // the compare view owns Esc and the arrows; nothing behind it reacts
  if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) toggleReview()
  if (e.key === 'Escape' && commentMode.value && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) onEscape()
  if (e.key === 'Escape') { closeMenu(); if (renaming.value) renaming.value = false; endPresent() }
  if (editMode.value && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) { e.preventDefault(); void undo() }
  // The same shortcuts also work when keyboard focus is in the panel rather than in the board.
  if (editMode.value && sel.value && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable], button')) {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); panelCmd({ cmd: 'delete' }) }
    else if (sel.value.free && e.key.startsWith('Arrow')) {
      e.preventDefault()
      const n = e.shiftKey ? 10 : 1
      panelCmd({ cmd: 'nudge', dx: e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0, dy: e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0 })
    }
  }
  if (editMode.value && sel.value && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !(e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) { e.preventDefault(); panelCmd({ cmd: 'duplicate' }) }
}

/** Ctrl+1..4 picks a screen size. True when the key was one of them and the switch is in use. */
function onSizeKey(digit: string) {
  const p = presetForDigit(digit)
  if (!p || !sizeEnabled.value || !data.value) return false
  setSize(p.key)
  return true
}

/** A thread's chip ("Mobile 390 · v4"): put the viewer back the way the comment was written. */
function applyContext(c: Comment) {
  if (c.board) lastBoard.value = c.board
  // A phone opening a phone comment already shows it that way: no smaller frame inside its own screen.
  const size = c.size && fillsWindow(c.board ?? 'index.html') && c.size === windowSize() ? DEFAULT_SIZE : c.size
  if (size) sizeByBoard[c.board ?? 'index.html'] = size
  if (c.size && c.size !== DEFAULT_SIZE && c.board && hasBoards.value) canvasRef.value?.enterFocus(c.board)
  if (c.version === data.value?.artifact.live) pinnedVersion.value = null
  else if (data.value?.versions.some(v => v.version === c.version)) pinnedVersion.value = c.version
}

function startRename() {
  menuOpen.value = false
  renameValue.value = data.value!.artifact.title
  renaming.value = true
  nextTick(() => { renameInput.value?.$el?.focus(); renameInput.value?.$el?.select() })
}
async function commitRename() {
  const t = renameValue.value.trim()
  renaming.value = false
  if (!t || t === data.value!.artifact.title) return
  await $fetch(`/api/artifacts/${data.value!.artifact.id}`, { method: 'PATCH', body: { title: t } })
  void invalidate('artifacts', 'dashboard', 'comments')
  await load()
}
async function toggleArchive() {
  menuOpen.value = false
  const a = data.value!.artifact
  await $fetch(`/api/artifacts/${a.id}`, { method: 'PATCH', body: { archived: !a.archived } })
  void invalidate('artifacts', 'dashboard')
  await load()
}
async function togglePin() {
  menuOpen.value = false
  await $fetch(`/api/artifacts/${data.value!.artifact.id}`, { method: 'PATCH', body: { pinned: !data.value!.artifact.pinned } })
  void invalidate('artifacts', 'dashboard')
  await load()
}
const { load: loadWorkspaces } = useWorkspaces()
onMounted(loadWorkspaces)
async function moveTo(workspaceId: string) {
  menuOpen.value = false
  await $fetch(`/api/artifacts/${data.value!.artifact.id}`, { method: 'PATCH', body: { workspaceId } })
  await load()
}
async function duplicate() {
  menuOpen.value = false
  const r = await $fetch<{ id: string }>(`/api/artifacts/${data.value!.artifact.id}/duplicate`, { method: 'POST' })
  await navigateTo(`/a/${r.id}`, { external: true })
}
function exportZip() {
  menuOpen.value = false
  const v = pinnedVersion.value ? `?v=${pinnedVersion.value}` : ''
  window.location.href = `/api/artifacts/${data.value!.artifact.id}/export${v}`
}
// ---- image export (owner): the dialog lives in RenderDialog.vue ---------------------------------
const renderOpen = ref(false)
const shareFilesOpen = ref(false)
// Copy or move boards (or the whole canvas, `boards` empty) into another artifact.
const transfer = ref<{ boards: string[], mode: 'copy' | 'move' } | null>(null)
function openTransfer(path?: string, mode: 'copy' | 'move' = 'copy') { menuOpen.value = false; transfer.value = { boards: path ? [path] : [], mode } }
function openShareFiles() { menuOpen.value = false; shareFilesOpen.value = true }
const { list: workspaceList } = useWorkspaces()
const workspace = computed(() => workspaceList.value.find(w => w.id === data.value?.artifact.workspaceId))
const workspaceName = computed(() => workspace.value?.name ?? 'this workspace')
function openRender() { menuOpen.value = false; renderOpen.value = true }
async function refresh() { menuOpen.value = false; await load() }
const deleteOpen = ref(false)
function askRemove() { menuOpen.value = false; deleteOpen.value = true }
async function remove() {
  menuOpen.value = false
  await $fetch(`/api/artifacts/${data.value!.artifact.id}`, { method: 'DELETE' })
  await navigateTo('/', { external: true }) // a full load: every cached list starts clean
}

// ---- sharing (owner) ---------------------------------------------------------------------------
const shareOpen = ref(false)
const shares = ref<{ token: string, role: string, revoked: number, created_at: string }[]>([])
const copied = ref('')
const origin = computed(() => (import.meta.client ? location.origin : ''))
async function loadShares() { shares.value = await $fetch(`/api/artifacts/${data.value!.artifact.id}/shares`) }
function openShare() { menuOpen.value = false; shareOpen.value = true; void loadShares() }
async function createShare(role: 'comment' | 'view') {
  await $fetch(`/api/artifacts/${data.value!.artifact.id}/shares`, { method: 'POST', body: { role } })
  shares.value = await $fetch(`/api/artifacts/${data.value!.artifact.id}/shares`)
}
async function revoke(token: string) {
  await $fetch(`/api/artifacts/${data.value!.artifact.id}/shares/${token}`, { method: 'DELETE' })
  shares.value = await $fetch(`/api/artifacts/${data.value!.artifact.id}/shares`)
}
async function copy(token: string) {
  await navigator.clipboard.writeText(`${origin.value}/s/${token}`)
  copied.value = token
  setTimeout(() => (copied.value = ''), 1500)
}

// ---- present: the canvas takes the whole app window (header and sidebar hide); no browser fullscreen ------
async function present() {
  if (editMode.value) await stopEdit()
  commentMode.value = false
  closePopover()
  presenting.value = true
  nextTick(() => {
    canvasRef.value?.startPresent() // canvas artifacts: first board, stepping through `order`
    canvasRef.value?.navKeys(true) // let Esc/arrows reach us from inside the page
  })
}
function endPresent() {
  if (!presenting.value) return
  presenting.value = false
  canvasRef.value?.exitFocus()
  canvasRef.value?.navKeys(false)
}
function onFocusChange(path: string | null) {
  if (path === null && presenting.value) endPresent()
  sel.value = null // the selection belonged to the board we just left
  pageMenu.value = null
  if (path === null) canvasSel.value = []
}

useHead(() => ({ title: data.value ? `${data.value.artifact.title} · Artifact Hub` : 'Artifact Hub' }))
</script>

<template>
  <div v-if="error" class="center">
    <Card class="w-full max-w-sm">
      <CardHeader>
        <CardTitle as="h1">{{ error.status === 404 ? 'Not available' : error.status === 410 ? 'Link expired' : 'Could not open this' }}</CardTitle>
        <CardDescription v-if="error.status === 410" data-expired>{{ expiredNotice(error.sharedBy) }}</CardDescription>
        <CardDescription v-else>{{ error.status === 404 ? 'No artifact is served at this address. A share link may have been revoked, or the artifact deleted.' : error.message }}</CardDescription>
      </CardHeader>
      <CardContent v-if="error.status === 404" class="grid gap-2">
        <p class="text-sm text-muted-foreground">Owner? Sign in to open it from your library.</p>
        <Button as-child variant="outline"><NuxtLink to="/">Go to sign-in</NuxtLink></Button>
      </CardContent>
    </Card>
  </div>

  <div v-else-if="data" ref="shellRef" class="shell" :class="{ closed: !sidebarOpen && !editMode, presenting, editing: editMode, focused: !presenting }">
    <header v-show="!presenting" class="bar">
      <div class="pill">
        <Button v-if="isOwner" as-child variant="ghost" size="icon-sm"><NuxtLink :to="backToWorkspace ? `/artifacts?workspace=${data.artifact.workspaceId}` : '/artifacts'" :aria-label="backToWorkspace ? 'Back to the workspace' : 'All artifacts'"><ArrowLeft /></NuxtLink></Button>
        <Button v-if="isOwner && workspace" as-child variant="ghost" size="sm" class="max-w-[20vw] gap-1.5 text-muted-foreground">
          <NuxtLink :to="`/artifacts?workspace=${workspace.id}`" :aria-label="`Workspace overview: ${workspace.name}`" :title="`Workspace overview: ${workspace.name}`">
            <WorkspaceDot :color="workspace.color" /><span class="hide-sm truncate">{{ workspace.name }}</span>
          </NuxtLink>
        </Button>

        <Input
          v-if="renaming"
          ref="renameInput"
          v-model="renameValue"
          class="h-8 w-[min(320px,40vw)] font-semibold"
          aria-label="Artifact name"
          @keydown.enter="commitRename"
          @keydown.esc.stop="renaming = false"
          @blur="commitRename"
        />
        <DropdownMenu v-else-if="isOwner" v-model:open="menuOpen">
          <DropdownMenuTrigger as-child>
            <Button variant="ghost" size="sm" class="max-w-[40vw] gap-1.5 font-semibold">
              <span class="truncate">{{ data.artifact.title }}</span>
              <ChevronDown class="text-muted-foreground" />
              <Pin v-if="data.artifact.pinned" class="size-3" aria-label="Pinned" />
              <Badge v-if="data.artifact.archived" variant="secondary">Archived</Badge>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" class="w-64">
            <DropdownMenuLabel class="text-xs font-normal text-muted-foreground">Owned by you<br>Updated {{ ago(data.artifact.updatedAt) }} · v{{ data.artifact.live }}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem @select="openRender"><ImageIcon />Export as image…</DropdownMenuItem>
            <DropdownMenuItem @select="exportZip"><Download />Export as .zip</DropdownMenuItem>
            <template v-if="!isLibrary">
              <DropdownMenuItem @select="duplicate"><Copy />Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="startRename"><Pencil />Rename</DropdownMenuItem>
              <DropdownMenuItem @select="togglePin"><Pin />{{ data.artifact.pinned ? 'Unpin' : 'Pin to top' }}</DropdownMenuItem>
              <DropdownMenuItem @select="toggleArchive"><ArchiveRestore v-if="data.artifact.archived" /><Archive v-else />{{ data.artifact.archived ? 'Unarchive' : 'Archive' }}</DropdownMenuItem>
              <WorkspaceMoveMenu :current="data.artifact.workspaceId" @move="moveTo" />
              <DropdownMenuItem @select="openShareFiles"><Library />Share files with workspace…</DropdownMenuItem>
            </template>
            <DropdownMenuItem v-if="hasBoards" @select="openTransfer()"><ArrowRightLeft />Copy or move canvas…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem @select="refresh"><RefreshCw />Refresh</DropdownMenuItem>
            <template v-if="!isLibrary">
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" @select="askRemove"><Trash2 />Delete artifact</DropdownMenuItem>
            </template>
          </DropdownMenuContent>
        </DropdownMenu>
        <h1 v-else class="px-2 text-sm font-semibold">{{ data.artifact.title }}</h1>

        <Select v-model="versionKey">
          <SelectTrigger size="sm" class="w-auto gap-2" aria-label="Version"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="live">v{{ data.artifact.live }} · Live</SelectItem>
            <SelectItem v-for="v in data.versions" :key="v.version" :value="String(v.version)">v{{ v.version }}{{ v.label ? ` · ${v.label}` : '' }}</SelectItem>
            <SelectSeparator />
            <SelectItem :value="COMPARE" :disabled="!previousVersion" data-compare-item>Compare<span v-if="!previousVersion" class="ml-2 text-xs text-muted-foreground">Needs a second version</span></SelectItem>
          </SelectContent>
        </Select>
        <!-- aria-disabled, not disabled: a disabled button gets no tooltip, and the tooltip is what says why. -->
        <IconBtn :label="previousVersion ? 'Compare with previous version' : 'Needs a second version'" :aria-disabled="!previousVersion" :class="{ 'opacity-50': !previousVersion }" data-compare-btn @click="previousVersion && startCompare()"><Columns2 /></IconBtn>
        <span v-if="!isLive" class="hide-sm text-xs text-muted-foreground">Viewing an older version</span>
      </div>
      <ApprovalBar
        v-if="data.approval && (!isOwner || data.approval.status !== 'waiting')"
        :approval="data.approval" :version="data.artifact.version" :is-live="isLive" :open="threadTotals.open" :done="threadTotals.done"
        :shared-by="data.sharedBy ?? null" :can-answer="!isOwner && isLive" :guest="isGuestLink" :link="isGuestLink" :busy="approvalBusy" :error="approvalError"
        @answer="answerApproval"
      />
      <div class="pill">
        <template v-if="sizeEnabled">
          <ViewportMenu :model-value="currentSize" :zoom="sizeLabel" @update:model-value="setSize" />
          <span v-if="sizeNote" class="hide-sm whitespace-nowrap pr-2 text-xs text-muted-foreground" role="status" data-size-note>{{ sizeNote }}</span>
          <span v-else-if="sizeHint" class="hide-sm whitespace-nowrap px-2 text-xs text-muted-foreground" role="status">{{ sizeHint }}</span>
        </template>
        <ReviewModeSwitch
          :mode="mode" :can-edit="isOwner" :edit-disabled="editBlocked" :can-review="canInspect" :review-loading="pageLoading"
          :edit-title="isLive ? 'Edit this board visually' : 'Switch to the live version to edit'" @update:mode="setMode"
        />
        <IconBtn label="Present" class="hide-sm" :disabled="editMode" @click="present"><Play /></IconBtn>
        <Popover v-if="isOwner" :open="shareOpen" @update:open="(o: boolean) => { shareOpen = o; if (o) loadShares() }">
          <!-- The anchor sits outside the Tooltip: a PopoverTrigger nested in a Tooltip registers with the
               tooltip's positioner, the popover then has no anchor and opens off-screen. -->
          <PopoverAnchor as-child>
            <span class="inline-flex">
              <Tooltip><TooltipTrigger as-child><PopoverTrigger as-child><Button variant="ghost" size="icon-sm" aria-label="Share"><Share2 /></Button></PopoverTrigger></TooltipTrigger><TooltipContent side="bottom">Share</TooltipContent></Tooltip>
            </span>
          </PopoverAnchor>
          <PopoverContent align="end" class="w-[360px] max-w-[90vw] space-y-3">
            <div class="flex flex-wrap gap-2">
              <Button size="sm" @click="createShare('comment')">New comment link</Button>
              <Button size="sm" variant="outline" @click="createShare('view')">New view link</Button>
            </div>
            <ul class="grid gap-2">
              <li v-for="s in shares.filter(s => !s.revoked)" :key="s.token" class="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{{ s.role }}</Badge>
                <code class="text-xs text-muted-foreground">…{{ s.token.slice(-6) }}</code>
                <span class="grow" />
                <Button size="xs" variant="outline" @click="copy(s.token)">{{ copied === s.token ? 'Copied' : 'Copy link' }}</Button>
                <Button size="xs" variant="outline" @click="revoke(s.token)">Revoke</Button>
              </li>
              <li v-if="!shares.some(s => !s.revoked)" class="text-sm text-muted-foreground">No active links. Artifacts are private until you create one.</li>
            </ul>
          </PopoverContent>
        </Popover>
        <IconBtn v-if="!sidebarOpen && !editMode" :label="`Comments (${openCount} open)`" :active="false" @click="sidebarOpen = true">
          <PanelRight />
          <Badge v-if="openCount" class="absolute -right-1 -top-1 h-[18px] min-w-[18px] justify-center rounded-full px-1 text-[11px] tabular-nums">{{ openCount }}</Badge>
        </IconBtn>
      </div>
    </header>

    <main ref="stageRef" class="stage" :aria-busy="pageLoading">
      <div v-if="!online" class="offline" role="status" data-offline><strong>You’re offline</strong><span>Drafts are saved on this device and sent when you’re back.</span></div>
      <div class="stage-body" :inert="!!compare" :aria-hidden="compare ? 'true' : undefined">
      <Canvas
        ref="canvasRef"
        :data="data"
        :canvas="effectiveCanvas"
        :comment-mode="commentMode"
        :can-review="canReview"
        :edit-mode="editMode"
        :tool="tool"
        :tool-lock="toolLock"
        :presenting="presenting"
        :drag-mode="dragMode"
        :sizes="sizeByBoard"
        :selected-id="selectedId"
        :hover-id="hoverId"
        :drafts="drafts"
        :active-draft-id="activeDraftId"
        :rpc="rpc"
        :hello="hello"
        @target="onTarget"
        @select-draft="selectDraft"
        @remove-draft="removeDraft"
        @review-key="toggleReview"
        @blocked="(on: boolean) => (blockedHover = on)"
        @select="select"
        @hover="(id: string | null) => (hoverId = id)"
        @deselect="deselect"
        @escape="onEscape"
        @focus-change="onFocusChange"
        @edit-select="onEditSelect"
        @edit-op="onEditOp"
        @edit-note="onEditNote"
        @edit-undo="undo"
        @edit-tree="onEditTree"
        @edit-tweaks="onEditTweaks"
        @edit-export="onEditExport"
        @edit-reload="(b: string) => resync([b])"
        @canvas-ops="onCanvasOps"
        @canvas-select="(s) => (canvasSel = s)"
        @tool="(t) => (tool = t)"
        @tool-lock="(l) => (toolLock = l)"
        @palette="paletteOpen = true"
        @play="playBoard"
        @present="present"
        @open-tweaks="onOpenTweaks"
        @export-board="exportBoard"
        @transfer-board="openTransfer"
        @page-menu="onPageMenu"
        @comment-at="commentAt"
        @size-key="onSizeKey"
        @pins-changed="(s) => Object.assign(located, s)"
      />
      <CanvasToolbar v-if="editMode && hasBoards && !canvasRef?.focusBoard && !presenting" v-model:tool="tool" :tool-lock="toolLock" @tool-lock="(l) => (toolLock = l)" />
      <Button v-if="presenting && !data.canvas?.boards" class="exit-present" variant="secondary" size="icon-sm" aria-label="Exit presentation (Esc)" title="Exit (Esc)" @click="endPresent"><X /></Button>
      <div v-if="commentMode && !draft && !presenting && !compare" class="hint" :class="{ denied: noAccess || blockedHover }" role="status" data-hint>{{ hintText }}</div>
      <div v-if="data.versions.length > 1 && !presenting && !editMode && !compare" class="vbar-wrap">
        <p v-if="compareNotice" class="vnote" role="status" data-version-notice>{{ compareNotice }}</p>
        <VersionBar :versions="data.versions.map(v => v.version)" :current="data.artifact.version" :live="data.artifact.live" :can-write="isOwner" @step="(v: number) => { compareNotice = ''; pinnedVersion = v === data!.artifact.live ? null : v }" @make-live="(v: number) => { makeLiveVersion = v; makeLiveAsk = v }" />
      </div>
      <div v-if="drafts.length && !sidebarOpen && !draft && !presenting && !editMode && !compare && canReview" class="draftbar" data-draftbar>
        <span>{{ drafts.length === 1 ? '1 draft' : `${drafts.length} drafts` }}</span>
        <Button size="sm" :disabled="!online || !sendable(drafts).length" @click="sendDrafts(true)">{{ sendLabel(sendable(drafts).length) }}</Button>
      </div>

      <ThreadPopover
        v-if="popoverOpen && !presenting && !editMode && !compare"
        ref="popover"
        :key="draft ? `draft-${draft.id}` : selectedId!"
        class="popover"
        :ref-id="refId"
        :style="popoverStyle"
        :mode="draft ? 'draft' : 'thread'"
        :target="draft ? { tag: draft.anchor.tag, text: draft.anchor.text } : undefined"
        :thread="selected"
        :board-name="boardTitles[(draft ? draft.board : selected?.board) ?? ''] ?? ''"
        :replies="selected ? repliesOf(selected.id) : []"
        :number="selected ? roots.indexOf(selected) + 1 : undefined"
        :version-note="selected && selected.version !== data.artifact.version ? `v${selected.version}` : ''"
        :detached="!!selected?.anchor && located[selected.id] === false"
        :frame-base="data.frameBase"
        :context="draft ? contextChip(draft.size, draft.version) ?? '' : ''"
        :current-version="data.artifact.version"
        :initial-body="draft?.body"
        :initial-files="draft?.files"
        :can-comment="canComment"
        :needs-email="needsEmail"
        :busy="draft ? draft.status === 'sending' : busy"
        :error="draft ? draft.error : formError"
        @draft-change="onDraftChange"
        @submit="submitDraft"
        @reply="reply"
        @resolve="toggleResolve"
        @save-email="saveEmail"
        @context="applyContext"
        @compare="(from: number, to: number) => startCompare(to, from, selected?.anchor)"
        @close="dismissPopover"
      />
      </div>
      <CompareView
        v-if="compare"
        :ref-id="refId" :data="data" :board="reviewBoard ?? 'index.html'" :from="compare.from" :to="compare.to" :size="currentSize"
        :can-write="isOwner" :notice="compareNotice" :focus="compareFocus"
        @close="closeCompare" @pair="comparePair" @make-live="(v: number) => { makeLiveVersion = v; makeLiveAsk = v }"
      />
    </main>

    <aside v-show="(sidebarOpen || editMode) && !presenting" class="side" :aria-label="editMode ? 'Editor' : 'All comments'">
      <EditorPanel
        v-if="editMode"
        v-model:tab="panelTab"
        v-model:drag-mode="dragMode"
        :sel="sel"
        :status="editStatus"
        :message="editMessage"
        :note="editNote"
        :can-undo="history.length > 0 || editStatus === 'dirty'"
        :element-level="elementLevel"
        :tree="activeTree"
        :canvas-sel="canvasSel"
        :trees="layerTree"
        :canvas="effectiveCanvas"
        :is-canvas="hasBoards"
        :board-count="Object.keys(effectiveCanvas?.boards ?? {}).length"
        :artifact-id="data.artifact.id"
        :files="textFiles"
        :active-board="activeBoard"
        :tweaks="activeTweaks"
        :code-busy="codeBusy"
        :code-error="codeError"
        :template-busy="templateBusy"
        :template-error="templateError"
        :flush-edits="flush"
        @template-apply="applyTemplate"
        @cmd="panelCmd"
        @add="addElement"
        @drag="startPaletteDrag"
        @undo="undo"
        @done="stopEdit"
        @hover="onLayerHover"
        @pick-note="(id) => canvasRef?.selectNote(id)"
        @pick-board="(p) => canvasRef?.selectBoard(p)"
        @pick-element="pickElement"
        @canvas-op="onCanvasOp"
        @canvas-ops="onCanvasOps"
        @align="(m) => canvasRef?.align(m)"
        @distribute="(a) => canvasRef?.distribute(a)"
        @edit-content="editContent"
        @play="playBoard"
        @tweak="onTweakChange"
        @code-apply="applyCode"
        @export-board="exportBoard"
      />
      <ReviewPanel
        v-else
        v-model:show-resolved="showResolved"
        v-model:scope="threadScope"
        :roots="roots"
        :replies-of="repliesOf"
        :selected-id="selectedId"
        :hover-id="hoverId"
        :located="located"
        :version="data.artifact.version"
        :reviewing="mode === 'review'"
        :board-titles="boardTitles"
        :active-board="reviewBoard"
        :scoped="scoped"
        :composer="mode === 'review' && !draft && canReview"
        :can-comment="canComment"
        :needs-email="needsEmail"
        :busy="busy"
        :error="draft ? '' : formError"
        :drafts="drafts"
        :active-draft-id="activeDraftId"
        :outcome="outcome"
        :offline="!online"
        @send-drafts="sendDrafts(true)"
        @select-draft="selectDraft"
        @remove-draft="removeDraft"
        @start-review="setMode('review')"
        @select="select"
        @hover="(id: string | null) => (hoverId = id)"
        @hide="sidebarOpen = false"
        @comment="commentOnBoard"
        @reply="reply"
        @resolve="toggleResolve"
        @save-email="saveEmail"
        @context="applyContext"
      />
    </aside>
  </div>

  <TransferBoardsDialog
    v-if="data && transfer" :open="true" :artifact-id="data.artifact.id" :boards="transfer.boards" :mode="transfer.mode"
    :titles="Object.fromEntries(Object.entries(data.canvas?.boards ?? {}).map(([p, b]: [string, any]) => [p, b?.title || p]))"
    @update:open="(o: boolean) => { if (!o) transfer = null }" @done="(r: { mode: string }) => { if (r.mode === 'move') void load() }"
  />
  <ShareFilesDialog v-if="data && shareFilesOpen" v-model:open="shareFilesOpen" :artifact-id="data.artifact.id" :workspace-name="workspaceName" :files="textFiles" />
  <RenderDialog v-if="data && renderOpen" v-model:open="renderOpen" :artifact-id="data.artifact.id" :version="data.artifact.version" :boards="Object.entries(data.canvas?.boards ?? {}).map(([path, b]: [string, any]) => ({ path, title: b?.title || path }))" />
  <AlertDialog v-if="data" v-model:open="deleteOpen">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete “{{ data.artifact.title }}”?</AlertDialogTitle>
        <AlertDialogDescription>This permanently removes all versions, comments, share links and stored data. It cannot be undone.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Keep it</AlertDialogCancel>
        <AlertDialogAction class="bg-destructive text-white hover:bg-destructive/90" @click="remove">Delete artifact</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>

  <AlertDialog :open="makeLiveAsk !== null" @update:open="(o: boolean) => { if (!o) makeLiveAsk = null }">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Make v{{ makeLiveVersion }} live?</AlertDialogTitle>
        <AlertDialogDescription>Everyone with the link will see v{{ makeLiveVersion }}. You can switch back anytime.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction @click="makeLive">Make v{{ makeLiveVersion }} live</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>

  <CanvasCommandPalette v-model:open="paletteOpen" :commands="paletteCommands" />

  <PageContextMenu
    v-if="pageMenu" :key="pageMenu.key" :menu="pageMenu" :sel="sel" :layout="pageLayout"
    :can-comment="canReview" :can-edit="isOwner && !editBlocked" :is-owner="isOwner" :presenting="presenting" :comments-open="sidebarOpen"
    @action="onPageAction" @close="pageMenu = null"
  />

  <div v-if="dragGhost" class="ghost" :style="{ left: dragGhost.x + 'px', top: dragGhost.y + 'px' }" aria-hidden="true">{{ dragGhost.label }}</div>

  <div v-else-if="!data && !error" class="center"><span class="muted">Loading…</span></div>
</template>

<style scoped>
.shell { display: grid; grid-template-columns: 1fr 300px; grid-template-rows: 1fr; height: 100%; background: var(--bg); position: relative; }
.shell.closed { grid-template-columns: 1fr 0; }
.shell.editing { grid-template-columns: 1fr 340px; }
.shell.focused { grid-template-rows: auto 1fr; }
.shell.focused .bar { grid-row: 1; margin: 0; padding: 6px 10px; align-self: stretch; min-height: 52px; background: var(--panel); border-bottom: 1px solid var(--border); }
.shell.focused .pill { background: transparent; border: 0; box-shadow: none; padding: 0; }
.shell.focused .stage { grid-row: 2; }
.shell.focused .side { grid-row: 1 / -1; margin: 0; border-radius: 0; border-width: 0 0 0 1px; box-shadow: none; }
.shell.presenting { grid-template-columns: 1fr; grid-template-rows: 1fr; }
.shell.presenting .stage { grid-column: 1; }
.bar { grid-column: 1; grid-row: 1; z-index: 25; align-self: start; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin: 10px 12px 0; min-width: 0; pointer-events: none; }
.bar > .pill:last-child { margin-left: auto; }
.pill { pointer-events: auto; display: flex; align-items: center; gap: 4px; padding: 4px 6px; min-width: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 4px 18px rgb(0 0 0 / .14); }
.stage { grid-column: 1; grid-row: 1; position: relative; min-width: 0; min-height: 0; overflow: hidden; }
.stage-body { position: absolute; inset: 0; }
.ghost { position: fixed; z-index: 1000; pointer-events: none; padding: 6px 12px; border-radius: 8px; background: var(--primary); color: var(--primary-foreground); font: 600 12px/1 system-ui, sans-serif; box-shadow: 0 6px 20px rgb(0 0 0 / .25); }
.exit-present { position: absolute; top: 12px; right: 12px; z-index: 20; opacity: .6; transition: opacity .2s; }
.exit-present:hover, .exit-present:focus-visible { opacity: 1; }
.offline { position: absolute; top: 0; left: 0; right: 0; z-index: 20; display: flex; flex-wrap: wrap; gap: 4px 10px; justify-content: center; padding: 6px 12px; font-size: 13px; background: var(--fg); color: var(--bg); }
.vbar-wrap { position: absolute; left: 12px; bottom: 12px; z-index: 14; display: grid; gap: 6px; justify-items: start; }
.vnote { margin: 0; padding: 4px 10px; border-radius: 999px; background: var(--fg); color: var(--bg); font-size: 12px; }
.draftbar { position: absolute; right: 12px; bottom: 64px; z-index: 14; display: flex; align-items: center; gap: 12px; padding: 6px 6px 6px 14px; background: var(--panel); border: 1px solid var(--line); border-radius: 999px; box-shadow: 0 6px 24px rgb(0 0 0 / .2); font-size: 13px; }
.hint { position: absolute; top: 12px; left: 50%; transform: translateX(-50%); background: var(--fg); color: var(--bg); padding: 6px 12px; border-radius: 999px; font-size: 13px; pointer-events: none; }
.popover { position: absolute; z-index: 15; max-height: calc(100% - 16px); }
.side { grid-column: 2; grid-row: 1; margin: 10px 10px 10px 0; border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 4px 18px rgb(0 0 0 / .14); background: var(--panel); overflow: auto; padding: 10px; display: flex; flex-direction: column; gap: 6px; min-height: 0; }
.small { font-size: 12px; }
@media (max-width: 800px) {
  .shell, .shell.closed { grid-template-columns: 1fr; grid-template-rows: 1fr auto; }
  .shell.presenting { grid-template-rows: 1fr; }
  .shell.focused, .shell.focused.closed { grid-template-rows: auto 1fr auto; }
  .shell.focused .side { grid-column: 1; grid-row: 3; margin: 0; border-width: 1px 0 0; max-height: 40vh; }
  .side { grid-column: 1; grid-row: 2; margin: 0 10px 10px; max-height: 40vh; }
  .hide-sm { display: none; }
  .popover { left: 8px !important; right: 8px !important; top: auto !important; bottom: 8px; width: auto !important; max-height: 70%; }
}
/* Phone-sized viewer: the composer is a sheet from the bottom, the comments panel a full-screen sheet. */
@media (max-width: 640px) {
  .popover { left: 0 !important; right: 0 !important; bottom: 0; border-radius: 14px 14px 0 0; max-height: 80%; }
  .shell .side:not([hidden]) { position: fixed; inset: 0; z-index: 40; max-height: none; margin: 0; border-radius: 0; }
}
</style>

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { fitScale, frameFor, presetOf, type SizeKey } from '#shared/viewport'
import type { ViewData } from '~/types'

// Two versions of one board side by side: the earlier on the left, the chosen one on the right, at the same size and
// scrolling together. Covers the stage; the page behind it (and its markers) is inert while this is open.
const props = defineProps<{
  /** Share token or artifact id, as the viewer API takes it. */
  refId: string
  data: ViewData
  board: string
  from: number
  to: number
  size: SizeKey
  /** May publish ("Make vN live"): owners and editors. */
  canWrite: boolean
  /** Shown after "Make live" went through, e.g. "v3 is live as v6". */
  notice?: string
  /** The element a thread is about: outlined green in the newer page. */
  focus?: { selector: string, text: string } | null
}>()
const emit = defineEmits<{ close: [], pair: [to: number], makeLive: [version: number] }>()

interface Side { version: number, state: 'loading' | 'ready' | 'error', message: string, retryable: boolean, src: string | null, title: string }
const sides = ref<Side[]>([])
const frames = ref<(HTMLIFrameElement | null)[]>([null, null])
const changed = ref<number | null>(null)

const versions = computed(() => props.data.versions.map(v => v.version).sort((a, b) => a - b))
const position = computed(() => versions.value.indexOf(props.to) + 1)
const canPrev = computed(() => versions.value.indexOf(props.to) > 1)
const canNext = computed(() => versions.value.indexOf(props.to) >= 0 && versions.value.indexOf(props.to) < versions.value.length - 1)
const live = computed(() => props.data.artifact.live)
/** The version is live when it is the newest one, or the newest one is a copy of it made by "Make live". */
const isLive = computed(() => props.to === live.value || props.data.versions.find(v => v.version === live.value)?.restored_from === props.to)

const frameBase = (v: number) => props.data.frameBase.replace(/@\d+\/$/, `@${v}/`)
const cache = new Map<number, Promise<ViewData>>()
const fetchVersion = (v: number) => {
  let p = cache.get(v)
  if (!p) { p = $fetch<ViewData>(`/api/view/${props.refId}`, { query: { v } }); cache.set(v, p); p.catch(() => cache.delete(v)) }
  return p
}

const retries = [0, 0]
const timers: ReturnType<typeof setTimeout>[] = []
async function loadSide(i: number, version: number) {
  sides.value[i] = { version, state: 'loading', message: '', retryable: true, src: null, title: '' }
  try {
    const d = await fetchVersion(version)
    if (sides.value[i]?.version !== version) return
    const title = (d.canvas?.boards as Record<string, { title?: string }> | undefined)?.[props.board]?.title || props.board.split('/').pop() || props.board
    if (!d.files.some(f => f.path === props.board)) {
      sides.value[i] = { version, state: 'error', message: `This board does not exist in v${version}.`, retryable: false, src: null, title }
      return
    }
    const path = props.board.split('/').map(encodeURIComponent).join('/')
    sides.value[i] = { version, state: 'loading', message: '', retryable: true, src: `${frameBase(version)}${path}?cmp=${version}&n=${retries[i]}`, title }
  } catch {
    if (sides.value[i]?.version === version) sides.value[i] = { version, state: 'error', message: `Could not load v${version}`, retryable: true, src: null, title: '' }
  }
}
function retry(i: number) { retries[i] = (retries[i] ?? 0) + 1; void loadSide(i, sides.value[i]!.version) }
function onFrameLoad(i: number) {
  clearTimeout(timers[i])
  // Every page we serve announces itself once loaded; one that finished loading without it was an error answer.
  timers[i] = setTimeout(() => { const s = sides.value[i]; if (s && s.state === 'loading' && s.src) sides.value[i] = { ...s, state: 'error', message: `Could not load v${s.version}`, retryable: true } }, 2500)
}

watch(() => [props.from, props.to, props.board] as const, ([from, to]) => {
  sides.value = []
  changed.value = null
  timers.forEach(clearTimeout)
  void loadSide(0, from)
  void loadSide(1, to)
  fetchVersion(to).then((d) => { if (props.to === to) changed.value = d.files.filter(f => f.rev === to).length }, () => {})
}, { immediate: true })

// ---- layout: both frames the same size, laid out in full and scaled to fit their column ----------------------------------------
const area = ref<HTMLElement>()
const box = reactive({ w: 0, h: 0 })
let ro: ResizeObserver | undefined
const GAP = 16, LABEL = 26
const col = computed(() => ({ w: Math.max(0, (box.w - GAP * 3) / 2), h: Math.max(0, box.h - GAP * 2 - LABEL) }))
const frame = computed(() => {
  const p = presetOf(props.size)
  return p.w && p.h ? frameFor(p, { w: p.w, h: p.h, fill: true }, col.value) : { w: Math.floor(col.value.w), h: Math.floor(col.value.h) }
})
const scale = computed(() => fitScale(frame.value, col.value, 0))
const wrapStyle = computed(() => ({ width: `${frame.value.w * scale.value}px`, height: `${frame.value.h * scale.value}px` }))
const frameStyle = computed(() => ({ width: `${frame.value.w}px`, height: `${frame.value.h}px`, transform: `scale(${scale.value})` }))

// ---- messages from the two pages: ready, scroll, keys --------------------------------------------------------------------
const quiet = [0, 0]
function sideOf(src: MessageEventSource | null) { return frames.value.findIndex(f => f?.contentWindow && f.contentWindow === src) }
const post = (i: number, m: unknown) => frames.value[i]?.contentWindow?.postMessage(m, '*')
function onMessage(e: MessageEvent) {
  const d = e.data
  const i = sideOf(e.source)
  if (i < 0 || !d || typeof d.type !== 'string') return
  if (d.type === 'hub:ready') {
    clearTimeout(timers[i])
    const s = sides.value[i]
    if (s) sides.value[i] = { ...s, state: 'ready' }
    post(i, { type: 'hub:compare', enabled: true })
    if (i === 1 && props.focus?.selector) post(1, { type: 'hub:outline', selector: props.focus.selector, text: props.focus.text })
  } else if (d.type === 'hub:scroll') {
    if (Date.now() < quiet[i]!) return // the other page is still settling at the position we just gave it
    quiet[1 - i] = Date.now() + 250
    post(1 - i, { type: 'hub:scroll-to', x: d.x, y: d.y })
  } else if (d.type === 'hub:key') step(d.key)
  else if (d.type === 'hub:rpc') post(i, { type: 'hub:rpc-result', id: d.id, ok: false, error: 'Not available while comparing versions' })
}
function step(key: string) {
  if (key === 'Escape') emit('close')
  else if (key === 'ArrowLeft' && canPrev.value) emit('pair', versions.value[versions.value.indexOf(props.to) - 1]!)
  else if (key === 'ArrowRight' && canNext.value) emit('pair', versions.value[versions.value.indexOf(props.to) + 1]!)
}
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey || !['Escape', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
  if ((e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable], [role="menu"], [role="listbox"]')) return
  if (document.querySelector('[role="alertdialog"]')) return // the "Make live" question owns the keyboard
  e.preventDefault()
  step(e.key)
}
onMounted(() => {
  window.addEventListener('message', onMessage)
  window.addEventListener('keydown', onKey)
  ro = new ResizeObserver(([entry]) => { box.w = entry!.contentRect.width; box.h = entry!.contentRect.height })
  if (area.value) ro.observe(area.value)
})
onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage)
  window.removeEventListener('keydown', onKey)
  ro?.disconnect()
  timers.forEach(clearTimeout)
})

/** "v3 · Laptop · 1440 × 900": which version, at which size (a desktop page: the size it is laid out in). */
const sideLabel = (i: number) => {
  const v = i === 0 ? props.from : props.to
  const p = presetOf(props.size)
  return `v${v} · ${p.label} · ${Math.round(frame.value.w)} × ${Math.round(frame.value.h)}`
}
</script>

<template>
  <div class="compare" role="dialog" aria-label="Compare versions" data-compare>
    <div class="top">
      <div class="pill">
        <Badge variant="secondary">Compare</Badge>
        <Button variant="ghost" size="icon-sm" aria-label="Previous version" :disabled="!canPrev" @click="emit('pair', versions[versions.indexOf(to) - 1]!)"><ChevronLeft /></Button>
        <b class="whitespace-nowrap tabular-nums" data-pair>v{{ from }} vs v{{ to }}<template v-if="isLive"> · Live</template></b>
        <Button variant="ghost" size="icon-sm" aria-label="Next version" :disabled="!canNext" @click="emit('pair', versions[versions.indexOf(to) + 1]!)"><ChevronRight /></Button>
        <span class="hide-sm whitespace-nowrap pr-1 text-xs text-muted-foreground" data-meta>{{ position }} of {{ versions.length }} versions<template v-if="changed !== null"> · {{ changed }} {{ changed === 1 ? 'file' : 'files' }} changed</template></span>
      </div>
      <div class="pill">
        <span v-if="notice" class="hide-sm px-2 text-xs text-muted-foreground" role="status" data-notice>{{ notice }}</span>
        <Button variant="ghost" size="sm" data-act="close-compare" @click="emit('close')">Close<kbd class="ml-1 text-[11px] text-muted-foreground">Esc</kbd></Button>
        <Button v-if="canWrite" size="sm" :disabled="isLive" data-make-live @click="emit('makeLive', to)">{{ isLive ? 'Live' : `Make v${to} live` }}</Button>
      </div>
    </div>
    <div ref="area" class="area">
      <section v-for="(s, i) in [0, 1]" :key="i" class="col" :data-side="i === 0 ? 'before' : 'after'">
        <h2 class="lbl" :class="{ now: i === 1 }" :style="{ width: wrapStyle.width }">{{ sideLabel(i) }}</h2>
        <div class="frame" :class="{ now: i === 1 }" :style="wrapStyle">
          <iframe
            v-if="sides[i]?.src"
            :ref="(el) => { frames[i] = el as HTMLIFrameElement | null }"
            :key="sides[i]!.src!"
            :src="sides[i]!.src!"
            :title="sideLabel(i)"
            :style="frameStyle"
            sandbox="allow-scripts allow-popups allow-forms allow-downloads allow-modals"
            referrerpolicy="no-referrer"
            @load="onFrameLoad(i)"
          />
          <FrameStatus v-if="!sides[i] || sides[i]!.state !== 'ready'" :kind="sides[i]?.state === 'error' ? 'error' : 'loading'" :message="sides[i]?.message" :retryable="sides[i]?.retryable" @retry="retry(i)" />
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.compare { position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; background: var(--canvas-bg); background-image: radial-gradient(var(--canvas-dot) 1px, transparent 1px); background-size: 24px 24px; }
.top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px 0; }
.pill { display: flex; align-items: center; gap: 4px; padding: 4px 6px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 4px 18px rgb(0 0 0 / .14); }
.area { flex: 1; min-height: 0; display: flex; gap: 16px; padding: 16px; justify-content: center; }
.col { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; }
.lbl { max-width: 100%; height: 26px; margin: 0; font-size: 12px; font-weight: 500; color: var(--muted-foreground); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lbl.now { color: var(--primary); }
.frame { position: relative; overflow: hidden; background: #fff; border: 0; border-radius: 6px; box-shadow: 0 0 0 1px var(--line), 0 8px 28px rgb(0 0 0 / .10); flex: none; }
.frame.now { box-shadow: 0 0 0 2px var(--primary), 0 8px 28px rgb(0 0 0 / .10); }
.frame iframe { position: absolute; left: 0; top: 0; border: 0; background: #fff; transform-origin: 0 0; }
@media (max-width: 800px) { .area { flex-direction: column; overflow: auto; } }
</style>

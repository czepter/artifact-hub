<script setup lang="ts">
import type { Comment } from '~/types'
import { Button } from '@/components/ui/button'
import { changeLabel } from '#shared/versionDiff'
import { brief } from '#shared/elementMatch'
import { fetchChanges, locateElement, type Changes, type FoundElement } from '~/utils/elementChange'

// "Changed in v5 · 1 file · +2 −1": shown under a reply by Claude that was written after publishing v5. It shows the
// element the thread is about before and after, and the three things a reviewer does next.
const props = defineProps<{
  refId: string
  /** The viewer's frame base; the version in it is swapped to render each side with its own styles. */
  frameBase: string
  thread: Comment
  /** The version the reply was written against: the one that carries the change. */
  version: number
  /** Whether this viewer may answer (resolve, reply). Compare is always there. */
  canAct: boolean
}>()
const emit = defineEmits<{ compare: [from: number, to: number], looksGood: [], notYet: [] }>()

const state = ref<'loading' | 'ready' | 'failed'>('loading')
const changes = ref<Changes | null>(null)
const found = shallowRef<{ before: FoundElement, after: FoundElement } | null>(null)

async function load() {
  state.value = 'loading'
  try {
    const c = await fetchChanges(props.refId, props.version, props.thread.board)
    changes.value = c
    const a = props.thread.anchor
    const before = a && c.before ? locateElement(c.before, a) : null
    const after = a && c.after ? locateElement(c.after, a) : null
    found.value = before && after ? { before, after } : null
    state.value = 'ready'
  } catch { state.value = 'failed' }
}
onMounted(load)

/** Nothing changed in this version: the reply stays plain text. */
const hidden = computed(() => state.value === 'ready' && !changes.value?.files.length)
const label = computed(() => (changes.value ? changeLabel(props.version, changes.value.files) : `Changed in v${props.version}`))

const dir = computed(() => (props.thread.board?.includes('/') ? props.thread.board.slice(0, props.thread.board.lastIndexOf('/') + 1) : ''))
const baseFor = (v: number) => encodeURI(props.frameBase.replace(/@\d+\/$/, `@${v}/`) + dir.value)
/** The element on its own, in a page head of its version: sandboxed without scripts, so only the markup and styles show. */
function srcdoc(f: FoundElement, v: number) {
  return `<!doctype html><html><head><base href="${baseFor(v)}">${f.head}<style>html{zoom:.6}html,body{margin:0;background:#fff}body{padding:10px;overflow:hidden}</style></head><body>${f.html}</body></html>`
}
const sides = computed(() => (found.value ? [
  { key: 'before', title: `Before · v${props.version - 1}`, v: props.version - 1, el: found.value.before },
  { key: 'after', title: `After · v${props.version}`, v: props.version, el: found.value.after },
] as const : []))
</script>

<template>
  <section v-if="!hidden" class="card" :aria-label="`Changed in v${version}`" :aria-busy="state === 'loading'" data-change-card :data-state="state === 'ready' ? (found ? 'found' : 'gone') : state">
    <p class="label" data-change-label>{{ label }}</p>

    <div v-if="state === 'loading'" class="pair" data-change-loading aria-hidden="true">
      <i class="sk" /><i class="sk" />
    </div>
    <p v-else-if="state === 'failed'" class="gone" role="status" data-change-failed>Could not load what changed.</p>
    <div v-else-if="found" class="pair">
      <figure v-for="s in sides" :key="s.key" :data-side="s.key">
        <figcaption>{{ s.title }}</figcaption>
        <iframe sandbox="" :title="`${s.title}: ${s.el.tag}`" :srcdoc="srcdoc(s.el, s.v)" tabindex="-1" />
        <p class="what"><code>{{ s.el.tag }}</code> {{ s.el.text ? `“${brief(s.el.text, 40)}”` : '' }}</p>
      </figure>
    </div>
    <p v-else-if="thread.anchor" class="gone" data-change-gone>Element changed or removed</p>

    <div class="actions">
      <Button size="xs" variant="outline" data-act="compare" @click="emit('compare', version - 1, version)">Compare</Button>
      <template v-if="canAct && !thread.resolved">
        <Button size="xs" data-act="looks-good" @click="emit('looksGood')">Looks good</Button>
        <Button size="xs" variant="outline" data-act="not-yet" @click="emit('notYet')">Not yet</Button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.card { display: grid; gap: 8px; margin-top: 6px; padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--hover); }
.label { margin: 0; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
figure { margin: 0; display: grid; gap: 4px; min-width: 0; }
figcaption { font-size: 11px; color: var(--muted-foreground); }
iframe { width: 100%; height: 84px; border: 1px solid var(--border); border-radius: var(--radius-md); background: #fff; pointer-events: none; }
.what { margin: 0; font-size: 11px; color: var(--muted-foreground); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.what code { font: inherit; font-weight: 600; color: var(--foreground); }
.gone { margin: 0; font-size: 13px; color: var(--muted-foreground); }
.sk { display: block; height: 84px; border-radius: var(--radius-md); background: var(--hover); animation: pulse 1.4s ease-in-out infinite; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
@keyframes pulse { 50% { opacity: .5; } }
@media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
</style>

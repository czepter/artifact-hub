<script setup lang="ts">
import { PanelRightClose, X } from '@lucide/vue'
import type { Comment, DraftItem } from '~/types'
import { contextChip } from '#shared/viewport'
import { draftHeading, draftNumber, isSendable, partialLabel, retryLabel, sendLabel } from '#shared/drafts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

// The comments panel. In Review it is the review surface: threads scoped to one board or all of them, and a composer
// that replies to the selected thread or starts a new one on the active board. In View it is the plain thread list.
const props = defineProps<{
  roots: Comment[]
  repliesOf: (id: string) => Comment[]
  selectedId: string | null
  /** The thread whose pin or row the pointer is on. */
  hoverId?: string | null
  located: Record<string, boolean>
  version: number
  reviewing: boolean
  /** Board paths to titles; empty for a single page (no board names shown). */
  boardTitles: Record<string, string>
  /** The board "This board" and new comments refer to. */
  activeBoard: string | null
  /** Offer the This board / All boards switch (a canvas with more than one board). */
  scoped: boolean
  composer: boolean
  canComment: boolean
  needsEmail: boolean
  busy: boolean
  error: string
  /** Markers set and not sent yet, in the order they were placed. */
  drafts?: DraftItem[]
  activeDraftId?: string | null
  /** The last "Send N" in which some drafts arrived and some did not. */
  outcome?: { sent: number, failed: number } | null
  /** No connection: drafts are kept on this device and Send waits. */
  offline?: boolean
}>()
const showResolved = defineModel<boolean>('showResolved', { required: true })
const scope = defineModel<'all' | 'board'>('scope', { required: true })
const emit = defineEmits<{ sendDrafts: [], selectDraft: [id: string], removeDraft: [id: string], startReview: [], select: [id: string], hover: [id: string | null], hide: [], comment: [body: string], reply: [body: string], resolve: [], saveEmail: [email: string], context: [comment: Comment] }>()

const nameOf = (path: string | null | undefined) => (path ? props.boardTitles[path] ?? '' : '')
const activeName = computed(() => nameOf(props.activeBoard))
const shown = computed(() => props.roots.filter(c => showResolved.value || !c.resolved))
const onBoard = computed(() => shown.value.filter(c => c.board === props.activeBoard))
const list = computed(() => (props.scoped && scope.value === 'board' ? onBoard.value : shown.value))
const openCount = computed(() => props.roots.filter(r => !r.resolved).length)
const numberOf = (c: Comment) => props.roots.indexOf(c) + 1
const who = (c: Comment) => (c.author_kind === 'model' ? 'Claude' : c.author_email)
/** "Mobile 390 · v4": the size and version the comment was written at. Older comments have none. */
const chipOf = (c: Comment) => contextChip(c.size, c.version)

const draftList = computed(() => props.drafts ?? [])
const sendableCount = computed(() => draftList.value.filter(d => d.status !== 'sending' && isSendable(d)).length)
const failedCount = computed(() => draftList.value.filter(d => d.status === 'failed').length)
const sending = computed(() => draftList.value.some(d => d.status === 'sending'))
const draftNo = (i: number) => draftNumber(props.roots.length, i)
/** After a partial send the button retries only the drafts that failed. */
const sendText = computed(() => (failedCount.value && (props.outcome || failedCount.value === sendableCount.value) ? retryLabel(failedCount.value) : sendLabel(sendableCount.value)))

const selected = computed(() => props.roots.find(c => c.id === props.selectedId) ?? null)
/** The composer replies to the selected thread, else starts a thread on the active board. */
const target = computed(() => {
  const t = selected.value
  if (t) { const b = nameOf(t.board); return { reply: true, label: `Replying to #${numberOf(t)}${b ? ` on ${b}` : ''}`, placeholder: `Reply${b ? ` on ${b}` : ''}…` } }
  const b = activeName.value
  return { reply: false, label: b ? `New comment on ${b}` : 'New comment on this page', placeholder: b ? `Comment on ${b}…` : 'Comment on this page…' }
})

const body = ref('')
const email = ref('')
const failed = ref(false)
function send() {
  const text = body.value.trim()
  if (!text || props.busy) return
  failed.value = false
  if (target.value.reply) emit('reply', text)
  else emit('comment', text)
}
// The text stays in the field until the server has it; a failed send keeps it and offers a retry.
watch(() => props.busy, (now, was) => {
  if (!was || now) return
  if (props.error) failed.value = true
  else { body.value = ''; failed.value = false }
})
const mac = import.meta.client && /Mac|iPhone|iPad/.test(navigator.platform)

// A selected thread (clicked in the list or on its pin) scrolls into view in the panel.
const rootEl = ref<HTMLElement>()
watch(() => props.selectedId, (id) => {
  if (!id) return
  nextTick(() => rootEl.value?.querySelector<HTMLElement>(`[data-thread="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
})
/** No thread at all (not just none on this board or none open): the empty state offers the first step. */
const noThreads = computed(() => !props.roots.length && !draftList.value.length)
const emptyText = computed(() => {
  if (props.scoped && scope.value === 'board' && shown.value.length) return activeName.value ? `No ${showResolved.value ? '' : 'open '}threads on ${activeName.value}.` : 'Select a board to see its threads.'
  if (props.roots.length && !shown.value.length) return 'No open comments.'
  return 'No comments yet.'
})
</script>

<template>
  <div ref="rootEl" class="panel">
    <header class="head">
      <h2 class="text-sm font-semibold">{{ reviewing ? 'Review' : 'Comments' }}</h2>
      <Badge variant="secondary" class="tabular-nums">{{ openCount }} open</Badge>
      <IconBtn class="ml-auto" label="Hide comments" size="icon-xs" @click="emit('hide')"><PanelRightClose /></IconBtn>
    </header>

    <ToggleGroup
      v-if="scoped" type="single" variant="outline" class="w-full" aria-label="Which threads"
      :model-value="scope" @update:model-value="(v) => v && (scope = v as 'all' | 'board')"
    >
      <ToggleGroupItem value="board" size="sm" class="flex-auto whitespace-nowrap px-2" :disabled="!activeBoard" :title="activeName ? `Threads on ${activeName}` : 'Select a board first'">
        <span>This board</span><span class="tabular-nums">({{ onBoard.length }})</span>
      </ToggleGroupItem>
      <ToggleGroupItem value="all" size="sm" class="flex-auto whitespace-nowrap px-2">
        All boards <span class="tabular-nums">({{ shown.length }})</span>
      </ToggleGroupItem>
    </ToggleGroup>

    <section v-if="draftList.length" class="drafts" data-drafts aria-label="Drafts">
      <h3 class="drafts-h" data-drafts-heading>{{ draftHeading(draftList.length) }}</h3>
      <div v-for="(d, i) in draftList" :key="d.id" class="draft" :class="{ active: d.id === activeDraftId, failed: d.status === 'failed' }" :data-draft-row="d.id">
        <Button variant="ghost" class="item h-auto whitespace-normal" :aria-pressed="d.id === activeDraftId" :aria-label="`Comment ${draftNo(i)}, not sent yet: ${d.body || 'no text yet'}`" @click="emit('selectDraft', d.id)">
          <span class="num unsent">{{ draftNo(i) }}</span>
          <span class="txt">
            <span class="snip">{{ d.body || (d.files.length ? '📎 ' + d.files.map(f => f.name).join(', ') : '…') }}</span>
            <span v-if="d.status === 'failed'" class="err" data-draft-error>Couldn’t send. Your text is still here.</span>
            <span v-else-if="d.status === 'sending'" class="ctx">Sending…</span>
          </span>
        </Button>
        <IconBtn label="Discard this draft" size="icon-xs" @click="emit('removeDraft', d.id)"><X /></IconBtn>
      </div>
      <p v-if="outcome" class="outcome" role="status" data-outcome>{{ partialLabel(outcome.sent, outcome.failed) }}</p>
      <Button v-if="canComment" size="sm" class="w-full" :disabled="!sendableCount || sending || offline" data-send-drafts @click="emit('sendDrafts')">{{ sendText }}</Button>
    </section>

    <label class="flex items-center gap-2 px-1 pb-1 text-sm text-muted-foreground"><Checkbox v-model="showResolved" /> Show resolved</label>
    <div v-if="noThreads && !list.length && canComment" class="empty-state" data-empty>
      <strong>No comments yet</strong>
      <span class="muted">{{ reviewing ? 'Click anything on the page to leave the first one.' : 'Press C, then click anything on the page to leave the first one.' }}</span>
      <Button v-if="!reviewing" size="sm" variant="outline" class="w-fit" @click="emit('startReview')">Start review (C)</Button>
    </div>
    <p v-else-if="!list.length && !(draftList.length && !roots.length)" class="muted empty">{{ emptyText }}</p>
    <div
      v-for="c in list" :key="c.id" class="row" :class="{ linked: hoverId === c.id }" :data-thread="c.id"
      @pointerenter="emit('hover', c.id)" @pointerleave="emit('hover', null)" @focusin="emit('hover', c.id)" @focusout="emit('hover', null)"
    >
      <Button
        variant="ghost"
        class="item h-auto whitespace-normal"
        :class="{ selected: selectedId === c.id, resolved: c.resolved, detached: !!c.anchor && located[c.id] === false }"
        :aria-pressed="selectedId === c.id"
        @click="emit('select', c.id)"
      >
        <span class="num">{{ numberOf(c) }}</span>
        <span class="txt">
          <span class="line1"><strong>{{ who(c) }}</strong> <span class="muted">{{ ago(c.created_at) }}</span></span>
          <span v-if="nameOf(c.board)" class="ctx">{{ nameOf(c.board) }}</span>
          <span class="snip">{{ c.body || (c.attachments?.length ? '📎 ' + c.attachments.map(a => a.name).join(', ') : '') }}</span>
          <span v-if="repliesOf(c.id).length || c.resolved || (c.anchor && located[c.id] === false) || (c.version !== version && !chipOf(c))" class="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span v-if="repliesOf(c.id).length">{{ repliesOf(c.id).length }} {{ repliesOf(c.id).length === 1 ? 'reply' : 'replies' }}</span>
            <Badge v-if="c.resolved" variant="secondary">resolved</Badge>
            <Badge v-if="c.anchor && located[c.id] === false" variant="outline" class="moved">Moved · v{{ version }}</Badge>
            <Badge v-if="c.version !== version && !chipOf(c)" variant="outline">v{{ c.version }}</Badge>
          </span>
        </span>
      </Button>
      <!-- A sibling of the thread button (a button cannot sit inside one): puts the view back at the size and version of the comment. -->
      <Button v-if="chipOf(c)" variant="outline" size="xs" class="chip" :title="`Show the page as it was when this was written`" @click="emit('context', c)">{{ chipOf(c) }}</Button>
    </div>

    <div v-if="composer" class="composer">
      <form v-if="needsEmail" class="grid gap-2" @submit.prevent="emit('saveEmail', email)">
        <span class="text-xs text-muted-foreground">Add your e-mail to comment. It's shown next to your comments and isn't verified.</span>
        <Input v-model="email" type="email" required placeholder="you@example.com" autocomplete="email" aria-label="Your e-mail" />
        <Button type="submit" size="sm">Continue</Button>
      </form>
      <template v-else-if="canComment">
        <span class="ctx" aria-live="polite">{{ target.label }}</span>
        <Textarea
          v-model="body" class="min-h-16 resize-y" rows="2" :placeholder="target.placeholder" :aria-label="target.label"
          @keydown.meta.enter.prevent="send" @keydown.ctrl.enter.prevent="send"
        />
        <p class="keys" data-keys><kbd>{{ mac ? '⌘' : 'Ctrl' }}</kbd> <kbd>Enter</kbd> sends</p>
        <div class="flex flex-wrap justify-end gap-2">
          <Button v-if="selected" size="sm" variant="ghost" @click="emit('resolve')">{{ selected.resolved ? 'Reopen' : 'Resolve' }}</Button>
          <Button size="sm" :disabled="!body.trim() || busy" @click="send">{{ failed ? 'Retry' : target.reply ? 'Reply' : 'Comment' }}</Button>
        </div>
      </template>
      <p v-if="error" class="text-xs text-destructive" role="alert">{{ failed ? 'Couldn’t send. Your text is still here.' : error }}</p>
    </div>
  </div>
</template>

<style scoped>
.panel { flex: 1 0 auto; display: flex; flex-direction: column; gap: 6px; }
.head { display: flex; align-items: center; gap: 8px; padding: 0 2px 4px; }
.empty { margin: 8px 4px; }
.empty-state { display: grid; gap: 8px; margin: 8px 4px 12px; font-size: 13px; }
.drafts { display: grid; gap: 4px; padding: 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); }
.drafts-h { margin: 0; font-size: 12px; font-weight: 600; color: var(--muted-foreground); padding: 0 2px; }
.draft { display: flex; align-items: flex-start; gap: 2px; border-radius: 10px; }
.draft .item { width: auto; flex: 1; min-width: 0; }
.draft.active .item { border-color: var(--brand); }
.draft.failed .item { border-color: var(--destructive, #c4281c); }
.num.unsent { background: #fff; color: var(--brand); border: 1.5px solid var(--brand); }
.err { color: var(--destructive, #c4281c); font-size: 12px; }
.outcome { margin: 0; font-size: 12px; color: var(--muted-foreground); }
.row { display: grid; gap: 2px; border-radius: 10px; }
.row.linked .item:not(.selected) { background: var(--hover); }
.keys { margin: 0; font-size: 12px; color: var(--muted-foreground); }
.keys kbd { font: inherit; border: 1px solid var(--line); border-radius: 4px; padding: 0 4px; background: var(--panel); }
.chip { justify-self: start; margin: 0 0 4px 40px; border-radius: 999px; }
.item { display: flex; justify-content: flex-start; gap: 10px; align-items: flex-start; text-align: left; border: 1px solid transparent; background: transparent; border-radius: 10px; padding: 8px; cursor: pointer; width: 100%; }
.item:hover { background: var(--hover); }
.item.selected { border-color: var(--brand); background: var(--bg); }
.item.resolved .snip { color: var(--muted-foreground); }
.item.resolved .num { background: var(--muted); color: var(--muted-foreground); }
.item.detached .num { background: transparent; color: var(--muted-foreground); border: 1.5px dashed var(--muted-foreground); }
.item.detached { border-style: dashed; border-color: var(--border); }
.num { background: var(--primary); color: var(--primary-foreground); border-radius: 999px; min-width: 22px; height: 22px; display: inline-grid; place-items: center; font-size: 12px; font-weight: 600; flex: none; font-variant-numeric: tabular-nums; }
.txt { display: grid; gap: 2px; min-width: 0; font-size: 13px; }
.line1 { display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
.ctx { font-size: 12px; color: var(--muted-foreground); overflow-wrap: anywhere; }
.snip { display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.composer { position: sticky; bottom: -10px; margin: auto -10px -10px; padding: 10px; display: grid; gap: 6px; background: var(--panel); border-top: 1px solid var(--line); }
</style>

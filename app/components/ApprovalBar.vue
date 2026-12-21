<script setup lang="ts">
import { Check } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { approveInfo, approveLabel, approveQuestion, approveWarning, approvedNotice, changesNotice, countsLine, primaryAction, sharerName, statusLabel, type Approval } from '#shared/approval'

// The reviewer's bar: what is being reviewed, where it stands, and the answer. One fixed version: Approve vN / Request changes.
// With open comments "Request changes" is the main action and approving asks "N open comments. Approve anyway?".
// A guest on a link gives a name; a signed-in member is named by the account. The owner only sees the status.
const props = defineProps<{
  approval: Approval
  version: number
  /** The version on screen is the live one: only then can it be answered. */
  isLive: boolean
  open: number
  done: number
  sharedBy: string | null
  /** Offered the buttons (not the owner, and the live version is on screen). */
  canAnswer: boolean
  /** On a share link: asks for a name. */
  guest: boolean
  link: boolean
  busy: boolean
  error: string
}>()
const emit = defineEmits<{ answer: [status: 'approved' | 'changes', note: string, name: string, version: number] }>()

const asking = ref<'approved' | 'changes' | null>(null)
// The answer belongs to the version that was on screen when the question opened. If a newer one goes live meanwhile, it says so and cannot be sent.
const askedVersion = ref(0)
watch(asking, (a) => { if (a) askedVersion.value = props.version })
const stale = computed(() => !!asking.value && askedVersion.value !== props.version)
const note = ref('')
const name = ref('')
onMounted(() => { try { name.value = localStorage.getItem('hub_guest_name') ?? '' } catch { /* storage blocked: type it each time */ } })
const primary = computed(() => primaryAction(props.open))
const warning = computed(() => approveWarning(props.open))
const needsName = computed(() => props.guest && !name.value.trim() || stale.value)
const label = computed(() => statusLabel(props.approval))
const answered = ref<'approved' | 'changes' | null>(null)
const notice = computed(() => answered.value === 'approved' ? approvedNotice : answered.value === 'changes' ? changesNotice : '')
// Approved stays focusable (aria-disabled, not disabled), so the focus is still there after the answer.
const approved = computed(() => props.approval.status === 'approved')
// A new answer or version clears the thank-you.
watch(() => [props.version, props.approval.status, props.approval.at], () => { if (props.approval.status === 'waiting') answered.value = null })

function submit() {
  if (!asking.value || needsName.value) return
  try { if (props.guest) localStorage.setItem('hub_guest_name', name.value.trim()) } catch { /* ignore */ }
  const status = asking.value
  emit('answer', status, note.value.trim(), name.value.trim(), askedVersion.value)
  answered.value = status
  asking.value = null
  note.value = ''
}
defineExpose({ answered })
</script>

<template>
  <div class="abar" role="group" aria-label="Review" data-approval-bar>
    <template v-if="link">
      <span class="tag">Review link</span>
      <span class="ctx hide-sm" data-approval-context>v{{ version }} · shared by {{ sharerName(sharedBy) }}</span>
      <span class="sep hide-sm" aria-hidden="true" />
    </template>
    <span class="status" :data-status="approval.status" data-approval-status><Check v-if="approval.status === 'approved'" class="size-3.5" aria-hidden="true" />{{ label }}</span>
    <span class="ctx hide-sm" data-approval-counts>{{ countsLine({ open, done }) }}</span>
    <template v-if="canAnswer">
      <span class="sep" aria-hidden="true" />
      <Popover :open="asking === 'changes'" @update:open="(o: boolean) => { asking = o ? 'changes' : null }">
        <PopoverTrigger as-child><Button size="sm" :variant="primary === 'changes' ? 'default' : 'outline'" data-act="request-changes">Request changes</Button></PopoverTrigger>
        <PopoverContent align="end" class="w-80" data-approval-popover="changes">
          <form class="grid gap-2.5" @submit.prevent="submit">
            <p class="font-semibold">Request changes on v{{ version }}?</p>
            <p class="text-xs text-muted-foreground">{{ approveInfo }}</p>
            <Input v-if="guest" v-model="name" aria-label="Your name" placeholder="Your name" maxlength="80" autocomplete="name" data-approval-name />
            <Textarea v-model="note" aria-label="Optional note" placeholder="Optional note" rows="3" data-approval-note />
            <p v-if="stale" class="text-xs text-destructive" role="alert" data-approval-stale>v{{ version }} is live now. Close this to review it.</p>
            <p v-else-if="error" class="text-xs text-destructive" role="alert">{{ error }}</p>
            <div class="flex justify-end gap-1.5"><Button type="button" variant="ghost" size="sm" @click="asking = null">Cancel</Button><Button type="submit" size="sm" :disabled="busy || needsName" data-act="confirm-changes">Request changes</Button></div>
          </form>
        </PopoverContent>
      </Popover>
      <Popover :open="asking === 'approved'" @update:open="(o: boolean) => { asking = o && !approved ? 'approved' : null }">
        <PopoverTrigger as-child><Button size="sm" :variant="primary === 'approve' ? 'default' : 'outline'" :aria-disabled="approved || undefined" class="aria-disabled:cursor-default aria-disabled:opacity-50" data-act="approve">{{ approved ? `Approved v${version}` : approveLabel(version) }}</Button></PopoverTrigger>
        <PopoverContent align="end" class="w-80" data-approval-popover="approved">
          <form class="grid gap-2.5" @submit.prevent="submit">
            <p class="font-semibold">{{ warning ?? approveQuestion(version) }}</p>
            <p v-if="warning" class="text-xs text-muted-foreground">{{ approveQuestion(version) }} {{ approveInfo }}</p>
            <p v-else class="text-xs text-muted-foreground">{{ approveInfo }}</p>
            <Input v-if="guest" v-model="name" aria-label="Your name" placeholder="Your name" maxlength="80" autocomplete="name" data-approval-name />
            <Textarea v-model="note" aria-label="Optional note" placeholder="Optional note" rows="3" data-approval-note />
            <p v-if="stale" class="text-xs text-destructive" role="alert" data-approval-stale>v{{ version }} is live now. Close this to review it.</p>
            <p v-else-if="error" class="text-xs text-destructive" role="alert">{{ error }}</p>
            <div class="flex justify-end gap-1.5"><Button type="button" variant="ghost" size="sm" @click="asking = null">Cancel</Button><Button type="submit" size="sm" :disabled="busy || needsName" data-act="confirm-approve">Approve</Button></div>
          </form>
        </PopoverContent>
      </Popover>
    </template>
    <span v-if="notice" class="notice" role="status" data-approval-notice><Check class="size-3.5" aria-hidden="true" />{{ notice }}</span>
  </div>
</template>

<style scoped>
.abar { pointer-events: auto; display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 4px 8px; min-width: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 4px 18px rgb(0 0 0 / .14); font-size: 12px; }
.tag { padding: 1px 8px; border-radius: 999px; border: 1px solid var(--line); color: var(--foreground); font-weight: 600; white-space: nowrap; }
.ctx { color: var(--muted-foreground); white-space: nowrap; }
.sep { width: 1px; height: 16px; background: var(--line); }
.status { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--line); font-weight: 500; white-space: nowrap; }
.status[data-status='approved'] { color: #1a7f37; border-color: #1a7f37; }
.status[data-status='changes'] { color: #9a6700; border-color: #9a6700; }
.notice { display: inline-flex; align-items: center; gap: 4px; color: #1a7f37; font-weight: 500; }
@media (max-width: 640px) { .hide-sm { display: none; } .notice { flex-basis: 100%; } }
</style>

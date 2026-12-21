<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { stepVersion, versionLine } from '#shared/versionBar'

// The bar under the page: step through the versions with ‹ ›, and put an older one live. "Make vN live" is offered to
// whoever may write; the version that already is live shows "Live", disabled.
const props = defineProps<{ versions: number[], current: number, live: number, canWrite: boolean }>()
const emit = defineEmits<{ step: [version: number], makeLive: [version: number] }>()

const prev = computed(() => stepVersion(props.versions, props.current, -1))
const next = computed(() => stepVersion(props.versions, props.current, 1))
</script>

<template>
  <div class="vbar" role="group" aria-label="Versions" data-version-bar>
    <Button variant="ghost" size="icon-sm" aria-label="Earlier version" :disabled="prev === null" data-step="prev" @click="prev !== null && emit('step', prev)"><ChevronLeft /></Button>
    <span class="line tabular-nums" aria-live="polite" data-version-line>{{ versionLine(current, live) }}</span>
    <Button variant="ghost" size="icon-sm" aria-label="Later version" :disabled="next === null" data-step="next" @click="next !== null && emit('step', next)"><ChevronRight /></Button>
    <template v-if="canWrite">
      <span class="sep" aria-hidden="true" />
      <Button v-if="current === live" size="sm" variant="outline" disabled data-make-live>Live</Button>
      <Button v-else size="sm" variant="outline" data-make-live @click="emit('makeLive', current)">Make v{{ current }} live</Button>
    </template>
  </div>
</template>

<style scoped>
.vbar { display: inline-flex; align-items: center; gap: 4px; padding: 4px 6px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; box-shadow: 0 6px 24px rgb(0 0 0 / .16); }
.line { padding: 0 6px; font-size: 12px; color: var(--muted-foreground); white-space: nowrap; }
.sep { width: 1px; height: 18px; background: var(--line); margin: 0 4px; }
</style>

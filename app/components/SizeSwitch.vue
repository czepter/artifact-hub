<script setup lang="ts">
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { SIZE_PRESETS, sizeTitle, type SizeKey } from '#shared/viewport'

// Segmented switch for the screen size the page is laid out at. A group of buttons with aria-pressed: the
// arrow keys move between the segments, Enter or Space picks the focused one (the browser's own button behavior).
defineProps<{ modelValue: SizeKey }>()
const emit = defineEmits<{ 'update:modelValue': [key: SizeKey] }>()

const group = ref<HTMLElement>()
function onKey(e: KeyboardEvent) {
  const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!dir && e.key !== 'Home' && e.key !== 'End') return
  const items = [...(group.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLButtonElement)
  if (i < 0) return
  e.preventDefault()
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + dir + items.length) % items.length
  items[next]?.focus()
}
</script>

<template>
  <div ref="group" class="sizes" role="group" aria-label="Screen size" @keydown="onKey">
    <Tooltip v-for="p in SIZE_PRESETS" :key="p.key">
      <TooltipTrigger as-child>
        <button type="button" class="size" :aria-pressed="modelValue === p.key" :tabindex="modelValue === p.key ? 0 : -1" :data-size="p.key" @click="emit('update:modelValue', p.key)">{{ p.label }}</button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{{ sizeTitle(p) }}</TooltipContent>
    </Tooltip>
  </div>
</template>

<style scoped>
.sizes { display: inline-flex; padding: 2px; gap: 2px; border-radius: 10px; background: var(--hover); }
.size { height: 28px; padding: 0 10px; border-radius: 8px; border: 0; background: transparent; color: var(--muted-foreground); font-size: 13px; font-weight: 500; cursor: pointer; }
.size:hover:not([aria-pressed='true']) { color: var(--foreground); }
.size[aria-pressed='true'] { background: var(--panel); color: var(--foreground); box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / .12); }
.size:focus-visible { outline: 2px solid var(--ring); outline-offset: 1px; }
@media (max-width: 800px) { .size { height: 40px; min-width: 40px; padding: 0 8px; } }
</style>

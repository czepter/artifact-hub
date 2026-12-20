<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SIZE_PRESETS, menuLabel, presetOf, type SizeKey } from '#shared/viewport'

// The screen size the page is laid out at: one button with the size, the zoom beside it, and a menu with the four
// presets and their keys. The menu is a radio group, so the arrow keys, Enter and typeahead are the library's own.
const props = defineProps<{ modelValue: SizeKey, zoom: string }>()
const emit = defineEmits<{ 'update:modelValue': [key: SizeKey] }>()
const current = computed(() => presetOf(props.modelValue))
</script>

<template>
  <div class="viewport">
    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="sm" class="gap-1.5" aria-label="Viewport" data-viewport>
          <span class="whitespace-nowrap" data-viewport-label>{{ current.label }}<span class="dims">{{ menuLabel(current).slice(current.label.length) }}</span></span>
          <ChevronDown class="text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" class="w-56">
        <DropdownMenuLabel class="text-xs font-normal text-muted-foreground">Viewport</DropdownMenuLabel>
        <DropdownMenuRadioGroup :model-value="modelValue" @update:model-value="(v) => emit('update:modelValue', v as SizeKey)">
          <DropdownMenuRadioItem v-for="p in SIZE_PRESETS" :key="p.key" :value="p.key" :data-size="p.key" class="gap-3">
            <span class="whitespace-nowrap">{{ menuLabel(p) }}</span>
            <DropdownMenuShortcut>Ctrl+{{ p.digit }}</DropdownMenuShortcut>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
    <span v-if="zoom" class="zoom hide-sm" data-zoom>{{ zoom }}</span>
  </div>
</template>

<style scoped>
.viewport { display: inline-flex; align-items: center; gap: 2px; }
@media (max-width: 640px) { .dims { display: none; } }
.zoom { padding: 0 6px; font-size: 12px; color: var(--muted-foreground); font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>

<script setup lang="ts">
// One artifact as a tile: live preview, the review state as a badge on the preview ("2 open" or "Approved", always text), title, and "v34 · Live · 3 h ago".
// The Dashboard and the Artifacts page use the same tile; the Artifacts page adds its actions menu through the slot.
import { Check, Pin } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { tileBadge, tileMeta } from '../../shared/hubOverview'

const props = defineProps<{ artifact: { id: string, title: string, current_version: number, updated_at: string, pinned: number | boolean, opened_at: string | null, opens: number, open_comments?: number, approved?: boolean, canvas?: number | boolean, shared?: number | boolean, thumb?: { src: string, img?: string, w: number, h: number } | null } }>()
const badge = computed(() => tileBadge({ open_comments: props.artifact.open_comments ?? 0, approved: !!props.artifact.approved }))
</script>

<template>
  <div class="relative h-full" data-tile>
    <Button as-child variant="outline" class="h-full w-full flex-col items-stretch justify-between gap-0 overflow-hidden rounded-lg p-0 text-left font-normal whitespace-normal focus-visible:ring-[3px]">
      <NuxtLink :to="`/a/${artifact.id}`">
        <Thumb v-if="artifact.thumb" :src="artifact.thumb.src" :img="artifact.thumb.img" :w="artifact.thumb.w" :h="artifact.thumb.h" />
        <span class="grid w-full content-start gap-1.5 px-3.5 py-3">
          <span class="flex min-w-0 items-center gap-1.5 pr-8 font-semibold"><Pin v-if="artifact.pinned" class="size-3.5 shrink-0 text-muted-foreground" aria-label="Pinned" /><span class="truncate">{{ artifact.title }}</span></span>
          <span class="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <time :datetime="artifact.updated_at" :title="new Date(artifact.updated_at).toLocaleString()">{{ tileMeta(artifact.current_version, ago(artifact.updated_at)) }}</time>
            <Badge v-if="artifact.canvas" variant="secondary">canvas</Badge>
            <Badge v-if="artifact.shared" variant="outline">Shared</Badge>
          </span>
          <span class="text-xs text-muted-foreground">{{ artifact.opened_at ? `Opened ${ago(artifact.opened_at)} · ${artifact.opens} ${artifact.opens === 1 ? 'open' : 'opens'}` : 'Not opened yet' }}</span>
        </span>
      </NuxtLink>
    </Button>
    <Badge v-if="badge" :variant="badge.tone === 'open' ? 'default' : 'secondary'" class="pointer-events-none absolute left-2 top-2 gap-1" data-tile-badge :data-tone="badge.tone"><Check v-if="badge.tone === 'approved'" class="size-3" aria-hidden="true" />{{ badge.text }}</Badge>
    <div v-if="$slots.actions" class="absolute right-1.5 top-1.5"><slot name="actions" /></div>
  </div>
</template>

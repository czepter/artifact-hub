<script setup lang="ts">
import { ArrowDown, ArrowLeft, ArrowUp, Code, Copy, CopyPlus, CornerLeftUp, Download, Group, Maximize2, MessageSquare, MessageSquarePlus, Pencil, Presentation, Trash2, Ungroup, X } from '@lucide/vue'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { EditSel, PageMenu } from '~/types'

export type PageAction =
  | 'comment' | 'copy-text' | 'open' | 'back' | 'edit' | 'present' | 'exit-present' | 'download' | 'toggle-comments'
  | 'parent' | 'duplicate' | 'up' | 'down' | 'group' | 'ungroup' | 'copy-html' | 'delete'

// The menu for a right-click inside a board's page, which the browser cannot open itself: the event happens in a
// sandboxed frame. It only decides what to show; Viewer does the work. Mount it anew (key) for each right-click.
defineProps<{
  menu: PageMenu
  /** The element selected in the editor, for the element menu. */
  sel: EditSel | null
  /** 'wall': a board among others on the canvas. 'focus': one board filling the window. 'page': a single page. */
  layout: 'page' | 'wall' | 'focus'
  canComment: boolean
  canEdit: boolean
  isOwner: boolean
  presenting: boolean
  commentsOpen: boolean
}>()
defineEmits<{ action: [action: PageAction], close: [] }>()
</script>

<template>
  <!-- Frames take pointer events themselves, so only a layer above them notices a click that should close the menu. -->
  <div class="fixed inset-0 z-40" data-page-menu-backdrop @contextmenu.prevent="$emit('close')" />
  <DropdownMenu :open="true" :modal="false" @update:open="(o: boolean) => { if (!o) $emit('close') }">
    <DropdownMenuTrigger as-child>
      <span class="pointer-events-none fixed size-0" :style="{ left: menu.x + 'px', top: menu.y + 'px' }" tabindex="-1" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" side="bottom" :side-offset="2" class="w-56" aria-label="Page actions">
      <template v-if="menu.edit">
        <DropdownMenuItem v-if="sel?.parentId" @select="$emit('action', 'parent')"><CornerLeftUp />Select parent</DropdownMenuItem>
        <DropdownMenuItem @select="$emit('action', 'duplicate')"><CopyPlus />Duplicate<DropdownMenuShortcut>Ctrl D</DropdownMenuShortcut></DropdownMenuItem>
        <DropdownMenuItem :disabled="!sel?.canUp" @select="$emit('action', 'up')"><ArrowUp />Move up</DropdownMenuItem>
        <DropdownMenuItem :disabled="!sel?.canDown" @select="$emit('action', 'down')"><ArrowDown />Move down</DropdownMenuItem>
        <DropdownMenuItem v-if="sel?.canGroup" @select="$emit('action', 'group')"><Group />Group<DropdownMenuShortcut>Ctrl G</DropdownMenuShortcut></DropdownMenuItem>
        <DropdownMenuItem v-if="sel?.groupable" @select="$emit('action', 'ungroup')"><Ungroup />Ungroup<DropdownMenuShortcut>Ctrl Shift G</DropdownMenuShortcut></DropdownMenuItem>
        <DropdownMenuItem @select="$emit('action', 'copy-html')"><Code />Copy HTML</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" @select="$emit('action', 'delete')"><Trash2 />Delete<DropdownMenuShortcut>⌫</DropdownMenuShortcut></DropdownMenuItem>
      </template>
      <DropdownMenuItem v-else-if="presenting" @select="$emit('action', 'exit-present')"><X />Exit presentation<DropdownMenuShortcut>Esc</DropdownMenuShortcut></DropdownMenuItem>
      <template v-else>
        <DropdownMenuItem v-if="canComment" @select="$emit('action', 'comment')"><MessageSquarePlus />Comment here</DropdownMenuItem>
        <DropdownMenuItem v-if="menu.text" @select="$emit('action', 'copy-text')"><Copy />Copy text</DropdownMenuItem>
        <DropdownMenuItem @select="$emit('action', 'toggle-comments')"><MessageSquare />{{ commentsOpen ? 'Hide comments' : 'Show comments' }}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem v-if="layout === 'wall'" @select="$emit('action', 'open')"><Maximize2 />Open full window</DropdownMenuItem>
        <DropdownMenuItem v-if="layout === 'focus'" @select="$emit('action', 'back')"><ArrowLeft />Back to canvas</DropdownMenuItem>
        <DropdownMenuItem v-if="canEdit" @select="$emit('action', 'edit')"><Pencil />Edit</DropdownMenuItem>
        <DropdownMenuItem @select="$emit('action', 'present')"><Presentation />Present</DropdownMenuItem>
        <DropdownMenuItem v-if="isOwner" @select="$emit('action', 'download')"><Download />Download HTML</DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

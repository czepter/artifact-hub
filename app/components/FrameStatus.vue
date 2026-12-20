<script setup lang="ts">
import { Button } from '@/components/ui/button'

// What a board frame shows instead of its page: a skeleton while it loads, a message when it could not.
withDefaults(defineProps<{ kind: 'loading' | 'error', message?: string, retryable?: boolean }>(), { retryable: true })
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="status" :class="kind" :role="kind === 'error' ? 'alert' : 'status'" :aria-busy="kind === 'loading'" data-frame-status>
    <template v-if="kind === 'loading'">
      <span class="sr-only">Loading the page…</span>
      <div class="sk" aria-hidden="true">
        <i class="w-1/2 !h-4" /><i class="w-full" /><i class="w-5/6" /><i class="w-2/3" /><i class="!h-24 w-full" /><i class="w-3/4" />
      </div>
    </template>
    <div v-else class="msg">
      <p class="font-medium">{{ message || 'This page could not be loaded.' }}</p>
      <Button v-if="retryable" size="sm" variant="outline" @click="$emit('retry')">Retry</Button>
    </div>
  </div>
</template>

<style scoped>
.status { position: absolute; inset: 0; z-index: 3; background: var(--panel); color: var(--foreground); }
.status.loading { pointer-events: none; }
.sk { display: grid; gap: 12px; padding: 24px; align-content: start; }
.sk i { display: block; height: 10px; border-radius: 4px; background: var(--hover); animation: pulse 1.4s ease-in-out infinite; }
.msg { height: 100%; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; text-align: center; font-size: 14px; }
@keyframes pulse { 50% { opacity: .5; } }
@media (prefers-reduced-motion: reduce) { .sk i { animation: none; } }
</style>

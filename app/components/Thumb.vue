<script setup lang="ts">
// A miniature of a page or board: the server's prerendered picture. Without one (not drawn yet, or a server that cannot
// draw) it is the real file in a sandboxed, non-interactive iframe scaled to the card width.
const props = defineProps<{ src: string, img?: string, w: number, h: number }>()
const box = ref<HTMLElement>()
const scale = ref(0.2)
const missing = ref(false)
watch(() => props.img, () => { missing.value = false })
let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => { if (e) scale.value = e.contentRect.width / props.w })
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="box" class="relative w-full overflow-hidden border-b bg-muted" :style="{ aspectRatio: `${w} / ${Math.min(h, w * 0.5)}` }" aria-hidden="true">
    <img v-if="img && !missing" :src="img" alt="" loading="lazy" decoding="async" class="absolute inset-0 size-full bg-white object-cover object-top" @error="missing = true">
    <iframe v-else :src="src" :style="{ width: `${w}px`, height: `${h}px`, transform: `scale(${scale})` }" class="pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white" sandbox="allow-scripts" loading="lazy" tabindex="-1" title="" />
  </div>
</template>

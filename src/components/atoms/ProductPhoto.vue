<script setup lang="ts">
/* The photo of a product, always 9:16. Without one, its name; while it opens, a quiet shine. */
import { ref, watch } from 'vue'
import { usePhoto } from '../../lib/photos'

const oProps = defineProps<{ photo: string | null | undefined; name: string }>()
const sUrl = usePhoto(() => oProps.photo)
const bShown = ref(false)
watch(sUrl, () => (bShown.value = false))
</script>

<template>
  <span class="photo" :class="{ 'is-waiting': photo && !bShown }">
    <img v-if="sUrl" :src="sUrl" alt="" decoding="async" draggable="false" :class="{ 'is-shown': bShown }" @load="bShown = true" />
    <span v-else-if="!photo" class="photo-name print" aria-hidden="true">{{ name }}</span>
  </span>
</template>

<style scoped>
.photo { position: relative; display: block; aspect-ratio: 9 / 16; overflow: hidden; border-radius: var(--r-photo); background: var(--well); container-type: inline-size; }
.photo img { width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 240ms; user-select: none; -webkit-user-drag: none; }
.photo img.is-shown { opacity: 1; }
.photo-name { position: absolute; inset: 18% 8% auto; font-size: 19cqi; text-align: center; overflow-wrap: anywhere; color: var(--ink-soft); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.is-waiting::before { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--paper) 60%, transparent) 50%, transparent 70%) 0 0 / 300% 100%; animation: shine 1.4s linear infinite; }
@keyframes shine { from { background-position: 150% 0; } to { background-position: -50% 0; } }
</style>

<script setup lang="ts">
/* A small label: how it was paid, or what it was if there was no money. */
import type { Tone } from '../../domain/words'
defineProps<{ tone: Tone }>()
</script>

<template>
  <span class="label-tag" :class="`label-tag--${tone}`"><slot /></span>
</template>

<style scoped>
.label-tag { --tone: var(--ink-soft); display: inline-flex; align-items: center; min-height: 24px; padding: 1px 8px 0; border-radius: 6px; font-size: 0.875rem; font-weight: 680; line-height: 1; white-space: nowrap; color: color-mix(in srgb, var(--tone) 88%, var(--ink)); background: color-mix(in srgb, var(--tone) 13%, var(--paper)); }
.label-tag--cash { --tone: var(--cash); }
.label-tag--bizum { --tone: var(--bizum); }
.label-tag--gift { --tone: var(--gift); }
.label-tag--debt { --tone: var(--debt); }
</style>

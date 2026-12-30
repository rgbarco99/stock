<script setup lang="ts" generic="T extends string">
/* A row of filters. One is always chosen; on a phone it scrolls sideways. */
defineProps<{ options: { value: T; label: string; count?: number }[]; label: string }>()
const oModel = defineModel<T>({ required: true })
const choose = (oOption: { value: T }, oEvent: Event): void => {
  oModel.value = oOption.value
  ;(oEvent.currentTarget as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
}
</script>

<template>
  <div class="chips" role="group" :aria-label="label">
    <button v-for="oOption in options" :key="oOption.value" type="button" class="chip" :aria-pressed="oOption.value === oModel" @click="choose(oOption, $event)">
      {{ oOption.label }}<span v-if="oOption.count !== undefined" class="figure">{{ oOption.count }}</span>
    </button>
  </div>
</template>

<style scoped>
.chips { display: flex; gap: var(--s-1); overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--edge) * -1); padding: 4px var(--edge); overscroll-behavior-x: contain; }
.chips::-webkit-scrollbar { display: none; }
.chip { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 20px; font-weight: 620; font-size: 1rem; box-shadow: inset 0 0 0 1.5px var(--line-strong); transition: transform var(--time-touch) var(--ease-soft), background-color var(--time-touch), color var(--time-touch), box-shadow var(--time-touch); }
.chip span { font-size: 1.0625rem; color: var(--ink-soft); transition: color var(--time-touch); }
.chip:active { transform: scale(0.95); }
.chip[aria-pressed='true'] { background: var(--ink); color: var(--on-ink); box-shadow: none; }
.chip[aria-pressed='true'] span { color: inherit; }
@media (hover: hover) and (pointer: fine) { .chip:hover:not([aria-pressed='true']) { background: color-mix(in srgb, var(--ink) 7%, transparent); } }
</style>

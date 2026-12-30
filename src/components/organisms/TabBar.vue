<script setup lang="ts">
/* The four places. On a phone, under the thumb; on a computer, in the header. */
import { computed } from 'vue'
import { sTab, type Tab } from '../../lib/ui'
import { tick } from '../../motion/spring'
import RollNumber from '../atoms/RollNumber.vue'
import AppIcon, { type IconName } from '../atoms/AppIcon.vue'

defineProps<{ units?: number }>()
const aTabs: { value: Tab; label: string; icon: IconName }[] = [
  { value: 'stock', label: 'Stock', icon: 'shelf' },
  { value: 'moves', label: 'Movimientos', icon: 'moves' },
  { value: 'people', label: 'Clientes', icon: 'people' },
  { value: 'stats', label: 'Estadísticas', icon: 'chart' },
]
const iPlace = computed(() => aTabs.findIndex((oTab) => oTab.value === sTab.value))
const go = (sNew: Tab): void => {
  if (sNew !== sTab.value) tick(5)
  sTab.value = sNew
  window.scrollTo({ top: 0 })
}
</script>

<template>
  <nav class="tabs" aria-label="Apartados" :style="{ '--place': iPlace }">
    <span class="tabs-mark" aria-hidden="true"></span>
    <button v-for="oTab in aTabs" :key="oTab.value" type="button" class="tab" :aria-current="oTab.value === sTab ? 'page' : undefined" @click="go(oTab.value)"><AppIcon :name="oTab.icon" /><span>{{ oTab.label }}</span><span v-if="oTab.value === 'stock' && units !== undefined" class="tab-units figure"><RollNumber instant :value="units.toLocaleString('es-ES')" /><span class="sr-only"> unidades</span></span></button>
  </nav>
</template>

<style scoped>
.tabs { position: relative; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); padding: 0 var(--s-1) env(safe-area-inset-bottom); background: var(--paper); border-top: 1px solid var(--line); }
.tab { display: grid; justify-items: center; align-content: center; gap: 1px; min-height: 60px; font-size: 0.875rem; font-weight: 600; color: var(--ink-soft); border-radius: var(--r-control); outline-offset: -4px; transition: color var(--time-touch); }
.tab-units { min-width: 26px; padding: 4px 7px 2px; border-radius: 13px; font-size: 1.125rem; text-align: center; background: color-mix(in srgb, var(--ink) 10%, transparent); color: var(--ink); }
.tab svg { transition: transform var(--time-snappy) var(--ease-snappy); }
.tab:active svg { transform: scale(0.86); }
.tab[aria-current] { color: var(--ink); font-weight: 720; }
.tabs-mark { position: absolute; top: -1px; left: var(--s-1); width: calc((100% - 16px) / 4); height: 3px; transform: translateX(calc(var(--place) * 100%)); transition: transform var(--time-snappy) var(--ease-snappy); }
.tabs-mark::before { content: ''; display: block; width: 40px; height: 100%; margin: 0 auto; border-radius: 0 0 3px 3px; background: var(--ink); }
@media (hover: hover) and (pointer: fine) { .tab:hover { color: var(--ink); } }
@media (min-width: 1000px) {
  .tabs { grid-template-columns: repeat(4, 148px); padding: 0; background: none; border: 0; }
  .tab { grid-auto-flow: column; justify-content: center; align-items: center; gap: 8px; min-height: var(--touch); font-size: var(--t-body); }
  .tab svg { width: 22px; }
  .tabs-mark { left: 0; width: 25%; top: auto; bottom: -1px; }
  .tabs-mark::before { width: 100%; max-width: 120px; border-radius: 3px 3px 0 0; }
}
</style>

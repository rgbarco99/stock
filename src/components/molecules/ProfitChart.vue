<script setup lang="ts">
/* Each column is what came in: at the bottom what it had cost, on top what is left. The
   figures of a column are read in the line above, with the mouse, a finger or the arrows. */
import { computed, ref, watch } from 'vue'
import { monthLength, sayMonth, sayMonthName, sayShort } from '../../domain/dates'
import { sayMoney } from '../../domain/money'
import type { Summary } from '../../domain/stats'
import { sayUnits } from '../../domain/words'

const oProps = defineProps<{ series: Summary['series']; label: string }>()
const iPicked = ref<number | null>(null)
watch(() => oProps.label, () => (iPicked.value = null))

const fTop = computed(() => {
  const iMost = Math.max(100, ...oProps.series.map((oItem) => oItem.income)) / 100
  const iPower = 10 ** Math.floor(Math.log10(iMost))
  return ([1, 2, 4, 6, 8, 10].find((fStep) => fStep * iPower >= iMost) ?? 10) * iPower * 100
})
const share = (iCents: number): string => `${Math.max(0, (iCents / fTop.value) * 100)}%`
const sayBucket = (sBucket: string): string => (sBucket.length === 10 ? sayShort(sBucket) : sBucket.length === 7 ? sayMonth(sBucket) : sBucket)
const axis = (sBucket: string, iIndex: number): string => {
  if (sBucket.length === 10) return iIndex % 7 === 0 && iIndex < monthLength(sBucket.slice(0, 7)) ? String(iIndex + 1) : ''
  if (sBucket.length === 7) return oProps.series.length <= 12 ? sayMonthName(sBucket) : iIndex % 3 === 0 ? sayMonthName(sBucket) : ''
  return sBucket
}
const oPicked = computed(() => (iPicked.value === null ? null : oProps.series[iPicked.value]))
const move = (iBy: number): void => {
  const iLast = oProps.series.length - 1
  iPicked.value = iPicked.value === null ? (iBy > 0 ? 0 : iLast) : Math.min(iLast, Math.max(0, iPicked.value + iBy))
}
const onKey = (oEvent: KeyboardEvent): void => {
  if (oEvent.key === 'ArrowRight') move(1)
  else if (oEvent.key === 'ArrowLeft') move(-1)
  else if (oEvent.key === 'Escape') iPicked.value = null
  else return
  oEvent.preventDefault()
}
</script>

<template>
  <figure class="chart">
    <figcaption>
      <span class="legend"><i class="is-profit"></i>Beneficio</span><span class="legend"><i class="is-cost"></i>Coste</span>
      <span class="read" role="status"><template v-if="oPicked"><b>{{ sayBucket(oPicked.bucket) }}</b> {{ oPicked.units ? `${sayMoney(oPicked.income)}, ${sayMoney(oPicked.profit)} de beneficio` : 'sin ventas' }}</template></span>
    </figcaption>
    <div class="plot" tabindex="0" role="group" :aria-label="`${label}. Usa las flechas para recorrerlo`" @keydown="onKey" @pointerleave="iPicked = null">
      <span class="line" style="bottom: 100%"><small>{{ sayMoney(fTop) }}</small></span>
      <span class="line" style="bottom: 50%"><small>{{ sayMoney(fTop / 2) }}</small></span>
      <div class="columns" :class="{ 'has-picked': iPicked !== null }">
        <div v-for="(oItem, iIndex) in series" :key="oItem.bucket" class="column" :class="{ 'is-picked': iIndex === iPicked }" @pointerenter="iPicked = iIndex" @pointerdown="iPicked = iIndex">
          <span class="bar">
            <i v-if="oItem.profit > 0" class="is-profit" :style="{ height: share(oItem.profit) }"></i>
            <i v-if="oItem.cost > 0" class="is-cost" :class="{ 'is-loss': oItem.profit < 0 }" :style="{ height: share(Math.min(oItem.cost, oItem.income)) }"></i>
          </span>
        </div>
      </div>
      <div class="axis" aria-hidden="true"><span v-for="(oItem, iIndex) in series" :key="oItem.bucket">{{ axis(oItem.bucket, iIndex) }}</span></div>
    </div>
    <!-- In a box: a table does not obey its own width, and would widen the page -->
    <div class="sr-only"><table>
      <caption>{{ label }}</caption>
      <thead><tr><th>Cuándo</th><th>Unidades</th><th>Ventas</th><th>Coste</th><th>Beneficio</th></tr></thead>
      <tbody><tr v-for="oItem in series.filter((oEach) => oEach.units)" :key="oItem.bucket"><th>{{ sayBucket(oItem.bucket) }}</th><td>{{ sayUnits(oItem.units) }}</td><td>{{ sayMoney(oItem.income) }}</td><td>{{ sayMoney(oItem.cost) }}</td><td>{{ sayMoney(oItem.profit) }}</td></tr></tbody>
    </table></div>
  </figure>
</template>

<style scoped>
.chart { display: grid; gap: var(--s-3); }
figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 4px var(--s-2); font-size: var(--t-small); color: var(--ink-soft); }
.legend { display: inline-flex; align-items: center; gap: 6px; }
.legend i { width: 12px; height: 12px; border-radius: 3px; }
.read { min-height: 1.4em; flex: 1 1 200px; color: var(--ink); }
.read b { font-weight: 700; }
.is-profit { background: var(--ink); }
.is-cost { background: var(--cost); }
.plot { --gutter: 52px; position: relative; height: 200px; margin-bottom: 28px; border-radius: 4px; touch-action: pan-y; }
.line { position: absolute; left: 0; right: 0; border-top: 1px solid var(--line); }
.line small { position: absolute; left: 0; bottom: 2px; font-size: 0.875rem; color: var(--ink-soft); font-variant-numeric: tabular-nums; }
.columns { position: absolute; inset: 0 0 0 var(--gutter); display: flex; align-items: stretch; border-bottom: 1.5px solid var(--line-strong); }
.column { flex: 1; min-width: 0; display: flex; justify-content: center; padding: 0 1px; }
.bar { width: 100%; max-width: 24px; display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; transition: opacity var(--time-touch); }
.bar i { flex: none; transition: height var(--time-soft) var(--ease-soft); }
.bar i:first-child { border-radius: 4px 4px 0 0; }
.bar i:not(:first-child):not(:only-child) { margin-bottom: 0; }
.is-loss { background: var(--danger); }
.has-picked .column:not(.is-picked) .bar { opacity: 0.35; }
.axis { position: absolute; inset: calc(100% + 6px) 0 auto var(--gutter); display: flex; font-size: 0.875rem; color: var(--ink-soft); }
.axis span { flex: 1; min-width: 0; display: flex; justify-content: center; white-space: nowrap; overflow: visible; }
</style>

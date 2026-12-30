<script setup lang="ts">
import { computed, ref } from 'vue'
import { addMonths, sayMonth, today } from '../domain/dates'
import { plural, sayMoney, saySigned } from '../domain/money'
import { firstDay, notMoving, periodFor, runningOut, shelfWorth, summarize, type Span } from '../domain/stats'
import { nameOf, sayUnits } from '../domain/words'
import { store } from '../lib/store'
import { from, openSheet } from '../lib/ui'
import AppIcon from '../components/atoms/AppIcon.vue'
import ProductPhoto from '../components/atoms/ProductPhoto.vue'
import RollNumber from '../components/atoms/RollNumber.vue'
import ProfitChart from '../components/molecules/ProfitChart.vue'
import SegmentedControl from '../components/molecules/SegmentedControl.vue'

const { oDoc, oLedger } = store
const aSpans: { value: Span; label: string }[] = [{ value: 'month', label: 'Mes' }, { value: 'year', label: 'Año' }, { value: 'all', label: 'Todo' }]
const sSpan = ref<Span>('month')
const sAnchor = ref(today().slice(0, 7))
const sFirst = computed(() => firstDay(oDoc.value))

const step = (iBy: number): string => addMonths(sAnchor.value, sSpan.value === 'year' ? iBy * 12 : iBy)
const keyOf = (sMonth: string): string => (sSpan.value === 'year' ? sMonth.slice(0, 4) : sMonth)
const bBack = computed(() => sSpan.value !== 'all' && keyOf(sAnchor.value) > keyOf(sFirst.value.slice(0, 7)))
const bNext = computed(() => sSpan.value !== 'all' && keyOf(sAnchor.value) < keyOf(today().slice(0, 7)))
const sPeriod = computed(() => (sSpan.value === 'all' ? 'Desde el principio' : sSpan.value === 'year' ? sAnchor.value.slice(0, 4) : sayMonth(sAnchor.value)))

const oSum = computed(() => summarize(oDoc.value, oLedger.value, periodFor(sSpan.value, sAnchor.value, sFirst.value)))
const oBefore = computed(() => (bBack.value ? summarize(oDoc.value, oLedger.value, periodFor(sSpan.value, step(-1), sFirst.value)) : null))
const sAgainst = computed(() => {
  if (!oBefore.value?.sales) return ''
  const iMore = oSum.value.profit - oBefore.value.profit
  const sWhen = sSpan.value === 'year' ? step(-1).slice(0, 4) : sayMonth(step(-1)).split(' ')[0].toLowerCase()
  return iMore === 0 ? `Lo mismo que en ${sWhen}.` : `${sayMoney(Math.abs(iMore))} ${iMore > 0 ? 'más' : 'menos'} que en ${sWhen}.`
})
const fMargin = computed(() => (oSum.value.income ? (oSum.value.profit / oSum.value.income) * 100 : 0))
const oWorth = computed(() => shelfWorth(oDoc.value, oLedger.value))
const aWays = computed(() => ([['cash', 'Efectivo', oSum.value.cash], ['bizum', 'Bizum', oSum.value.bizum], ['debt', 'Te lo deben', oSum.value.owed], ['cost', 'Sin apuntar', oSum.value.unsaid]] as [string, string, number][]).filter(([, , iAmount]) => iAmount > 0))
const aBest = computed(() => oSum.value.best.slice(0, 6))
const iMost = computed(() => Math.max(1, ...aBest.value.map((oItem) => oItem.profit)))
const aOut = computed(() => runningOut(oDoc.value, oLedger.value).slice(0, 5))
const aStill = computed(() => notMoving(oDoc.value, oLedger.value).slice(0, 5))
</script>

<template>
  <div class="view">
    <div class="period">
      <SegmentedControl v-model="sSpan" :options="aSpans" label="Periodo" small />
      <div class="which">
        <button v-if="sSpan !== 'all'" type="button" class="icon-button" aria-label="Anterior" :disabled="!bBack" @click="sAnchor = step(-1)"><AppIcon name="back" /></button>
        <h2 aria-live="polite">{{ sPeriod }}</h2>
        <button v-if="sSpan !== 'all'" type="button" class="icon-button" aria-label="Siguiente" :disabled="!bNext" @click="sAnchor = step(1)"><AppIcon name="next" /></button>
      </div>
    </div>

    <section class="panel main">
      <p class="profit"><span>Beneficio</span><b class="figure"><RollNumber :value="sayMoney(oSum.profit)" /></b></p>
      <p v-if="oSum.sales" class="told">Has vendido {{ sayUnits(oSum.units) }} por <b>{{ sayMoney(oSum.income) }}</b>, que te habían costado <b>{{ sayMoney(oSum.cost) }}</b>. Te quedas con el {{ Math.round(fMargin) }} %. {{ sAgainst }}</p>
      <p v-else class="told">Sin ventas. {{ sAgainst }}</p>
      <ProfitChart v-if="oSum.sales" :series="oSum.series" :label="`Ventas de ${sPeriod.toLowerCase()}`" />
      <p v-if="oSum.losses > 0" class="hint">Aparte, {{ sayMoney(oSum.losses) }} en unidades rotas, regaladas o para ti.</p>
    </section>

    <section v-if="aWays.length" class="panel">
      <h3>Cómo te pagan</h3>
      <div class="ways" aria-hidden="true"><i v-for="[sWay, , iAmount] in aWays" :key="sWay" :style="{ flexGrow: iAmount, background: `var(--${sWay})` }"></i></div>
      <ul class="legend"><li v-for="[sWay, sLabel, iAmount] in aWays" :key="sWay"><i :style="{ background: `var(--${sWay})` }"></i>{{ sLabel }}<b class="figure">{{ sayMoney(iAmount) }}</b></li></ul>
      <p v-if="oSum.extra" class="hint">{{ sayMoney(oSum.extra) }} vienen del recargo de Bizum.</p>
    </section>

    <section class="panel">
      <h3>En la estantería</h3>
      <p v-if="oWorth.units" class="told">Tienes {{ sayUnits(oWorth.units) }} que te costaron <b>{{ sayMoney(oWorth.cost) }}</b>. Si lo vendes todo en efectivo serán <b>{{ sayMoney(oWorth.price) }}</b>, {{ sayMoney(oWorth.price - oWorth.cost) }} de beneficio.</p>
      <p v-else class="hint">No queda nada por vender.</p>
      <p v-if="oSum.spent" class="hint">En compras, {{ saySigned(-oSum.spent) }} en este periodo.</p>
    </section>

    <section v-if="aBest.length" class="panel">
      <h3>Lo que más deja</h3>
      <ol class="best">
        <li v-for="oItem in aBest" :key="oItem.product">
          <ProductPhoto class="mini" :photo="oDoc.products[oItem.product]?.photo" :name="nameOf(oDoc, oItem.product)" />
          <span class="best-what"><b>{{ nameOf(oDoc, oItem.product) }}</b><small>{{ sayUnits(oItem.units) }}</small><i :style="{ width: `${Math.max(1, (oItem.profit / iMost) * 100)}%` }"></i></span>
          <b class="figure">{{ sayMoney(oItem.profit) }}</b>
        </li>
      </ol>
    </section>

    <section v-if="aOut.length" class="panel">
      <h3>Se acaba pronto</h3>
      <ul class="watch">
        <li v-for="oItem in aOut" :key="oItem.product.id"><button type="button" @click="openSheet('product', { id: oItem.product.id }, from($event))"><ProductPhoto class="mini" :photo="oItem.product.photo" :name="oItem.product.name" /><span><b>{{ oItem.product.name }}</b><small>{{ plural(oItem.units, 'queda', 'quedan') }}, para {{ oItem.days < 1 ? 'hoy' : `unos ${plural(oItem.days, 'día')}` }} al ritmo de este mes</small></span></button></li>
      </ul>
    </section>
    <section v-if="aStill.length" class="panel">
      <h3>No se mueve</h3>
      <ul class="watch">
        <li v-for="oItem in aStill" :key="oItem.product.id"><button type="button" @click="openSheet('product', { id: oItem.product.id }, from($event))"><ProductPhoto class="mini" :photo="oItem.product.photo" :name="oItem.product.name" /><span><b>{{ oItem.product.name }}</b><small>{{ plural(oItem.units, 'queda', 'quedan') }}, {{ oItem.days }} días sin venderse</small></span></button></li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.view { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; }
.period { display: grid; gap: 4px; }
.which { display: flex; align-items: center; justify-content: space-between; min-height: var(--touch); }
.which h2 { font-size: var(--t-title); }
.which .icon-button:disabled { opacity: 0.3; }
.which .icon-button:first-child { margin-left: -12px; }
.which .icon-button:last-child { margin-right: -12px; }
.panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; padding: var(--s-2); border-radius: var(--r-panel); background: var(--paper); }
.main { gap: var(--s-2); }
.profit { display: grid; }
.profit > span { font-weight: 640; }
.profit b { font-size: clamp(4rem, 19vw, 6rem); margin-left: -2px; }
.told { text-wrap: pretty; max-width: 60ch; }
.told b { font-weight: 720; white-space: nowrap; }
.ways { display: flex; gap: 2px; height: 20px; }
.ways i { min-width: 4px; }
.ways i:first-child { border-radius: 4px 0 0 4px; }
.ways i:last-child { border-radius: 0 4px 4px 0; }
.ways i:only-child { border-radius: 4px; }
.legend { display: grid; gap: 2px; }
.legend li { display: flex; align-items: center; gap: var(--s-1); min-height: 28px; }
.legend i { width: 12px; height: 12px; border-radius: 3px; }
.legend b { margin-left: auto; font-size: 1.375rem; }
.mini { width: 36px; border-radius: 5px; }
.best li { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: var(--s-1) 0; }
.best > li + li, .watch li + li { border-top: 1px solid var(--line); }
.best li > .figure { font-size: 1.5rem; }
.best-what { display: grid; line-height: 1.2; }
.best-what b, .watch b { font-weight: 660; }
.best-what i { height: 8px; margin-top: 6px; border-radius: 0 4px 4px 0; background: var(--ink); transition: width var(--time-soft) var(--ease-soft); }
small { font-size: var(--t-small); color: var(--ink-soft); }
.watch button { display: grid; grid-template-columns: 36px minmax(0, 1fr); align-items: center; gap: 12px; width: 100%; padding: var(--s-1) 0; line-height: 1.25; border-radius: 6px; }
.watch span { display: grid; }
@media (hover: hover) and (pointer: fine) { .watch button:hover b { text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; } }
@media (min-width: 1000px) {
  .view { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2); }
  .period { grid-column: 1 / -1; grid-template-columns: 320px auto; justify-content: space-between; align-items: center; }
  .which { gap: var(--s-1); }
  .panel { padding: var(--s-3); }
  .main { grid-column: 1 / -1; }
}
</style>

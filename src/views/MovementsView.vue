<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dayOf, sayDay } from '../domain/dates'
import { inOrder } from '../domain/ledger'
import { sayMoney } from '../domain/money'
import type { Movement } from '../domain/types'
import { store } from '../lib/store'
import { from, openSheet, sMovesFilter, type MovesFilter } from '../lib/ui'
import AppIcon from '../components/atoms/AppIcon.vue'
import ChipRow from '../components/molecules/ChipRow.vue'
import MovementRow from '../components/molecules/MovementRow.vue'

const PAGE = 60
const { oDoc, oLedger } = store
const iShown = ref(PAGE)
watch(sMovesFilter, () => (iShown.value = PAGE))

const isIn = (oMovement: Movement, sFilter: MovesFilter): boolean =>
  sFilter === 'all' || (sFilter === 'owed' ? oMovement.kind === 'sale' && !oMovement.paid : sFilter === 'other' ? oMovement.kind === 'adjust' || oMovement.kind === 'cash' : oMovement.kind === sFilter)
const aAll = computed(() => inOrder(oDoc.value).reverse())
const aFound = computed(() => aAll.value.filter((oMovement) => isIn(oMovement, sMovesFilter.value)))
const aFilters = computed(() => ([['all', 'Todo'], ['sale', 'Ventas'], ['owed', 'Por cobrar'], ['purchase', 'Compras'], ['other', 'Ajustes']] as [MovesFilter, string][])
  .map(([sValue, sLabel]) => ({ value: sValue, label: sLabel, count: sValue === 'owed' ? aAll.value.filter((oMovement) => isIn(oMovement, 'owed')).length || undefined : undefined })))
const aDays = computed(() => {
  const mDays = new Map<string, Movement[]>()
  for (const oMovement of aFound.value.slice(0, iShown.value)) {
    const sDay = dayOf(oMovement.at)
    if (!mDays.has(sDay)) mDays.set(sDay, [])
    mDays.get(sDay)!.push(oMovement)
  }
  return [...mDays].map(([sDay, aMovements]) => ({ day: sDay, movements: aMovements, sold: aMovements.reduce((iSum, oMovement) => iSum + (oMovement.kind === 'sale' ? (oLedger.value.sales.get(oMovement.id)?.total ?? 0) : 0), 0) }))
})
const purchase = (oEvent: Event): void =>
  openSheet('movement', { isNew: true, draft: { id: crypto.randomUUID(), kind: 'purchase', at: new Date().toISOString(), note: '', lines: [], method: 'cash' } }, from(oEvent))
</script>

<template>
  <div class="view">
    <p class="money">
      Tienes <button type="button" class="word figure" aria-haspopup="dialog" @click="openSheet('cash', {}, from($event))">{{ sayMoney(oLedger.cash) }}</button> en efectivo<template v-if="oLedger.owed"> y te deben <button type="button" class="word figure is-owed" @click="sMovesFilter = 'owed'">{{ sayMoney(oLedger.owed) }}</button></template>.
    </p>
    <button type="button" class="button button--main buy" @click="purchase"><AppIcon name="box" />Apuntar compra</button>
    <ChipRow v-model="sMovesFilter" :options="aFilters" label="Filtrar los movimientos" />

    <section v-for="oDay in aDays" :key="oDay.day" class="day">
      <header><h2>{{ sayDay(oDay.day) }}</h2><span v-if="oDay.sold" class="hint">{{ sayMoney(oDay.sold) }} en ventas</span></header>
      <ul><MovementRow v-for="oMovement in oDay.movements" :key="oMovement.id" :movement="oMovement" /></ul>
    </section>
    <button v-if="aFound.length > iShown" type="button" class="button button--line" @click="iShown += PAGE">Ver más antiguos</button>
    <p v-if="!aFound.length" class="hint none">{{ sMovesFilter === 'owed' ? 'Nadie te debe nada.' : 'Aún no hay nada apuntado. Las ventas se hacen en Stock, tocando la foto de lo que vendes.' }}</p>
  </div>
</template>

<style scoped>
.view { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-2); align-content: start; }
.money { font-size: 1.375rem; line-height: 1.5; text-wrap: pretty; }
.money .word { font-size: 2rem; line-height: 1; }
.is-owed { color: var(--debt); }
.buy { justify-self: start; }
.day { padding: var(--s-2); border-radius: var(--r-panel); background: var(--paper); }
.day header { display: flex; align-items: baseline; justify-content: space-between; gap: var(--s-2); margin-bottom: 4px; }
.day h2 { font-size: 1.5rem; }
.none { padding: var(--s-3) 0; max-width: 44ch; }
@media (min-width: 720px) { .day { padding: 20px var(--s-3); } }
</style>

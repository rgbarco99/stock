<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dayOf, sayDay } from '../domain/dates'
import { inOrder, moneyOf } from '../domain/ledger'
import { sayMoney, saySigned } from '../domain/money'
import type { Movement } from '../domain/types'
import { store } from '../lib/store'
import { from, openSheet, sMovesFilter, type MovesFilter } from '../lib/ui'
import AppIcon from '../components/atoms/AppIcon.vue'
import RollNumber from '../components/atoms/RollNumber.vue'
import ChipRow from '../components/molecules/ChipRow.vue'
import MovementRow from '../components/molecules/MovementRow.vue'

const PAGE = 60
const { oDoc, oLedger } = store
const iShown = ref(PAGE)
watch(sMovesFilter, () => (iShown.value = PAGE))

const iBalance = computed(() => oLedger.value.earned - oLedger.value.spent)
const toneOf = (iMoney: number): string => (iMoney > 0 ? 'is-in' : iMoney < 0 ? 'is-out' : '')

const isIn = (oMovement: Movement, sFilter: MovesFilter): boolean =>
  sFilter === 'all' || (sFilter === 'owed' ? oMovement.kind === 'sale' && !oMovement.paid : oMovement.kind === sFilter)
const aAll = computed(() => inOrder(oDoc.value).reverse())
const aFound = computed(() => aAll.value.filter((oMovement) => isIn(oMovement, sMovesFilter.value)))
const aFilters = computed(() => ([['all', 'Todo'], ['sale', 'Ventas'], ['owed', 'Por cobrar'], ['purchase', 'Compras'], ['adjust', 'Ajustes']] as [MovesFilter, string][])
  .map(([sValue, sLabel]) => ({ value: sValue, label: sLabel, count: sValue === 'owed' ? aAll.value.filter((oMovement) => isIn(oMovement, 'owed')).length || undefined : undefined })))
const aDays = computed(() => {
  const mDays = new Map<string, Movement[]>()
  for (const oMovement of aFound.value.slice(0, iShown.value)) {
    const sDay = dayOf(oMovement.at)
    if (!mDays.has(sDay)) mDays.set(sDay, [])
    mDays.get(sDay)!.push(oMovement)
  }
  return [...mDays].map(([sDay, aMovements]) => ({ day: sDay, movements: aMovements, money: aMovements.reduce((iSum, oMovement) => iSum + moneyOf(oMovement), 0) }))
})
const purchase = (oEvent: Event): void =>
  openSheet('movement', { isNew: true, draft: { id: crypto.randomUUID(), kind: 'purchase', at: new Date().toISOString(), note: '', lines: [], method: 'cash' } }, from(oEvent))
</script>

<template>
  <div class="view">
    <section class="balance" aria-label="Saldo">
      <p class="balance-now"><span>Saldo</span><b class="figure" :class="toneOf(iBalance)"><RollNumber :value="saySigned(iBalance)" /></b></p>
      <p class="balance-why">
        Has cobrado <b class="is-in">{{ sayMoney(oLedger.earned) }}</b> y has gastado <b class="is-out">{{ sayMoney(oLedger.spent) }}</b> en compras.
        <template v-if="oLedger.owed">Aún te deben <button type="button" class="word" @click="sMovesFilter = 'owed'">{{ sayMoney(oLedger.owed) }}</button>.</template>
      </p>
      <button type="button" class="button button--main" @click="purchase"><AppIcon name="box" />Apuntar compra</button>
    </section>
    <ChipRow v-model="sMovesFilter" :options="aFilters" label="Filtrar los movimientos" />

    <section v-for="oDay in aDays" :key="oDay.day" class="day">
      <header><h2>{{ sayDay(oDay.day) }}</h2><span v-if="oDay.money && oDay.movements.length > 1" class="day-money figure" :class="toneOf(oDay.money)"><span class="sr-only">Saldo del día: </span>{{ saySigned(oDay.money) }}</span></header>
      <ul><MovementRow v-for="oMovement in oDay.movements" :key="oMovement.id" :movement="oMovement" /></ul>
    </section>
    <button v-if="aFound.length > iShown" type="button" class="button button--line" @click="iShown += PAGE">Ver más antiguos</button>
    <p v-if="!aFound.length" class="hint none">{{ sMovesFilter === 'owed' ? 'Nadie te debe nada.' : 'Aún no hay nada apuntado. Las ventas se hacen en Stock, tocando la foto de lo que vendes.' }}</p>
  </div>
</template>

<style scoped>
.view { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; }
.balance { display: grid; gap: 12px; margin-bottom: 4px; }
.balance-now { display: grid; }
.balance-now > span { font-weight: 640; }
.balance-now b { font-size: clamp(3.5rem, 17vw, 5rem); margin-left: -2px; }
.balance-why { text-wrap: pretty; }
.balance-why b { font-weight: 720; white-space: nowrap; }
.balance .button { justify-self: start; }
.is-in { color: var(--money-in); }
.is-out { color: var(--money-out); }
.day { padding: var(--s-2) var(--s-2) var(--s-1); border-radius: var(--r-panel); background: var(--paper); }
.day header { display: flex; align-items: baseline; justify-content: space-between; gap: var(--s-2); margin-bottom: 4px; }
.day h2 { font-size: 1.5rem; }
.day-money { font-size: 1.25rem; }
.none { padding: var(--s-3) 0; max-width: 44ch; }
@media (min-width: 720px) {
  .day { padding: 20px var(--s-3) 12px; }
  .balance { grid-template-columns: auto minmax(0, 1fr) auto; align-items: end; column-gap: var(--s-4); margin-bottom: var(--s-1); }
  .balance-why { max-width: 40ch; padding-bottom: 6px; }
  .balance .button { margin-bottom: 4px; }
}
</style>

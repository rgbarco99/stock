<script setup lang="ts">
/* Any movement, new or already written: a sale, a purchase or a correction. */
import { computed, reactive, ref, watch } from 'vue'
import { dayOf, momentOn, today } from '../../domain/dates'
import { extraFor, linesTotal, unitsOf } from '../../domain/ledger'
import { sayMoney } from '../../domain/money'
import type { AdjustReason, Line, Method, Movement } from '../../domain/types'
import { mReasons, sayTitle } from '../../domain/words'
import { notifyUndo } from '../../lib/notice'
import { store, type Draft } from '../../lib/store'
import HoldButton from '../atoms/HoldButton.vue'
import MoneyInput from '../atoms/MoneyInput.vue'
import CustomerPicker from '../molecules/CustomerPicker.vue'
import LinesEditor from '../molecules/LinesEditor.vue'
import SegmentedControl from '../molecules/SegmentedControl.vue'

const oProps = defineProps<{ draft: Draft<Movement>; isNew: boolean }>()
const oEmit = defineEmits<{ done: [] }>()
const oStart = oProps.draft
type Way = Method | 'owed' | 'none'

/** Units that leave are written with a minus, but nobody thinks of «−2 gifts» */
const iSign = oStart.kind === 'adjust' && oStart.lines.every((oLine) => oLine.units < 0) ? -1 : 1
const aLines = ref<Line[]>(oStart.lines.map((oLine) => ({ ...oLine, units: oLine.units * iSign })))
const oForm = reactive({
  day: dayOf(oStart.at), note: oStart.note,
  customer: oStart.kind === 'purchase' ? null : oStart.customer,
  way: (oStart.kind === 'sale' && !oStart.paid ? 'owed' : oStart.kind === 'sale' || oStart.kind === 'purchase' ? (oStart.method ?? 'none') : 'none') as Way,
  extra: oStart.kind === 'sale' ? oStart.extra : 0,
  reason: (oStart.kind === 'adjust' ? oStart.reason : 'count') as AdjustReason,
})
const aWays = computed<{ value: Way; label: string }[]>(() => [
  { value: 'cash', label: 'Cash' }, { value: 'bizum', label: 'Bizum' },
  ...(oStart.kind === 'sale' ? [{ value: 'owed' as const, label: 'Lo debe' }] : []),
  // Only where nobody wrote it down: a new one always says how
  ...(oStart.kind === 'purchase' || (oStart.kind === 'sale' && oStart.paid && !oStart.method) ? [{ value: 'none' as const, label: oStart.kind === 'purchase' ? 'Otro' : 'No sé' }] : []),
])
const iUnits = computed(() => unitsOf(aLines.value))
// The extra follows the way of paying and the units, until it is changed by hand
watch([() => oForm.way, iUnits], () => {
  if (oStart.kind === 'sale') oForm.extra = extraFor(store.oSettings.value, oForm.way === 'bizum' ? 'bizum' : null, iUnits.value)
})
const iTotal = computed(() => linesTotal(aLines.value) + (oStart.kind === 'sale' ? oForm.extra : 0))
const sError = ref('')

const build = (): Draft<Movement> => {
  const oBase = { id: oStart.id, note: oForm.note.trim(), at: oForm.day === dayOf(oStart.at) ? oStart.at : momentOn(oForm.day), ...(oStart.origin ? { origin: oStart.origin } : {}) }
  const sMethod = oForm.way === 'cash' || oForm.way === 'bizum' ? oForm.way : null
  if (oStart.kind === 'purchase') return { ...oBase, kind: 'purchase', lines: aLines.value, method: sMethod }
  if (oStart.kind === 'adjust') return { ...oBase, kind: 'adjust', lines: aLines.value.map((oLine) => ({ ...oLine, units: oLine.units * iSign })), reason: oForm.reason, customer: oForm.reason === 'gift' ? oForm.customer : null }
  return { ...oBase, kind: 'sale', lines: aLines.value, customer: oForm.customer, paid: oForm.way !== 'owed', method: sMethod, extra: oForm.way === 'owed' ? 0 : oForm.extra }
}
const refuse = (oShort: ReturnType<typeof store.shortWith>): boolean => {
  if (oShort) sError.value = `No cuadra: de ${oShort.product.name} solo quedan ${Math.max(0, oShort.units)}.`
  return !!oShort
}
const save = async (): Promise<void> => {
  sError.value = ''
  if (!aLines.value.length) return void (sError.value = 'Elige al menos un producto.')
  if (oStart.kind === 'sale' && oForm.way === 'owed' && !oForm.customer) return void (sError.value = 'Elige quién te lo debe.')
  if (!oForm.day) return void (sError.value = 'Falta el día.')
  const oNew = build()
  if (refuse(store.shortWith(oStart.id, oNew))) return
  await store.saveMovement(oNew)
  oEmit('done')
}
const remove = async (): Promise<void> => {
  sError.value = ''
  if (refuse(store.shortWith(oStart.id, null))) return void (sError.value += ' Esas unidades ya se han vendido.')
  const oGone = store.oDoc.value.movements[oStart.id]
  await store.drop('movements', oStart.id)
  oEmit('done')
  notifyUndo(`Borrado: ${sayTitle(store.oDoc.value, oGone)}`, () => store.saveMovement(oGone))
}
</script>

<template>
  <form class="stack movement" @submit.prevent="save">
    <LinesEditor v-model="aLines" :kind="oStart.kind" />

        <div v-if="oStart.kind === 'sale' || oStart.kind === 'purchase'" class="field"><span>{{ oStart.kind === 'sale' ? 'Cómo paga' : 'Pagado con' }}</span><SegmentedControl v-model="oForm.way" :options="aWays" label="Forma de pago" small /></div>
    <fieldset v-if="oStart.kind === 'adjust'" class="reasons">
      <legend class="label">Motivo</legend>
      <label v-for="(sReason, sKey) in mReasons" :key="sKey" class="check"><input v-model="oForm.reason" type="radio" name="movement-reason" :value="sKey" /><span>{{ sReason }}</span></label>
    </fieldset>
    <div v-if="oStart.kind === 'sale' || (oStart.kind === 'adjust' && oForm.reason === 'gift')" class="field"><span>{{ oStart.kind === 'sale' ? 'Cliente' : 'Para quién' }}</span><CustomerPicker v-model="oForm.customer" /></div>
    <div class="pair">
      <label class="field"><span>Día</span><input v-model="oForm.day" class="input" type="date" :max="today()" /></label>
      <MoneyInput v-if="oStart.kind === 'sale' && oForm.way === 'bizum'" v-model="oForm.extra" label="Extra por Bizum" />
    </div>
    <label class="field"><span>Nota</span><input v-model="oForm.note" class="input" maxlength="120" autocomplete="off" /></label>

    <p v-if="oStart.kind === 'sale' || oStart.kind === 'purchase'" class="total"><span>Total</span><b class="figure">{{ sayMoney(iTotal) }}</b></p>
    <p v-if="sError" class="form-error" role="alert">{{ sError }}</p>
    <div class="end">
      <button type="submit" class="button button--main">{{ isNew ? 'Apuntar' : 'Guardar' }}</button>
      <HoldButton v-if="!isNew" @confirm="remove" />
    </div>
  </form>
</template>

<style scoped>
.movement { gap: 20px; }
.reasons { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 var(--s-2); }
.reasons .check { min-height: var(--touch); }
.total { display: flex; align-items: baseline; justify-content: space-between; padding-top: var(--s-2); border-top: 1px solid var(--line); font-weight: 640; }
.total b { font-size: var(--t-display); }
.end { display: grid; grid-template-columns: 1fr auto; gap: var(--s-1); }
.end > :only-child { grid-column: 1 / -1; }
</style>

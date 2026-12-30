<script setup lang="ts">
/* The notes in hand. The figure comes from the movements; counting puts it right. */
import { computed, reactive, ref } from 'vue'
import { sayMoney, type Cents } from '../../domain/money'
import { notifyUndo } from '../../lib/notice'
import { store } from '../../lib/store'
import MoneyInput from '../atoms/MoneyInput.vue'
import SegmentedControl from '../molecules/SegmentedControl.vue'

const oEmit = defineEmits<{ done: [] }>()
type Way = 'out' | 'in' | 'count'
const aWays: { value: Way; label: string }[] = [{ value: 'out', label: 'Sacar' }, { value: 'in', label: 'Meter' }, { value: 'count', label: 'Contar' }]
const iNow = computed(() => store.oLedger.value.cash)
const oForm = reactive({ way: (Object.values(store.oDoc.value.movements).some((oMovement) => oMovement.kind === 'cash') ? 'out' : 'count') as Way, amount: null as Cents | null, note: '' })
const sError = ref('')
const iAfter = computed(() => (oForm.amount === null ? null : oForm.way === 'count' ? oForm.amount : iNow.value + (oForm.way === 'in' ? oForm.amount : -oForm.amount)))

const save = async (): Promise<void> => {
  if (iAfter.value === null) return void (sError.value = 'Escribe cuánto.')
  const iAmount = iAfter.value - iNow.value
  oEmit('done')
  if (!iAmount) return
  const sId = crypto.randomUUID()
  await store.saveMovement({ id: sId, kind: 'cash', at: new Date().toISOString(), note: oForm.note.trim(), amount: iAmount, reason: oForm.way })
  notifyUndo(`Ahora tienes ${sayMoney(iAfter.value)} en efectivo`, () => store.drop('movements', sId))
}
</script>

<template>
  <form class="stack" @submit.prevent="save">
    <p>Según lo apuntado tienes <b class="figure now">{{ sayMoney(iNow) }}</b></p>
    <SegmentedControl v-model="oForm.way" :options="aWays" label="Qué haces con el efectivo" />
    <MoneyInput v-model="oForm.amount" :label="oForm.way === 'count' ? 'Lo que has contado' : 'Cuánto'" />
    <label v-if="oForm.way !== 'count'" class="field"><span>Para qué, si quieres</span><input v-model="oForm.note" class="input" maxlength="80" autocomplete="off" /></label>
    <p v-if="sError && iAfter === null" class="form-error" role="alert">{{ sError }}</p>
    <button type="submit" class="button button--main">{{ iAfter === null ? 'Guardar' : `Dejarlo en ${sayMoney(iAfter)}` }}</button>
  </form>
</template>

<style scoped>
.now { font-size: 1.5rem; }
</style>

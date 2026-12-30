<script setup lang="ts">
/* A customer: what they usually take, what they owe and everything they have bought. */
import { computed, reactive, ref } from 'vue'
import { dayOf, sayAgo, sayShort } from '../../domain/dates'
import { customerFacts, plain } from '../../domain/ledger'
import { sayMoney } from '../../domain/money'
import type { Adjustment, Sale } from '../../domain/types'
import { nameOf, sayUnits } from '../../domain/words'
import { notifyUndo } from '../../lib/notice'
import { store } from '../../lib/store'
import HoldButton from '../atoms/HoldButton.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'
import MovementRow from '../molecules/MovementRow.vue'

const oProps = defineProps<{ id: string | null }>()
const oEmit = defineEmits<{ done: [] }>()
const oDoc = store.oDoc
const oKnown = computed(() => (oProps.id ? oDoc.value.customers[oProps.id] : undefined))
const oFacts = computed(() => customerFacts(oDoc.value, store.oLedger.value).find((oItem) => oItem.customer.id === oProps.id))
/** What they have bought and what they have been given. What they owe goes first. */
const isOwed = (oMovement: Sale | Adjustment): boolean => oMovement.kind === 'sale' && !oMovement.paid
const aSales = computed(() => (Object.values(oDoc.value.movements).filter((oMovement) => oMovement.kind !== 'purchase' && oMovement.customer === oProps.id) as (Sale | Adjustment)[]).sort((oOne, oOther) => Number(isOwed(oOther)) - Number(isOwed(oOne)) || oOther.at.localeCompare(oOne.at)))
const oForm = reactive({ name: oKnown.value?.name ?? '', note: oKnown.value?.note ?? '' })
const sError = ref('')
const oSame = computed(() => Object.values(oDoc.value.customers).find((oCustomer) => oCustomer.id !== oProps.id && plain(oCustomer.name) === plain(oForm.name)))

/** Two entries that are the same person: the purchases of this one go to the other. */
const join = async (): Promise<void> => {
  const oGone = oKnown.value!
  const oStays = oSame.value!
  const aMoved = aSales.value.map((oSale) => ({ ...oSale }))
  oEmit('done')
  for (const oSale of aMoved) await store.saveMovement({ ...oSale, customer: oStays.id })
  await store.drop('customers', oGone.id)
  notifyUndo(`${oGone.name} y ${oStays.name} ya son la misma persona`, async () => {
    await store.saveCustomer(oGone)
    for (const oSale of aMoved) await store.saveMovement(oSale)
  })
}

const save = async (): Promise<void> => {
  const sName = oForm.name.trim()
  sError.value = !sName ? 'Ponle un nombre.' : oSame.value ? `Ya hay alguien que se llama ${oSame.value.name}.` : ''
  if (sError.value) return
  await store.saveCustomer({ ...(oKnown.value ?? { id: crypto.randomUUID() }), name: sName, note: oForm.note.trim() })
  oEmit('done')
}
const remove = async (): Promise<void> => {
  const oBefore = oKnown.value!
  oEmit('done')
  await store.drop('customers', oBefore.id)
  notifyUndo(`Borrado: ${oBefore.name}`, () => store.saveCustomer(oBefore))
}
</script>

<template>
  <form class="stack customer" @submit.prevent="save">
    <p v-if="oFacts?.sales" class="facts">Ha comprado {{ sayUnits(oFacts.units) }} por <b>{{ sayMoney(oFacts.spent) }}</b>, y te ha dejado <b>{{ sayMoney(oFacts.profit) }}</b> de beneficio. La última vez, {{ sayAgo(dayOf(oFacts.last!)) }}.<template v-if="oFacts.owed"> Te debe <b class="owed">{{ sayMoney(oFacts.owed) }}</b>.</template></p>
    <div v-if="oFacts?.usual.length">
      <h3>Lo que suele llevarse</h3>
      <ul class="usual">
        <li v-for="oItem in oFacts.usual.slice(0, 4)" :key="oItem.product"><ProductPhoto :photo="oDoc.products[oItem.product]?.photo" :name="nameOf(oDoc, oItem.product)" /><b>{{ nameOf(oDoc, oItem.product) }}</b><small>{{ sayUnits(oItem.units) }}</small></li>
      </ul>
    </div>
    <div class="pair">
      <label class="field"><span>Nombre</span><input v-model="oForm.name" class="input" maxlength="40" autocomplete="off" autocapitalize="words" /></label>
      <label class="field"><span>Nota</span><input v-model="oForm.note" class="input" maxlength="120" autocomplete="off" /></label>
    </div>
    <p v-if="sError" class="form-error" role="alert">{{ sError }}</p>
    <p v-if="oKnown && oSame" class="hint">Si {{ oKnown.name }} y {{ oSame.name }} son la misma persona, puedes juntar sus compras.</p>
    <div class="row">
      <button v-if="oKnown && oSame" type="button" class="button button--main" @click="join">Juntar con {{ oSame.name }}</button>
      <button v-else type="submit" class="button button--main">{{ oKnown ? 'Guardar' : 'Añadir cliente' }}</button>
      <HoldButton v-if="oKnown && !aSales.length" @confirm="remove" />
    </div>
    <div v-if="aSales.length">
      <h3>Sus compras</h3>
      <ul><MovementRow v-for="oSale in aSales" :key="oSale.id" :movement="oSale" hide-customer :when="sayShort(dayOf(oSale.at))" /></ul>
    </div>
  </form>
</template>

<style scoped>
.customer { gap: var(--s-3); }
.facts { text-wrap: pretty; }
.facts b { font-weight: 720; }
.owed { color: var(--debt); }
.usual { display: grid; grid-template-columns: repeat(4, minmax(0, 88px)); gap: 12px; margin-top: 12px; }
.usual li { display: grid; gap: 2px; align-content: start; line-height: 1.15; }
.usual b { margin-top: 4px; font-size: var(--t-small); font-weight: 640; overflow-wrap: anywhere; }
.usual small { font-size: 0.875rem; color: var(--ink-soft); }
</style>

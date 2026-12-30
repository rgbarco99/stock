<script setup lang="ts">
/* What is leaving the shelf. The two ways of paying are the buttons that finish it, each with what
   it comes to: choosing and confirming are the same tap. */
import { computed, ref, watch } from 'vue'
import { sayMoney } from '../../domain/money'
import type { Method } from '../../domain/types'
import { customerName, nameOf, sayLines, sayUnits } from '../../domain/words'
import { unitsLeft } from '../../domain/ledger'
import { notifyUndo } from '../../lib/notice'
import { store } from '../../lib/store'
import { ticket } from '../../lib/ticket'
import { tick } from '../../motion/spring'
import AppIcon from '../atoms/AppIcon.vue'
import MoneyInput from '../atoms/MoneyInput.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'
import RollNumber from '../atoms/RollNumber.vue'
import StepperInput from '../atoms/StepperInput.vue'
import CustomerPicker from '../molecules/CustomerPicker.vue'

defineProps<{ wide?: boolean }>()
const { oState, iUnits } = ticket
const oDoc = store.oDoc
const bOpen = ref(false)
const bAskWho = ref(false)
const oPicker = ref<InstanceType<typeof CustomerPicker>>()
const aThumbs = computed(() => oState.lines.slice(-3).map((oLine) => oDoc.value.products[oLine.product]).filter(Boolean))
watch(() => oState.customer, (sNew) => sNew && (bAskWho.value = false))

const charge = async (sMethod: Method | null): Promise<void> => {
  if (sMethod === null && !oState.customer) {
    bAskWho.value = true
    oPicker.value?.focus()
    return
  }
  tick(18)
  const oSale = await ticket.charge(sMethod)
  const sWho = customerName(oDoc.value, oSale.customer)
  const sTotal = sayMoney(store.oLedger.value.sales.get(oSale.id)?.total ?? 0)
  notifyUndo(sMethod ? `Vendido${sWho ? ` a ${sWho}` : ''}: ${sTotal} ${sMethod === 'cash' ? 'en cash' : 'por Bizum'}` : `Apuntado: ${sWho} te debe ${sTotal}`, () => store.drop('movements', oSale.id))
}
const give = async (): Promise<void> => {
  tick(18)
  const oGift = await ticket.give()
  const sWho = customerName(oDoc.value, oGift.customer)
  notifyUndo(`Regalado${sWho ? ` a ${sWho}` : ''}: ${sayLines(oDoc.value, oGift.lines)}`, () => store.drop('movements', oGift.id))
}
</script>

<template>
  <section class="ticket" :class="{ 'ticket--wide': wide }" aria-label="Venta">
    <header class="ticket-head">
      <button type="button" class="ticket-sum" :aria-expanded="wide || bOpen" :disabled="wide" @click="bOpen = !bOpen">
        <span class="thumbs" data-ticket-target><ProductPhoto v-for="(oProduct, iIndex) in aThumbs" :key="oProduct.id" class="thumb" :style="{ '--i': iIndex }" :photo="oProduct.photo" :name="oProduct.name" /></span>
        <span class="ticket-what"><b>{{ sayUnits(iUnits) }}</b><small>{{ sayLines(oDoc, oState.lines) }}</small></span>
        <AppIcon v-if="!wide" name="chevron" class="ticket-chevron" :class="{ 'is-open': bOpen }" />
      </button>
      <button type="button" class="icon-button" aria-label="Vaciar la venta" @click="ticket.clear()"><AppIcon name="close" /></button>
    </header>

    <ul v-if="wide || bOpen" class="ticket-lines">
      <li v-for="oLine in oState.lines" :key="oLine.product">
        <b>{{ nameOf(oDoc, oLine.product) }}</b>
        <StepperInput small :model-value="oLine.units" :min="0" :max="unitsLeft(store.oLedger.value, oLine.product)" :label="nameOf(oDoc, oLine.product)" @update:model-value="ticket.setUnits(oLine.product, $event)" />
        <MoneyInput class="ticket-price" hide-label :model-value="oLine.price" :label="`Precio de ${nameOf(oDoc, oLine.product)}`" @update:model-value="ticket.setPrice(oLine.product, $event ?? 0)" />
      </li>
    </ul>

    <CustomerPicker ref="oPicker" v-model="oState.customer" />
    <p v-if="bAskWho" class="ticket-ask" role="alert">Elige quién te lo debe</p>

    <div class="pay">
      <button type="button" class="pay-way" @click="charge('cash')"><span><AppIcon name="cash" :size="20" />Cash</span><b class="figure"><RollNumber instant :value="sayMoney(ticket.totalBy('cash'))" /></b></button>
      <button type="button" class="pay-way" @click="charge('bizum')"><span><AppIcon name="phone" :size="20" />Bizum</span><b class="figure"><RollNumber instant :value="sayMoney(ticket.totalBy('bizum'))" /></b></button>
      <button type="button" class="pay-way pay-way--quiet" @click="charge(null)"><AppIcon name="clock" :size="22" />Me lo debe</button>
      <button type="button" class="pay-way pay-way--quiet" @click="give"><AppIcon name="gift" :size="22" />Regalo</button>
    </div>
  </section>
</template>

<style scoped>
.ticket { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-1); padding: 12px var(--edge) 12px; background: var(--paper); border-radius: var(--r-sheet) var(--r-sheet) 0 0; box-shadow: 0 -12px 32px -20px rgb(23 27 33 / 0.55), 0 -1px 0 var(--line); }
.ticket-head { display: flex; align-items: center; gap: var(--s-1); }
.ticket-head .icon-button { margin-right: -10px; color: var(--ink-soft); }
.ticket-sum { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: var(--touch); border-radius: var(--r-control); }
.thumbs { flex: none; display: flex; }
.thumb { width: 27px; border-radius: 4px; box-shadow: 0 0 0 1.5px var(--paper); }
.thumb + .thumb { margin-left: -14px; }
.ticket-what { display: grid; min-width: 0; line-height: 1.2; }
.ticket-what b { font-weight: 720; }
.ticket-what small { font-size: var(--t-small); color: var(--ink-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ticket-chevron { flex: none; margin-left: auto; color: var(--ink-soft); rotate: 180deg; transition: rotate var(--time-snappy) var(--ease-snappy); }
.ticket-chevron.is-open { rotate: 0deg; }
.ticket-lines { max-height: 34dvh; overflow-y: auto; overscroll-behavior: contain; }
.ticket-lines li { display: grid; grid-template-columns: minmax(0, 1fr) auto 92px; align-items: center; gap: var(--s-1); min-height: 56px; border-top: 1px solid var(--line); }
.ticket-lines b { font-weight: 640; line-height: 1.15; }
.ticket-price :deep(.input) { min-height: 40px; }
.ticket-ask { font-weight: 640; color: var(--debt); }
.pay { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-1); }
.pay-way { display: grid; align-content: center; justify-items: center; min-height: 64px; padding: 6px var(--s-1); border-radius: var(--r-control); background: var(--tag); color: var(--tag-ink); font-weight: 640; transition: transform var(--time-touch) var(--ease-soft), background-color var(--time-touch); }
.pay-way span:first-child { display: inline-flex; align-items: center; gap: 6px; line-height: 1.2; }
.pay-way b { font-size: 1.875rem; }
.pay-way:active { transform: scale(0.965); }
.pay-way--quiet { grid-auto-flow: column; justify-content: center; align-items: center; gap: var(--s-1); min-height: 44px; background: none; color: var(--ink); box-shadow: inset 0 0 0 1.5px var(--line); }
.ticket--wide { border-radius: var(--r-panel); padding: var(--s-2); box-shadow: var(--shadow-lift); --edge: 16px; gap: 12px; }
.ticket--wide .ticket-lines { max-height: 44vh; }
.ticket--wide .ticket-lines li { grid-template-columns: minmax(0, 1fr) auto 84px; }
.ticket--wide :deep(.picker) { flex-wrap: wrap; overflow: visible; }
@media (hover: hover) and (pointer: fine) {
  .pay-way:hover { background: var(--tag-hover); }
  .pay-way--quiet:hover { background: var(--paper-hover); }
}
</style>

<script setup lang="ts">
/* One line of the history: what, for whom, how it was paid and what it did to the balance.
   What is owed can be charged right here. */
import { computed, ref } from 'vue'
import { extraFor, linesTotal, moneyOf, unitsOf } from '../../domain/ledger'
import { sayMoney, saySigned } from '../../domain/money'
import type { Method, Movement } from '../../domain/types'
import { labelOf, nameOf, sayDetail, sayTitle } from '../../domain/words'
import { notifyUndo } from '../../lib/notice'
import { store } from '../../lib/store'
import { from, openSheet } from '../../lib/ui'
import AppIcon from '../atoms/AppIcon.vue'
import MoneyLabel from '../atoms/MoneyLabel.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'

const oProps = defineProps<{ movement: Movement; when?: string; hideCustomer?: boolean }>()
const bAsking = ref(false)
const oDoc = store.oDoc
const oProduct = computed(() => oDoc.value.products[oProps.movement.lines[0].product])
const bSeveral = computed(() => oProps.movement.kind === 'purchase' && oProps.movement.lines.length > 1)
const oLabel = computed(() => labelOf(oProps.movement))
const oAmount = computed<{ text: string; tone: string }>(() => {
  const oMovement = oProps.movement
  const iMoney = moneyOf(oMovement)
  if (iMoney) return { text: saySigned(iMoney), tone: iMoney > 0 ? 'in' : 'out' }
  if (oMovement.kind !== 'adjust') return { text: sayMoney(linesTotal(oMovement.lines)), tone: 'none' }
  const iUnits = unitsOf(oMovement.lines)
  return { text: `${iUnits > 0 ? '+' : '−'}${Math.abs(iUnits)} ud`, tone: 'none' }
})
/** In the page of a customer, their name on every line would say nothing. */
const sDetail = computed(() => {
  const oMovement = oProps.movement
  return [sayDetail(oDoc.value, oProps.hideCustomer && oMovement.kind !== 'purchase' ? { ...oMovement, customer: null } : oMovement), oProps.when].filter(Boolean).join(', ')
})

const extra = (sMethod: Method): number => (oProps.movement.kind === 'sale' ? extraFor(store.oSettings.value, sMethod, unitsOf(oProps.movement.lines)) : 0)
const due = (sMethod: Method): string => sayMoney(linesTotal(oProps.movement.lines) + extra(sMethod))
const charge = async (sMethod: Method): Promise<void> => {
  const oBefore = oProps.movement
  if (oBefore.kind !== 'sale') return
  bAsking.value = false
  const sTotal = due(sMethod)
  await store.saveMovement({ ...oBefore, paid: true, method: sMethod, extra: extra(sMethod) })
  notifyUndo(`Cobrado: ${sTotal} ${sMethod === 'cash' ? 'en cash' : 'por Bizum'}`, () => store.saveMovement(oBefore))
}
</script>

<template>
  <li class="move" :class="{ 'is-long': bSeveral }">
    <div class="move-line">
      <button type="button" class="move-main" data-morph="paper" @click="openSheet('movement', { draft: movement, isNew: false }, from($event))">
        <ProductPhoto class="move-photo" :photo="oProduct?.photo" :name="oProduct?.name ?? ''" />
        <span class="move-text">
          <b>{{ bSeveral ? `Compra de ${movement.lines.length} productos` : sayTitle(oDoc, movement) }}</b>
          <!-- What each unit cost, product by product -->
          <template v-if="movement.kind === 'purchase'">
            <small v-for="oLine in movement.lines" :key="oLine.product"><template v-if="bSeveral">{{ oLine.units }} {{ nameOf(oDoc, oLine.product) }} a </template><span class="each">{{ sayMoney(oLine.price) }}/ud</span></small>
          </template>
          <small v-if="sDetail">{{ sDetail }}</small>
        </span>
        <span class="move-label"><MoneyLabel v-if="oLabel" :tone="oLabel.tone">{{ oLabel.text }}</MoneyLabel></span>
        <span class="move-amount figure" :class="`is-${oAmount.tone}`">{{ oAmount.text }}</span>
      </button>
      <button v-if="movement.kind === 'sale' && !movement.paid" type="button" class="button button--line move-charge" :aria-expanded="bAsking" @click="bAsking = !bAsking">Cobrar</button>
    </div>
    <Transition name="unfold">
      <div v-if="bAsking" class="move-ways">
        <button type="button" class="button button--sell" @click="charge('cash')"><AppIcon name="cash" :size="20" />Cash <span class="figure">{{ due('cash') }}</span></button>
        <button type="button" class="button button--sell" @click="charge('bizum')"><AppIcon name="phone" :size="20" />Bizum <span class="figure">{{ due('bizum') }}</span></button>
      </div>
    </Transition>
  </li>
</template>

<style scoped>
/* The width that matters is that of the list: the same row lives in the page, in a sheet and beside the shelf */
.move { container-type: inline-size; border-top: 1px solid var(--line); }
.move:first-child { border-top: 0; }
.move-line { display: flex; align-items: center; gap: 12px; }
.move-main { flex: 1; min-width: 0; display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; grid-template-areas: 'photo text amount' 'photo text label'; align-items: center; column-gap: 12px; min-height: 80px; padding: var(--s-1) 0; border-radius: 6px; }
.move-photo { grid-area: photo; width: 36px; border-radius: 5px; }
.move-text { grid-area: text; display: grid; gap: 1px; min-width: 0; }
.move-text b { font-weight: 660; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.move-text small { font-size: var(--t-small); color: var(--ink-soft); line-height: 1.3; }
.each { font-weight: 660; color: var(--ink); white-space: nowrap; }
.move-amount { grid-area: amount; align-self: end; justify-self: end; font-size: 1.5rem; color: var(--ink-soft); }
.move-label { grid-area: label; align-self: start; justify-self: end; margin-top: 4px; }
/* A purchase of many things grows downwards: what it cost stays at the top */
.is-long .move-main { align-items: start; grid-template-rows: auto 1fr; padding-block: 12px; }
.is-long .move-amount { align-self: start; }
/* Nothing to label: the amount goes in the middle */
.move-label:empty { display: none; }
.move-label:empty + .move-amount { grid-row: 1 / -1; align-self: center; }
.is-long .move-label:empty + .move-amount { align-self: start; }
.is-in { color: var(--money-in); }
.is-out { color: var(--money-out); }
.move-charge { min-height: 44px; padding: 0 14px; }
.move-charge[aria-expanded='true'] { background: var(--paper-hover); }
.move-ways { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-1); padding-bottom: var(--s-2); }
.move-ways .button { padding: 0 var(--s-1); }
.move-ways .figure { font-size: 1.5rem; padding-top: 2px; }
.unfold-enter-active { transition: transform var(--time-snappy) var(--ease-snappy), opacity 160ms; }
.unfold-enter-from { transform: translateY(-10px); opacity: 0; }
/* With room, labels and amounts line up in columns that are read from top to bottom */
@container (min-width: 600px) {
  .move-main { grid-template-columns: 36px minmax(0, 1fr) 88px 112px; grid-template-areas: 'photo text label amount'; min-height: 76px; }
  .move-label { align-self: center; justify-self: start; margin-top: 0; }
  .move-label:empty + .move-amount, .move-amount { grid-row: auto; align-self: center; }
  .is-long .move-amount, .is-long .move-label, .is-long .move-label:empty + .move-amount { align-self: start; }
  .move-ways { max-width: 420px; margin-left: auto; }
}
@media (hover: hover) and (pointer: fine) { .move-main:hover b { text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; } }
</style>

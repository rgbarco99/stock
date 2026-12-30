<script setup lang="ts">
/* One line of the history. What is owed can be charged right here. */
import { computed, ref } from 'vue'
import { capital } from '../../domain/dates'
import { extraFor, linesTotal, unitsOf } from '../../domain/ledger'
import { sayMoney, saySigned } from '../../domain/money'
import type { Method, Movement } from '../../domain/types'
import { sayDetail, sayTitle } from '../../domain/words'
import { notifyUndo } from '../../lib/notice'
import { store } from '../../lib/store'
import { from, openSheet } from '../../lib/ui'
import AppIcon, { type IconName } from '../atoms/AppIcon.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'

const oProps = defineProps<{ movement: Movement; when?: string; hideCustomer?: boolean }>()
const bAsking = ref(false)
const oDoc = store.oDoc
const oProduct = computed(() => ('lines' in oProps.movement ? oDoc.value.products[oProps.movement.lines[0].product] : undefined))
const sIcon = computed<IconName>(() => ({ sale: 'shelf', purchase: 'box', adjust: 'scale', cash: 'cash' } as const)[oProps.movement.kind])
const oAmount = computed<{ text: string; tone: string }>(() => {
  const oMovement = oProps.movement
  if (oMovement.kind === 'sale') return { text: oMovement.paid ? saySigned(store.oLedger.value.sales.get(oMovement.id)?.total ?? 0) : sayMoney(linesTotal(oMovement.lines)), tone: oMovement.paid ? (oMovement.method ?? 'plain') : 'debt' }
  if (oMovement.kind === 'purchase') return { text: saySigned(-linesTotal(oMovement.lines)), tone: 'plain' }
  if (oMovement.kind === 'cash') return { text: saySigned(oMovement.amount), tone: 'plain' }
  const iUnits = unitsOf(oMovement.lines)
  return { text: `${iUnits > 0 ? '+' : '−'}${Math.abs(iUnits)} ud`, tone: 'plain' }
})
/** In the page of a customer, their name on every line would say nothing. */
const sDetail = computed(() => [sayDetail(oDoc.value, oProps.hideCustomer && oProps.movement.kind === 'sale' ? { ...oProps.movement, customer: null } : oProps.movement), oProps.when].filter((sPart) => sPart && !(oProps.hideCustomer && sPart === 'Sin cliente')).join(', '))
const extra = (sMethod: Method): number => (oProps.movement.kind === 'sale' ? extraFor(store.oSettings.value, sMethod, unitsOf(oProps.movement.lines)) : 0)
const due = (sMethod: Method): string => (oProps.movement.kind === 'sale' ? sayMoney(linesTotal(oProps.movement.lines) + extra(sMethod)) : '')
const charge = async (sMethod: Method): Promise<void> => {
  const oBefore = oProps.movement
  if (oBefore.kind !== 'sale') return
  bAsking.value = false
  await store.saveMovement({ ...oBefore, paid: true, method: sMethod, extra: extra(sMethod) })
  notifyUndo(`Cobrado: ${sayMoney(linesTotal(oBefore.lines) + extra(sMethod))} ${sMethod === 'cash' ? 'en efectivo' : 'por Bizum'}`, () => store.saveMovement(oBefore))
}
</script>

<template>
  <li class="move" :class="`move--${movement.kind}`">
    <button type="button" class="move-main" data-morph="paper" @click="openSheet('movement', { draft: movement, isNew: false }, from($event))">
      <ProductPhoto v-if="oProduct" class="move-photo" :photo="oProduct.photo" :name="oProduct.name" />
      <span v-else class="move-photo move-icon"><AppIcon :name="sIcon" :size="22" /></span>
      <span class="move-text"><b>{{ sayTitle(oDoc, movement) }}</b><small>{{ capital(sDetail) }}</small></span>
      <span class="move-amount"><i v-if="['cash', 'bizum', 'debt'].includes(oAmount.tone) && movement.kind === 'sale'" class="dot" :style="{ background: `var(--${oAmount.tone})` }"></i><span class="figure">{{ oAmount.text }}</span></span>
    </button>
    <button v-if="movement.kind === 'sale' && !movement.paid" type="button" class="button button--line move-charge" :aria-expanded="bAsking" @click="bAsking = !bAsking">Cobrar</button>
    <Transition name="unfold">
      <div v-if="bAsking" class="move-ways">
        <button type="button" class="button button--sell" @click="charge('cash')"><AppIcon name="cash" :size="20" />Efectivo <span class="figure">{{ due('cash') }}</span></button>
        <button type="button" class="button button--sell" @click="charge('bizum')"><AppIcon name="phone" :size="20" />Bizum <span class="figure">{{ due('bizum') }}</span></button>
      </div>
    </Transition>
  </li>
</template>

<style scoped>
.move { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; border-top: 1px solid var(--line); }
.move:first-child { border-top: 0; }
.move-main { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 80px; padding: var(--s-1) 0; border-radius: 6px; }
.move-photo { width: 36px; border-radius: 5px; }
.move-icon { display: grid; place-items: center; height: 64px; border-radius: 5px; background: var(--well); color: var(--ink-soft); }
.move-text { display: grid; gap: 1px; min-width: 0; }
.move-text b { font-weight: 660; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.move-text small { font-size: var(--t-small); color: var(--ink-soft); line-height: 1.3; }
.move-amount { display: inline-flex; align-items: center; gap: 7px; font-size: 1.5rem; }
.move--purchase .move-amount, .move--adjust .move-amount, .move--cash .move-amount { color: var(--ink-soft); }
.dot { width: 9px; height: 9px; border-radius: 50%; }
.move-charge { margin-left: 12px; min-height: 44px; padding: 0 14px; }
.move-charge[aria-expanded='true'] { background: var(--paper-hover); }
.move-ways { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-1); padding-bottom: var(--s-2); }
.move-ways .button { padding: 0 var(--s-1); }
.move-ways .figure { font-size: 1.5rem; padding-top: 2px; }
.unfold-enter-active { transition: transform var(--time-snappy) var(--ease-snappy), opacity 160ms; }
.unfold-enter-from { transform: translateY(-10px); opacity: 0; }
@media (hover: hover) and (pointer: fine) { .move-main:hover b { text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; } }
</style>

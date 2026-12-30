<script setup lang="ts">
/* A product is a pile of cards, as thick as what is left. Tapping it takes one to the ticket;
   the line below opens it. */
import { computed, ref } from 'vue'
import { LOW_STOCK } from '../../domain/collage'
import type { Product } from '../../domain/types'
import { ticket } from '../../lib/ticket'
import { from, openSheet } from '../../lib/ui'
import { sayMoney } from '../../domain/money'
import { fly } from '../../motion/fly'
import { tick } from '../../motion/spring'
import AppIcon from '../atoms/AppIcon.vue'
import PriceTag from '../atoms/PriceTag.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'

const oProps = defineProps<{ product: Product; units: number }>()
const oEmit = defineEmits<{ refused: [oProduct: Product] }>()
const oFace = ref<HTMLElement>()
const bRefused = ref(false)

const iPicked = computed(() => ticket.inTicket(oProps.product.id))
const iLeft = computed(() => Math.max(0, oProps.units - iPicked.value))
const iBehind = computed(() => Math.min(4, Math.max(0, iLeft.value - 1)))
const bOut = computed(() => oProps.units <= 0)
const sUnits = computed(() => (oProps.product.retired ? 'Ya no se vende' : bOut.value ? 'Sin unidades' : iLeft.value === 1 ? 'Queda 1' : `Quedan ${iLeft.value}`))
const sLabel = computed(() => (oProps.product.retired ? `${oProps.product.name}, ya no se vende` : bOut.value ? `${oProps.product.name}, agotado` : `Vender ${oProps.product.name}, ${sayMoney(oProps.product.price)}, quedan ${iLeft.value}${iPicked.value ? `, ${iPicked.value} en la venta` : ''}`))

const sell = (oEvent: Event): void => {
  if (oProps.product.retired) return openSheet('product', { id: oProps.product.id }, from(oEvent))
  const oCard = oFace.value!
  if (!ticket.add(oProps.product)) {
    bRefused.value = true
    setTimeout(() => (bRefused.value = false), 340)
    return oEmit('refused', oProps.product)
  }
  tick(8)
  fly(oCard, () => document.querySelector<HTMLElement>('[data-ticket-target]'))
}
</script>

<template>
  <article class="card" :class="{ 'is-out': bOut, 'is-picked': iPicked, 'is-refused': bRefused, 'is-retired': product.retired }">
    <button type="button" class="card-sell" :aria-label="sLabel" :aria-disabled="bOut && !product.retired" data-morph="paper" @click="sell">
      <span class="pile" aria-hidden="true">
        <TransitionGroup name="edge"><i v-for="iLayer in iBehind" :key="iLayer" class="edge" :style="{ '--n': iLayer }"></i></TransitionGroup>
        <span ref="oFace" class="face"><ProductPhoto :photo="product.photo" :name="product.name" /></span>
        <span v-if="bOut && !product.retired" class="out print">Agotado</span>
        <PriceTag v-else-if="!product.retired" class="price" :price="product.price" />
        <span v-if="!bOut && units <= LOW_STOCK && !iPicked" class="low figure">{{ units }}</span>
        <Transition name="pop"><span v-if="iPicked" :key="iPicked" class="picked figure">{{ iPicked }}</span></Transition>
      </span>
    </button>
    <button type="button" class="card-info" :aria-label="`${product.name}, ${sUnits}, abrir`" @click="openSheet('product', { id: product.id }, from($event))">
      <span class="card-name">{{ product.name }}</span>
      <span class="card-units">{{ sUnits }}</span>
      <AppIcon name="dots" :size="20" />
    </button>
  </article>
</template>

<style scoped>
.card { display: grid; align-content: start; min-width: 0; }
.card-sell { display: block; width: 100%; border-radius: var(--r-photo); -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
/* Room at the top and at the right for the edges of the pile */
.pile { position: relative; display: block; margin: 8px 8px 0 0; }
.face { position: relative; display: block; border-radius: var(--r-photo); box-shadow: 0 0 0 1.5px var(--paper); transition: transform var(--time-touch) var(--ease-soft); }
.edge { position: absolute; inset: 0; border-radius: var(--r-photo); background: var(--paper); box-shadow: inset 0 0 0 1px var(--line-strong); transform: translate(calc(var(--n) * 2px), calc(var(--n) * -2px)); z-index: calc(var(--n) * -1); }
.pile { isolation: isolate; }
.edge-enter-active { transition: transform var(--time-snappy) var(--ease-snappy), opacity 140ms; }
.edge-leave-active { transition: transform 220ms ease-in, opacity 200ms; }
.edge-enter-from, .edge-leave-to { opacity: 0; transform: none; }
.price { position: absolute; left: -4px; bottom: 10px; rotate: -2.5deg; transition: transform var(--time-touch) var(--ease-soft); }
.low, .picked { position: absolute; display: grid; place-items: center; border-radius: 50%; padding-top: 2px; background: var(--tag); color: var(--tag-ink); }
.low { right: 6px; top: 6px; width: 28px; height: 28px; font-size: 1.25rem; box-shadow: 0 0 0 2px #fff; }
.picked { inset: 0; margin: auto; width: 56px; height: 56px; font-size: 2.25rem; box-shadow: 0 0 0 3px #fff, 0 8px 24px -4px rgb(23 27 33 / 0.6); }
.pop-enter-active { animation: pop 300ms var(--ease-snappy); }
.pop-leave-active { display: none; }
@keyframes pop { from { transform: scale(0.6); } }
.out { position: absolute; inset: 0; margin: auto 0; height: 1.55em; display: grid; place-items: center; font-size: clamp(1.5rem, 7.4vw, 2.125rem); background: #171b21; color: #fff; text-transform: uppercase; padding-top: 2px; }
.is-out .face :deep(img), .is-retired .face :deep(img) { filter: grayscale(1) brightness(0.72); }
.card-info { position: relative; display: grid; gap: 0; padding: 8px 24px 8px 0; min-height: 56px; align-content: start; border-radius: 6px; }
.card-name { font-weight: 660; font-size: 1rem; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.card-units { font-size: var(--t-small); line-height: 1.25; color: var(--ink-soft); }
.card-info svg { position: absolute; right: 4px; top: 7px; color: var(--ink-soft); }
.card-sell:active .face { transform: scale(0.97); }
.card-sell:active .price { transform: scale(0.94); }
.is-refused .pile { animation: refuse 320ms ease-out; }
@keyframes refuse { 20% { transform: translateX(-6px); } 50% { transform: translateX(5px); } 75% { transform: translateX(-3px); } }
@media (hover: hover) and (pointer: fine) {
  .card-sell:hover .face { transform: translate(-2px, 2px); }
  .is-out .card-sell:hover .face { transform: none; }
  .card-sell:hover .price { transform: scale(1.06); }
  .card-info:hover .card-name { text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
  .card-info:hover svg { color: var(--ink); }
}
@media (min-width: 720px) { .out { font-size: 2.125rem; } }
</style>

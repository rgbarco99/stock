<script setup lang="ts">
/* The products of a movement: how many and at what price. In a purchase, the price of one and
   the total move together, because sometimes only the total of the box is known. */
import { computed, ref } from 'vue'
import { plain, shelfOrder } from '../../domain/ledger'
import type { Cents } from '../../domain/money'
import type { Line } from '../../domain/types'
import { nameOf } from '../../domain/words'
import { store } from '../../lib/store'
import AppIcon from '../atoms/AppIcon.vue'
import MoneyInput from '../atoms/MoneyInput.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'
import StepperInput from '../atoms/StepperInput.vue'

const aLines = defineModel<Line[]>({ required: true })
const oProps = defineProps<{ kind: 'sale' | 'purchase' | 'adjust' }>()
const oDoc = store.oDoc
const bAdding = ref(!aLines.value.length)
const sQuery = ref('')
const aMore = computed(() => {
  const mIn = new Set(aLines.value.map((oLine) => oLine.product))
  const aAll = shelfOrder(Object.values(oDoc.value.products).filter((oProduct) => !mIn.has(oProduct.id) && !oProduct.retired), store.oLedger.value)
  return sQuery.value ? aAll.filter((oProduct) => plain(oProduct.name).includes(plain(sQuery.value))) : aAll
})
const change = (iIndex: number, oChange: Partial<Line>): void => {
  aLines.value = aLines.value.map((oLine, iOther) => (iOther === iIndex ? { ...oLine, ...oChange } : oLine))
}
const add = (sProduct: string): void => {
  const oProduct = oDoc.value.products[sProduct]
  const fCost = store.oLedger.value.shelves.get(sProduct)?.unitCost ?? 0
  aLines.value = [...aLines.value, { product: sProduct, units: oProps.kind === 'adjust' ? -1 : 1, price: oProps.kind === 'sale' ? oProduct.price : oProps.kind === 'purchase' ? Math.round(fCost) : 0 }]
  sQuery.value = ''
}
const remove = (iIndex: number): void => {
  aLines.value = aLines.value.filter((_oLine, iOther) => iOther !== iIndex)
  if (!aLines.value.length) bAdding.value = true
}
const setTotal = (iIndex: number, iTotal: Cents | null): void => change(iIndex, { price: (iTotal ?? 0) / Math.max(1, aLines.value[iIndex].units) })
</script>

<template>
  <div class="lines">
    <ul v-if="aLines.length">
      <li v-for="(oLine, iIndex) in aLines" :key="oLine.product" class="line">
        <ProductPhoto class="line-photo" :photo="oDoc.products[oLine.product]?.photo" :name="nameOf(oDoc, oLine.product)" />
        <b class="line-name">{{ nameOf(oDoc, oLine.product) }}</b>
        <button type="button" class="icon-button line-remove" :aria-label="`Quitar ${nameOf(oDoc, oLine.product)}`" @click="remove(iIndex)"><AppIcon name="close" :size="20" /></button>
        <div class="line-fields" :class="`line-fields--${kind}`">
          <div class="field"><span>Unidades</span><StepperInput :model-value="oLine.units" :label="`Unidades de ${nameOf(oDoc, oLine.product)}`" :min="kind === 'adjust' ? -9999 : 1" @update:model-value="change(iIndex, { units: $event })" /></div>
          <MoneyInput v-if="kind !== 'adjust'" :model-value="oLine.price" label="Cada una" @update:model-value="change(iIndex, { price: $event ?? 0 })" />
          <MoneyInput v-if="kind === 'purchase'" :model-value="Math.round(oLine.price * oLine.units)" label="Total" @update:model-value="setTotal(iIndex, $event)" />
        </div>
      </li>
    </ul>
    <button v-if="!bAdding" type="button" class="button button--line" @click="bAdding = true"><AppIcon name="plus" :size="20" />Otro producto</button>
    <div v-else class="adding">
      <input v-if="aMore.length > 6 || sQuery" v-model="sQuery" class="input" placeholder="Buscar producto" aria-label="Buscar producto" autocomplete="off" />
      <ul v-if="aMore.length" class="strip">
        <li v-for="oProduct in aMore" :key="oProduct.id"><button type="button" class="strip-item press" @click="add(oProduct.id)"><ProductPhoto :photo="oProduct.photo" :name="oProduct.name" /><span>{{ oProduct.name }}</span></button></li>
      </ul>
      <p v-else class="hint">{{ sQuery ? 'Ninguno se llama así.' : aLines.length ? 'Ya están todos.' : 'Primero añade un producto en Stock.' }}</p>
    </div>
  </div>
</template>

<style scoped>
.lines { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-2); }
.lines > .button { justify-self: start; }
.line { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; padding: 12px 0; border-top: 1px solid var(--line); }
.line:first-child { border-top: 0; padding-top: 0; }
.line-photo { width: 48px; grid-row: span 2; align-self: start; border-radius: 6px; }
.line-name { font-weight: 660; line-height: 1.2; }
.line-remove { color: var(--ink-soft); margin-right: -12px; }
.line-fields { grid-column: 2 / -1; display: grid; grid-template-columns: 138px minmax(0, 1fr); gap: 12px; align-items: end; }
.line-fields--purchase { grid-column: 1 / -1; grid-template-columns: 138px minmax(0, 1fr) minmax(0, 1fr); margin-top: 8px; }
.adding { display: grid; gap: 12px; min-width: 0; }
.strip { display: flex; gap: 12px; overflow-x: auto; margin-inline: calc(var(--edge) * -1); padding: 4px var(--edge) 8px; scrollbar-width: thin; }
.strip-item { display: grid; gap: 6px; width: 72px; font-size: 0.9375rem; font-weight: 600; line-height: 1.15; }
.strip-item span:last-child { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
@media (min-width: 720px) { .strip { margin-inline: 0; padding-inline: 4px; } }
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { plain, shelfOrder, unitsLeft } from '../domain/ledger'
import type { Product } from '../domain/types'
import { notify } from '../lib/notice'
import { store } from '../lib/store'
import { studio } from '../lib/studio'
import { from, openSheet } from '../lib/ui'
import AppIcon from '../components/atoms/AppIcon.vue'
import ChipRow from '../components/molecules/ChipRow.vue'
import ProductCard from '../components/molecules/ProductCard.vue'

const { oDoc, oLedger } = store
const aProducts = computed(() => Object.values(oDoc.value.products))
const units = (oProduct: Product): number => unitsLeft(oLedger.value, oProduct.id)

/* --- What is on the shelf ------------------------------------------------------------------------ */
const sFilter = ref('all')
const sQuery = ref('')
const bSearching = ref(false)
const aActive = computed(() => aProducts.value.filter((oProduct) => !oProduct.retired))
const aRetired = computed(() => aProducts.value.filter((oProduct) => oProduct.retired))
const aFilters = computed(() => {
  const mCategories = new Map<string, number>()
  for (const oProduct of aActive.value) if (oProduct.category) mCategories.set(oProduct.category, (mCategories.get(oProduct.category) ?? 0) + 1)
  const iOut = aActive.value.filter((oProduct) => units(oProduct) <= 0).length
  return [
    { value: 'all', label: 'Todo', count: aActive.value.length },
    ...(mCategories.size > 1 ? [...mCategories].sort(([sOne], [sOther]) => sOne.localeCompare(sOther, 'es')).map(([sCategory, iCount]) => ({ value: `in:${sCategory}`, label: sCategory, count: iCount })) : []),
    ...(iOut ? [{ value: 'out', label: 'Agotados', count: iOut }] : []),
    ...(aRetired.value.length ? [{ value: 'retired', label: 'Retirados', count: aRetired.value.length }] : []),
  ]
})
watch(aFilters, (aNew) => {
  if (!aNew.some((oFilter) => oFilter.value === sFilter.value)) sFilter.value = 'all'
})
const aShown = computed(() => {
  const aPool = sFilter.value === 'retired' ? aRetired.value : aActive.value.filter((oProduct) => sFilter.value === 'all' || (sFilter.value === 'out' ? units(oProduct) <= 0 : `in:${oProduct.category}` === sFilter.value))
  const sPlain = plain(sQuery.value)
  return shelfOrder(sPlain ? aPool.filter((oProduct) => plain(`${oProduct.name} ${oProduct.category}`).includes(sPlain)) : aPool, oLedger.value)
})
const toggleSearch = (): void => {
  bSearching.value = !bSearching.value
  sQuery.value = ''
}

const aShort = computed(() => oLedger.value.short.map((sId) => oDoc.value.products[sId]))
const generate = (oEvent: Event): void => {
  studio.start() // before anything else: the copy has to begin inside the tap
  openSheet('studio', {}, from(oEvent))
}
const refused = (oProduct: Product): void => notify(units(oProduct) > 0 ? `No quedan más de ${oProduct.name}` : `${oProduct.name} está agotado`)
</script>

<template>
  <div class="view">
    <div class="actions">
      <button type="button" class="button button--main generate" :disabled="!aActive.length" @click="generate"><AppIcon name="camera" />Generar foto</button>
      <button type="button" class="button button--line add" aria-label="Añadir producto" @click="openSheet('product', { id: null }, from($event))"><AppIcon name="plus" /><span>Producto</span></button>
      <button v-if="aProducts.length > 8" type="button" class="icon-button find" :aria-label="bSearching ? 'Cerrar la búsqueda' : 'Buscar'" :aria-expanded="bSearching" @click="toggleSearch"><AppIcon :name="bSearching ? 'close' : 'search'" /></button>
    </div>
    <input v-if="bSearching" v-model="sQuery" class="input" placeholder="Buscar en el stock" aria-label="Buscar en el stock" autocomplete="off" autofocus @vue:mounted="($event: any) => $event.el.focus()" />

    <div v-for="oProduct in aShort" :key="oProduct.id" class="warning">
      <AppIcon name="alert" />
      <p>De <b>{{ oProduct.name }}</b> se {{ units(oProduct) === -1 ? 'ha vendido 1' : `han vendido ${-units(oProduct)}` }} de más, seguramente desde dos dispositivos a la vez.</p>
      <button type="button" class="button button--line" @click="openSheet('product', { id: oProduct.id }, from($event))">Revisar</button>
    </div>

    <ChipRow v-if="aFilters.length > 1" v-model="sFilter" :options="aFilters" label="Filtrar el stock" />

    <TransitionGroup v-if="aShown.length" tag="ul" name="shelf" class="shelf">
      <li v-for="oProduct in aShown" :key="oProduct.id"><ProductCard :product="oProduct" :units="units(oProduct)" @refused="refused" /></li>
    </TransitionGroup>
    <div v-else-if="!aProducts.length" class="empty">
      <h2>La estantería está vacía</h2>
      <p>Haz una foto a lo que vendes, ponle precio y di cuántos tienes.</p>
      <button type="button" class="button button--main" @click="openSheet('product', { id: null }, from($event))"><AppIcon name="plus" />Añadir el primero</button>
    </div>
    <p v-else class="hint">Nada se llama así.</p>
  </div>
</template>

<style scoped>
.view { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-1); align-content: start; }
/* It stays in sight while the shelf moves: the picture is always one tap away */
.actions { position: sticky; z-index: 3; top: 0; display: flex; gap: var(--s-1); margin: 0 calc(var(--edge) * -1); padding: calc(4px + env(safe-area-inset-top)) var(--edge) var(--s-1); background: linear-gradient(var(--ground) calc(100% - 8px), transparent); }
.generate { flex: 1; min-height: 56px; font-size: 1.1875rem; }
.add { min-height: 56px; padding: 0 var(--s-2); }
.find { height: 56px; margin: 0 -8px 0 -4px; }
.view > .input { margin-bottom: 4px; }
.shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: var(--s-1); }
.shelf-move { transition: transform var(--time-soft) var(--ease-soft); }
.shelf-enter-active { transition: opacity 240ms, transform var(--time-snappy) var(--ease-snappy); }
.shelf-enter-from { opacity: 0; transform: scale(0.92); }
.shelf-leave-active { display: none; }
.warning { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 12px; border-radius: var(--r-control); background: var(--paper); box-shadow: inset 0 0 0 1.5px var(--danger); line-height: 1.25; }
.warning > svg { color: var(--danger); }
.empty { display: grid; justify-items: start; gap: 12px; padding: var(--s-6) 0; }
.empty h2 { font-size: var(--t-display); }
.empty p { max-width: 34ch; margin-bottom: var(--s-1); }
@media (max-width: 420px) { .add span { display: none; } }
@media (min-width: 720px) { .shelf { grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: var(--s-2); } .generate { flex: 0 1 280px; } }
</style>

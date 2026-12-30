<script setup lang="ts">
import { computed, ref } from 'vue'
import { dayOf, sayAgo } from '../domain/dates'
import { customerFacts, plain } from '../domain/ledger'
import { plural, sayMoney } from '../domain/money'
import { nameOf } from '../domain/words'
import { store } from '../lib/store'
import { from, openSheet } from '../lib/ui'
import AppIcon from '../components/atoms/AppIcon.vue'
import ProductPhoto from '../components/atoms/ProductPhoto.vue'

const { oDoc, oLedger } = store
const sQuery = ref('')
const aFacts = computed(() => customerFacts(oDoc.value, oLedger.value))
const aShown = computed(() => (sQuery.value ? aFacts.value.filter((oFacts) => plain(oFacts.customer.name).includes(plain(sQuery.value))) : aFacts.value))
const aOwing = computed(() => aFacts.value.filter((oFacts) => oFacts.owed > 0))
</script>

<template>
  <div class="view">
    <p v-if="aOwing.length" class="owing">{{ aOwing.length === 1 ? `${aOwing[0].customer.name} te debe` : `${aOwing.length} personas te deben` }} <b class="figure">{{ sayMoney(aOwing.reduce((iSum, oFacts) => iSum + oFacts.owed, 0)) }}</b></p>
    <div class="row">
      <button type="button" class="button button--main" @click="openSheet('customer', { id: null }, from($event))"><AppIcon name="plus" />Añadir cliente</button>
      <input v-if="aFacts.length > 8" v-model="sQuery" class="input find" placeholder="Buscar" aria-label="Buscar cliente" autocomplete="off" />
    </div>
    <ul v-if="aShown.length" class="people">
      <li v-for="oFacts in aShown" :key="oFacts.customer.id">
        <button type="button" class="person" data-morph="paper" @click="openSheet('customer', { id: oFacts.customer.id }, from($event))">
          <span class="who"><b>{{ oFacts.customer.name }}</b><small>{{ oFacts.sales ? `${plural(oFacts.sales, 'compra')}, ${sayMoney(oFacts.spent)}, ${sayAgo(dayOf(oFacts.last!))}` : oFacts.customer.note || 'Aún no ha comprado' }}</small><small v-if="oFacts.owed" class="debt">Te debe {{ sayMoney(oFacts.owed) }}</small></span>
          <span class="usual"><ProductPhoto v-for="oItem in oFacts.usual.slice(0, 3)" :key="oItem.product" class="usual-photo" :photo="oDoc.products[oItem.product]?.photo" :name="nameOf(oDoc, oItem.product)" /></span>
        </button>
      </li>
    </ul>
    <p v-else class="hint none">{{ sQuery ? 'Nadie se llama así.' : 'Al vender, escribe para quién es y se queda apuntado aquí, con lo que suele llevarse.' }}</p>
  </div>
</template>

<style scoped>
.view { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-2); align-content: start; }
.owing { font-size: 1.375rem; }
.owing b { font-size: 2rem; color: var(--debt); }
.find { flex: 1; min-width: 140px; max-width: 280px; }
.people { padding: 4px var(--s-2); border-radius: var(--r-panel); background: var(--paper); }
.people li + li { border-top: 1px solid var(--line); }
.person { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); width: 100%; min-height: 80px; padding: var(--s-1) 0; border-radius: 6px; }
.who { display: grid; min-width: 0; }
.who b { font-weight: 700; font-size: 1.1875rem; line-height: 1.2; }
.who small { font-size: var(--t-small); color: var(--ink-soft); line-height: 1.35; }
.who .debt { color: var(--debt); font-weight: 660; }
.usual { flex: none; display: flex; gap: 4px; }
.usual-photo { width: 32px; border-radius: 4px; }
.none { padding: var(--s-3) 0; max-width: 44ch; }
@media (hover: hover) and (pointer: fine) { .person:hover b { text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; } }
@media (min-width: 1000px) {
  .people { display: grid; grid-template-columns: 1fr 1fr; column-gap: var(--s-5); padding: 4px var(--s-3); }
  .people li:nth-child(2) { border-top: 0; }
}
</style>

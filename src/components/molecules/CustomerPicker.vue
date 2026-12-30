<script setup lang="ts">
/* Who it is for. The usual ones are one tap away; typing finds the rest, or makes a new one. */
import { computed, ref } from 'vue'
import { frequentCustomers, plain } from '../../domain/ledger'
import { store } from '../../lib/store'
import { tick } from '../../motion/spring'
import AppIcon from '../atoms/AppIcon.vue'

const sModel = defineModel<string | null>({ required: true })
const oInput = ref<HTMLInputElement>()
const sTyped = ref('')
const oChosen = computed(() => (sModel.value ? store.oDoc.value.customers[sModel.value] : undefined))
const aFrequent = computed(() => frequentCustomers(store.oDoc.value))
const aShown = computed(() => {
  const sQuery = plain(sTyped.value)
  if (!sQuery) return aFrequent.value.slice(0, 12)
  return aFrequent.value.filter((oCustomer) => plain(oCustomer.name).includes(sQuery)).sort((oOne, oOther) => Number(plain(oOther.name).startsWith(sQuery)) - Number(plain(oOne.name).startsWith(sQuery))).slice(0, 12)
})
const bNew = computed(() => !!sTyped.value.trim() && !aFrequent.value.some((oCustomer) => plain(oCustomer.name) === plain(sTyped.value)))

const choose = (sId: string): void => {
  tick(5)
  sModel.value = sModel.value === sId ? null : sId
  sTyped.value = ''
  oInput.value?.blur()
}
const create = async (): Promise<void> => {
  const sId = crypto.randomUUID()
  await store.saveCustomer({ id: sId, name: sTyped.value.trim(), note: '' })
  choose(sId)
}
const onEnter = (): void => {
  const oExact = aShown.value.find((oCustomer) => plain(oCustomer.name) === plain(sTyped.value))
  if (oExact) choose(oExact.id)
  else if (bNew.value) void create()
}
defineExpose({ focus: () => oInput.value?.focus() })
</script>

<template>
  <div class="picker" role="group" aria-label="Cliente">
    <button v-if="oChosen" type="button" class="who who--chosen" :aria-label="`${oChosen.name}, quitar`" @click="sModel = null">{{ oChosen.name }}<AppIcon name="close" :size="18" /></button>
    <template v-else>
      <input ref="oInput" v-model="sTyped" class="who who--find" placeholder="¿A quién?" aria-label="Buscar o añadir cliente" autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="40" @keydown.enter.prevent="onEnter" />
      <button v-if="bNew" type="button" class="who who--new" @click="create"><AppIcon name="plus" :size="18" />Añadir a {{ sTyped.trim() }}</button>
      <button v-for="oCustomer in aShown" :key="oCustomer.id" type="button" class="who" @click="choose(oCustomer.id)">{{ oCustomer.name }}</button>
    </template>
  </div>
</template>

<style scoped>
.picker { display: flex; gap: var(--s-1); overflow-x: auto; scrollbar-width: none; margin-inline: calc(var(--edge) * -1); padding: 4px var(--edge); overscroll-behavior-x: contain; }
.picker::-webkit-scrollbar { display: none; }
.who { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 20px; font-weight: 600; white-space: nowrap; background: color-mix(in srgb, var(--ink) 8%, transparent); transition: transform var(--time-touch) var(--ease-soft), background-color var(--time-touch); }
button.who:active { transform: scale(0.95); }
.who--find { width: 116px; font-size: 1rem; background: none; border: 1.5px solid var(--line-strong); transition: width var(--time-soft) var(--ease-soft), border-color var(--time-touch); }
.who--find:focus { width: 164px; outline: none; border-color: var(--focus); box-shadow: 0 0 0 3px color-mix(in srgb, var(--focus) 26%, transparent); }
.who--find::placeholder { color: var(--ink-soft); }
.who--chosen, .who--new { background: var(--ink); color: var(--on-ink); }
.who--chosen { padding-right: 10px; animation: chosen 260ms var(--ease-snappy); }
@keyframes chosen { from { transform: scale(0.88); } }
@media (hover: hover) and (pointer: fine) { button.who:hover:not(.who--chosen, .who--new) { background: color-mix(in srgb, var(--ink) 15%, transparent); } }
</style>

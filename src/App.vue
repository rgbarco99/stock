<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import AppIcon from './components/atoms/AppIcon.vue'
import RollNumber from './components/atoms/RollNumber.vue'
import MovementRow from './components/molecules/MovementRow.vue'
import CustomerForm from './components/organisms/CustomerForm.vue'
import MorphSheet from './components/organisms/MorphSheet.vue'
import MovementForm from './components/organisms/MovementForm.vue'
import PhotoStudio from './components/organisms/PhotoStudio.vue'
import ProductForm from './components/organisms/ProductForm.vue'
import SaleTicket from './components/organisms/SaleTicket.vue'
import SettingsForm from './components/organisms/SettingsForm.vue'
import TabBar from './components/organisms/TabBar.vue'
import { dayOf, today } from './domain/dates'
import { inOrder, shelfUnits } from './domain/ledger'
import { plural, sayMoney } from './domain/money'
import { sayUnits } from './domain/words'
import { dismiss, notify, oNotice } from './lib/notice'
import { session } from './lib/session'
import { store } from './lib/store'
import { ticket } from './lib/ticket'
import { from, openSheet, registerSheets, sTab, type Sheets } from './lib/ui'
import AccessView from './views/AccessView.vue'
import CustomersView from './views/CustomersView.vue'
import MovementsView from './views/MovementsView.vue'
import StatsView from './views/StatsView.vue'
import StockView from './views/StockView.vue'

const { sState } = session
const { oDoc, oLedger, bReady, sStatus, sError, iPending } = store
const { needRefresh: bNewVersion, updateServiceWorker: updateApp } = useRegisterSW()
const bInside = computed(() => sState.value === 'open' || sState.value === 'demo')
watch(bInside, (bNow) => {
  if (bNow) return void store.init()
  store.reset()
  ticket.clear()
  sTab.value = 'stock'
}, { immediate: true })

const mTitles = { stock: 'Stock', moves: 'Movimientos', people: 'Clientes', stats: 'Estadísticas' }
/** Everything there is on the shelf, beside the name of the place. */
const iUnits = computed(() => shelfUnits(oDoc.value, oLedger.value))
const bSelling = computed(() => ticket.iUnits.value > 0)

/* --- Sheets ------------------------------------------------------------------------------------- */
const mTitlesOf: { [K in keyof Sheets]: (oPayload: Sheets[K]) => string } = {
  product: ({ id: sId }) => (sId ? (oDoc.value.products[sId]?.name ?? 'Producto') : 'Producto nuevo'),
  movement: ({ draft: oDraft, isNew: bNew }) => ({ sale: 'Venta', purchase: bNew ? 'Apuntar compra' : 'Compra', adjust: 'Ajuste de stock' })[oDraft.kind],
  customer: ({ id: sId }) => (sId ? (oDoc.value.customers[sId]?.name ?? 'Cliente') : 'Cliente nuevo'),
  studio: () => 'Foto para enviar',
  settings: () => 'Ajustes',
}
type Open = { [K in keyof Sheets]: { name: K; payload: Sheets[K]; title: string } }[keyof Sheets]
/* Two at most: one opened from the page and one opened from it */
const aOpen = ref<(Open | null)[]>([null, null])
const oFirstSheet = ref<InstanceType<typeof MorphSheet>>()
const oSecondSheet = ref<InstanceType<typeof MorphSheet>>()
const aSheets = [oFirstSheet, oSecondSheet]
registerSheets(async (sSheet, oPayload, oFrom) => {
  const iPlace = oFirstSheet.value?.isOpen ? 1 : 0
  if (aSheets[iPlace].value?.isOpen) return
  aOpen.value[iPlace] = { name: sSheet, payload: oPayload, title: (mTitlesOf[sSheet] as (oAny: unknown) => string)(oPayload) } as Open
  await nextTick()
  void aSheets[iPlace].value?.open(oFrom)
})

/* --- State of the saving -------------------------------------------------------------------------- */
const oSync = computed(() => {
  if (sState.value === 'demo') return { icon: 'cloud' as const, text: 'Ejemplo', loud: true }
  if (sStatus.value === 'offline') return { icon: 'offline' as const, text: iPending.value ? 'Sin red, por enviar' : 'Sin red', loud: true }
  if (sStatus.value === 'error') return { icon: 'alert' as const, text: 'Sin guardar', loud: true }
  if (sStatus.value === 'saving') return { icon: 'cloud' as const, text: 'Guardando', loud: true }
  return { icon: 'cloud' as const, text: sStatus.value === 'loading' ? 'Actualizando' : 'Todo guardado', loud: false }
})

/* --- Beside the shelf, on a computer: the sale, or how the day goes ---------------------------------- */
const aToday = computed(() => inOrder(oDoc.value).filter((oMovement) => oMovement.kind === 'sale' && dayOf(oMovement.at) === today()).reverse())
const iTodayTotal = computed(() => aToday.value.reduce((iSum, oMovement) => iSum + (oLedger.value.sales.get(oMovement.id)?.total ?? 0), 0))

/* --- The keyboard of the phone pushes the ticket up; a computer does not show it below ---------------- */
const oWide = matchMedia('(min-width: 1000px)')
const bWide = ref(oWide.matches)
const onWide = (): void => void (bWide.value = oWide.matches)
const iKeyboard = ref(0)
const onViewport = (): void => {
  const oView = window.visualViewport
  if (oView) iKeyboard.value = Math.max(0, Math.round(innerHeight - oView.height - oView.offsetTop))
}
onMounted(() => {
  oWide.addEventListener('change', onWide)
  visualViewport?.addEventListener('resize', onViewport)
  visualViewport?.addEventListener('scroll', onViewport)
})
onBeforeUnmount(() => {
  oWide.removeEventListener('change', onWide)
  visualViewport?.removeEventListener('resize', onViewport)
  visualViewport?.removeEventListener('scroll', onViewport)
})
</script>

<template>
  <div v-if="sState === 'loading'" class="splash"></div>
  <AccessView v-else-if="!bInside" />

  <div v-else class="app" :class="{ 'is-selling': bSelling && sTab === 'stock', 'has-side': bWide && sTab === 'stock' }" :style="{ '--keyboard': `${iKeyboard}px` }">
    <header class="top">
      <h1 :class="{ 'sr-only': bWide }">{{ mTitles[sTab] }}</h1>
      <p v-if="!bWide && sTab === 'stock' && bReady" class="top-units"><RollNumber instant class="figure" :value="iUnits.toLocaleString('es-ES')" /> {{ sayUnits(iUnits).replace(/^\S+ /, '') }}</p>
      <TabBar v-if="bWide" class="top-tabs" :units="bReady ? iUnits : undefined" />
      <span class="top-space"></span>
      <button v-if="oSync.loud" type="button" class="top-sync" :aria-label="oSync.text" @click="sStatus === 'error' ? notify(sError) : store.sync()"><AppIcon :name="oSync.icon" :size="20" /><span>{{ oSync.text }}</span></button>
      <span v-else class="sr-only" role="status">{{ oSync.text }}</span>
      <button type="button" class="icon-button top-settings" aria-label="Ajustes" @click="openSheet('settings', {}, from($event))"><AppIcon name="settings" /></button>
    </header>

    <main class="main">
      <p v-if="!bReady" class="waiting hint">{{ sStatus === 'error' ? sError : sStatus === 'offline' ? 'Sin conexión, y en este dispositivo aún no hay copia de tus datos.' : 'Abriendo tu stock…' }}</p>
      <StockView v-else-if="sTab === 'stock'" />
      <MovementsView v-else-if="sTab === 'moves'" />
      <CustomersView v-else-if="sTab === 'people'" />
      <StatsView v-else />
    </main>

    <aside v-if="bWide && sTab === 'stock' && bReady" class="side">
      <SaleTicket v-if="bSelling" wide />
      <section v-else class="today">
        <h2>Hoy</h2>
        <template v-if="aToday.length">
          <p>{{ plural(aToday.length, 'venta') }}, <b>{{ sayMoney(iTodayTotal) }}</b></p>
          <ul><MovementRow v-for="oMovement in aToday.slice(0, 6)" :key="oMovement.id" :movement="oMovement" /></ul>
        </template>
        <p v-else class="hint">Toca un producto para empezar una venta.</p>
      </section>
    </aside>

    <div v-if="!bWide" class="dock">
      <Transition name="rise"><SaleTicket v-if="bSelling && sTab === 'stock' && bReady" /></Transition>
      <TabBar />
    </div>

    <MorphSheet v-for="(oSheet, iPlace) in aOpen" :key="iPlace" :ref="(oElement) => (aSheets[iPlace].value = oElement as InstanceType<typeof MorphSheet>)" :title="oSheet?.title ?? ''" :wide="oSheet?.name === 'studio'">
      <template #default="{ close }">
        <ProductForm v-if="oSheet?.name === 'product'" :id="oSheet.payload.id" @done="close()" />
        <MovementForm v-else-if="oSheet?.name === 'movement'" :draft="oSheet.payload.draft" :is-new="oSheet.payload.isNew" @done="close()" />
        <CustomerForm v-else-if="oSheet?.name === 'customer'" :id="oSheet.payload.id" @done="close()" />
        <PhotoStudio v-else-if="oSheet?.name === 'studio'" />
        <SettingsForm v-else-if="oSheet?.name === 'settings'" @done="close()" />
      </template>
    </MorphSheet>
  </div>

  <div class="notices" :class="{ 'is-high': bSelling && sTab === 'stock' && !bWide }" role="status">
    <Transition name="toast" mode="out-in">
      <p v-if="oNotice" :key="oNotice.text" class="toast"><span>{{ oNotice.text }}</span><button v-if="oNotice.action" type="button" @click="oNotice.action.run">{{ oNotice.action.label }}</button><button v-else type="button" class="toast-close" aria-label="Cerrar aviso" @click="dismiss"><AppIcon name="close" :size="18" /></button></p>
      <p v-else-if="bNewVersion" class="toast"><span>Hay una versión nueva</span><button type="button" @click="updateApp()">Actualizar</button></p>
    </Transition>
  </div>
</template>

<style scoped>
.splash { min-height: 100svh; }
.app {
  --dock: calc(61px + env(safe-area-inset-bottom));
  display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-1); max-width: 860px; margin-inline: auto;
  padding: calc(4px + env(safe-area-inset-top)) var(--edge) calc(var(--dock) + var(--s-4));
}
.app.is-selling { padding-bottom: calc(var(--dock) + 296px); }
.top { display: flex; align-items: center; min-height: 56px; }
.top h1 { font-size: var(--t-display); padding-top: 4px; }
.top-units { margin-left: 12px; padding-top: 6px; line-height: 1; color: var(--ink-soft); white-space: nowrap; }
.top-units .figure { font-size: 1.75rem; color: var(--ink); }
.top-space { flex: 1; }
.top-sync { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 6px; font-size: var(--t-small); font-weight: 600; white-space: nowrap; }
.top-settings { margin-right: -12px; }
.waiting { display: grid; place-items: center; min-height: 40svh; text-align: center; }
.dock { position: fixed; z-index: 5; inset: auto 0 0; }
.dock > :first-child:not(:last-child) { transform: translateY(calc(max(0px, var(--keyboard) - var(--dock)) * -1)); }
.rise-enter-active { transition: transform var(--time-snappy) var(--ease-snappy); }
.rise-leave-active { transition: transform 200ms ease-in; }
.rise-enter-from, .rise-leave-to { transform: translateY(105%) !important; }
.dock > nav { position: relative; z-index: 1; }

.notices { position: fixed; z-index: 20; inset: auto 12px calc(76px + env(safe-area-inset-bottom)); display: grid; justify-items: center; pointer-events: none; }
.notices.is-high { inset: calc(64px + env(safe-area-inset-top)) 12px auto; }
.toast { display: flex; align-items: center; gap: 4px; min-height: 52px; max-width: 560px; padding: 4px 6px 4px 18px; border-radius: var(--r-control); background: var(--ink); color: var(--on-ink); font-weight: 560; line-height: 1.25; pointer-events: auto; box-shadow: var(--shadow-lift); }
.toast button { flex: none; min-height: 44px; min-width: 44px; padding: 0 12px; font-weight: 720; border-radius: 8px; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 2px; outline-color: var(--on-ink); outline-offset: -4px; }
.toast-close { display: grid; place-items: center; }
.toast-enter-active { transition: transform var(--time-snappy) var(--ease-snappy), opacity 160ms; }
.toast-leave-active { transition: transform 160ms ease-in, opacity 160ms; }
.toast-enter-from, .toast-leave-to { transform: translateY(20px); opacity: 0; }

@media (max-width: 480px) { .top-sync span { display: none; } }
@media (min-width: 720px) { .app { --edge: 24px; } }
@media (min-width: 1000px) {
  .app { --edge: 32px; max-width: 1560px; padding-top: var(--s-2); padding-bottom: var(--s-8); row-gap: var(--s-2); }
  .app.has-side { grid-template-columns: minmax(0, 1fr) 360px; column-gap: var(--s-4); padding-bottom: var(--s-8); }
  .app:not(.has-side) .main { width: 100%; max-width: 1120px; justify-self: center; }
  .top { grid-column: 1 / -1; gap: var(--s-2); border-bottom: 1px solid var(--line); padding-bottom: 0; }
  .side { align-self: start; position: sticky; top: var(--s-2); }
  .today { display: grid; gap: var(--s-1); padding: var(--s-2); border-radius: var(--r-panel); background: var(--paper); }
  .today p b { font-weight: 720; }
  .notices { bottom: var(--s-3); }
}
</style>

<script setup lang="ts">
/* A product: its photo, name and price, and, once it exists, what is left of it. */
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { customerFacts, extraFor, unitsLeft } from '../../domain/ledger'
import { sayMoney, type Cents } from '../../domain/money'
import type { AdjustReason, Method, Product } from '../../domain/types'
import { mReasons, sayUnits } from '../../domain/words'
import { dayOf, momentOn, sayAgo, today } from '../../domain/dates'
import { notify, notifyUndo } from '../../lib/notice'
import { keepPhoto } from '../../lib/photos'
import { readPicture } from '../../lib/picture'
import { store } from '../../lib/store'
import AppIcon from '../atoms/AppIcon.vue'
import HoldButton from '../atoms/HoldButton.vue'
import MoneyInput from '../atoms/MoneyInput.vue'
import ProductPhoto from '../atoms/ProductPhoto.vue'
import StepperInput from '../atoms/StepperInput.vue'
import PhotoCropper from '../molecules/PhotoCropper.vue'
import SegmentedControl from '../molecules/SegmentedControl.vue'

const oProps = defineProps<{ id: string | null }>()
const oEmit = defineEmits<{ done: [] }>()
const oDoc = store.oDoc
const oKnown = computed(() => (oProps.id ? oDoc.value.products[oProps.id] : undefined))
const oShelf = computed(() => (oProps.id ? store.oLedger.value.shelves.get(oProps.id) : undefined))
const iUnits = computed(() => (oProps.id ? unitsLeft(store.oLedger.value, oProps.id) : 0))

const fresh = () => ({ name: '', price: null as Cents | null, category: '' })
const oForm = reactive(oKnown.value ? { name: oKnown.value.name, price: oKnown.value.price as Cents | null, category: oKnown.value.category } : fresh())
const oFirst = reactive({ units: 0, cost: null as Cents | null, method: 'none' as Method | 'none' })
const aCategories = computed(() => [...new Set(Object.values(oDoc.value.products).map((oProduct) => oProduct.category).filter(Boolean))].sort((sOne, sOther) => sOne.localeCompare(sOther, 'es')))
const sByBizum = computed(() => (oForm.price === null ? '' : sayMoney(oForm.price + extraFor(store.oSettings.value, 'bizum', 1))))
const sError = ref('')
const bBusy = ref(false)
const oName = ref<HTMLInputElement>()

/* --- Photo --------------------------------------------------------------------------------------- */
const oFile = ref<HTMLInputElement>()
const oPicture = shallowRef<ImageBitmap | null>(null)
const oNewPhoto = shallowRef<Blob | null>(null)
const sNewUrl = ref('')
const bOver = ref(false)

const take = async (oBlob: Blob | null | undefined): Promise<void> => {
  bOver.value = false
  if (!oBlob) return
  sError.value = ''
  try {
    oPicture.value = await readPicture(oBlob)
  } catch (oError) {
    sError.value = (oError as Error).message
  }
}
const onFile = (oEvent: Event): void => {
  const oInput = oEvent.target as HTMLInputElement
  void take(oInput.files?.[0])
  oInput.value = ''
}
const onPaste = (oEvent: ClipboardEvent): void => {
  const oImage = [...(oEvent.clipboardData?.files ?? [])].find((oItem) => oItem.type.startsWith('image/'))
  if (oImage) void take(oImage)
}
const setPhoto = (oBlob: Blob): void => {
  if (sNewUrl.value) URL.revokeObjectURL(sNewUrl.value)
  oNewPhoto.value = oBlob
  sNewUrl.value = URL.createObjectURL(oBlob)
  oPicture.value = null
}
onMounted(() => document.addEventListener('paste', onPaste))
onBeforeUnmount(() => {
  document.removeEventListener('paste', onPaste)
  if (sNewUrl.value) URL.revokeObjectURL(sNewUrl.value)
})

/* --- Saving -------------------------------------------------------------------------------------- */
const save = async (bAnother = false): Promise<void> => {
  sError.value = !oForm.name.trim() ? 'Ponle un nombre.' : oForm.price === null ? 'Falta el precio de venta.' : ''
  if (sError.value || bBusy.value) return
  bBusy.value = true
  try {
    const oBase: Omit<Product, 'updatedAt'> = oKnown.value ?? { id: crypto.randomUUID(), name: '', price: 0, category: '', photo: null, retired: false, createdAt: new Date().toISOString() }
    const sPhoto = oNewPhoto.value ? await keepPhoto(oNewPhoto.value) : oBase.photo
    const oFirstUnits = !oKnown.value && oFirst.units > 0
      ? { id: crypto.randomUUID(), kind: 'purchase' as const, at: new Date().toISOString(), note: '', method: oFirst.method === 'none' ? null : oFirst.method, lines: [{ product: oBase.id, units: oFirst.units, price: oFirst.cost ?? 0 }] }
      : undefined
    await store.saveProduct({ ...oBase, name: oForm.name.trim(), price: oForm.price!, category: oForm.category.trim(), photo: sPhoto }, oFirstUnits)
    if (!bAnother) return oEmit('done')
    notify(`Añadido: ${oForm.name.trim()}`)
    // The next one usually looks like this one: same price, same category
    oForm.name = ''
    oNewPhoto.value = null
    sNewUrl.value = ''
    oFirst.units = 0
    oName.value?.focus()
  } finally {
    bBusy.value = false
  }
}

/* --- What is left -------------------------------------------------------------------------------- */
const sOpen = ref<'' | 'buy' | 'count'>('')
const oBuy = reactive({ units: 1, cost: null as Cents | null, method: 'none' as Method | 'none' })
const oCount = reactive({ units: 0, reason: 'count' as AdjustReason })
const aMethods: { value: Method | 'none'; label: string }[] = [{ value: 'cash', label: 'Efectivo' }, { value: 'bizum', label: 'Bizum' }, { value: 'none', label: 'Otro' }]
const show = (sWhich: 'buy' | 'count'): void => {
  sOpen.value = sOpen.value === sWhich ? '' : sWhich
  oBuy.cost = oShelf.value?.unitCost == null ? null : Math.round(oShelf.value.unitCost)
  oCount.units = Math.max(0, iUnits.value)
}
const buy = async (): Promise<void> => {
  const sMove = crypto.randomUUID()
  await store.saveMovement({ id: sMove, kind: 'purchase', at: new Date().toISOString(), note: '', method: oBuy.method === 'none' ? null : oBuy.method, lines: [{ product: oProps.id!, units: oBuy.units, price: oBuy.cost ?? 0 }] })
  sOpen.value = ''
  notifyUndo(`Entran ${sayUnits(oBuy.units)}`, () => store.drop('movements', sMove))
  oBuy.units = 1
}
const count = async (): Promise<void> => {
  const iMore = oCount.units - iUnits.value
  sOpen.value = ''
  if (!iMore) return notify('Ya cuadraba')
  const sMove = crypto.randomUUID()
  await store.saveMovement({ id: sMove, kind: 'adjust', at: momentOn(today()), note: '', reason: iMore > 0 ? 'count' : oCount.reason, lines: [{ product: oProps.id!, units: iMore, price: 0 }] })
  notifyUndo(`Ahora hay ${sayUnits(oCount.units)}`, () => store.drop('movements', sMove))
}

/* --- Leaving the shelf --------------------------------------------------------------------------- */
const bUsed = computed(() => Object.values(oDoc.value.movements).some((oMovement) => 'lines' in oMovement && oMovement.lines.some((oLine) => oLine.product === oProps.id)))
const sFans = computed(() => {
  const aFans = customerFacts(oDoc.value, store.oLedger.value).map((oFacts) => ({ name: oFacts.customer.name, units: oFacts.usual.find((oItem) => oItem.product === oProps.id)?.units ?? 0 })).filter((oFan) => oFan.units).sort((oOne, oOther) => oOther.units - oOne.units)
  return aFans.slice(0, 3).map((oFan) => oFan.name).join(', ')
})
const retire = async (): Promise<void> => {
  const oBefore = oKnown.value!
  await store.saveProduct({ ...oBefore, retired: !oBefore.retired })
  oEmit('done')
  notifyUndo(oBefore.retired ? `${oBefore.name} vuelve a la venta` : `${oBefore.name} ya no se vende. Está en Retirados`, () => store.saveProduct({ ...oBefore }))
}
const remove = async (): Promise<void> => {
  const oBefore = oKnown.value!
  oEmit('done')
  await store.drop('products', oBefore.id)
  notifyUndo(`Borrado: ${oBefore.name}`, () => store.saveProduct({ ...oBefore }))
}
</script>

<template>
  <PhotoCropper v-if="oPicture" :picture="oPicture" @done="setPhoto" @cancel="oPicture = null" />
  <form v-show="!oPicture" class="stack product" @submit.prevent="save()">
    <div class="top">
      <button type="button" class="take" :class="{ 'is-over': bOver }" :aria-label="oKnown?.photo || sNewUrl ? 'Cambiar la foto' : 'Añadir una foto'" @click="oFile?.click()" @dragover.prevent="bOver = true" @dragleave="bOver = false" @drop.prevent="take($event.dataTransfer?.files[0])">
        <img v-if="sNewUrl" :src="sNewUrl" alt="" />
        <ProductPhoto v-else-if="oKnown?.photo" :photo="oKnown.photo" :name="oForm.name" />
        <span v-else class="take-empty"><AppIcon name="camera" :size="32" />Añadir foto</span>
        <span v-if="sNewUrl || oKnown?.photo" class="take-change"><AppIcon name="camera" :size="20" /></span>
      </button>
      <input ref="oFile" type="file" accept="image/*" hidden @change="onFile" />
      <div class="stack fields">
        <label class="field"><span>Nombre</span><input ref="oName" v-model="oForm.name" class="input" maxlength="60" autocomplete="off" enterkeyhint="done" /></label>
        <div>
          <MoneyInput v-model="oForm.price" label="Precio en efectivo" />
          <p v-if="sByBizum && store.oSettings.value.bizumExtra" class="hint by-bizum">Por Bizum, {{ sByBizum }}</p>
        </div>
        <label class="field"><span>Categoría, si quieres</span><input v-model="oForm.category" class="input" maxlength="30" list="categories" autocomplete="off" /><datalist id="categories"><option v-for="sCategory in aCategories" :key="sCategory" :value="sCategory"></option></datalist></label>
      </div>
    </div>

    <!-- New: the units it starts with -->
    <section v-if="!oKnown" class="stack part">
      <h3>Lo que tienes ahora</h3>
      <div class="pair">
        <div class="field"><span>Unidades</span><StepperInput v-model="oFirst.units" label="Unidades" :min="0" /></div>
        <MoneyInput v-model="oFirst.cost" label="Te costó cada una" />
      </div>
      <p class="hint">Sin el coste, su beneficio contará como el precio entero.</p>
    </section>

    <!-- Known: what is left, and how to change it -->
    <section v-else class="stack part">
      <p class="left"><b class="figure">{{ iUnits }}</b><span>{{ iUnits === 1 ? 'unidad' : 'unidades' }}<small v-if="oShelf?.unitCost != null">Te cuesta {{ sayMoney(oShelf.unitCost) }} cada una</small></span></p>
      <div class="row">
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'buy'" @click="show('buy')"><AppIcon name="box" :size="20" />Comprar más</button>
        <button type="button" class="button button--line" :aria-expanded="sOpen === 'count'" @click="show('count')"><AppIcon name="scale" :size="20" />Corregir</button>
      </div>
      <div v-if="sOpen === 'buy'" class="stack inset">
        <div class="pair">
          <div class="field"><span>Entran</span><StepperInput v-model="oBuy.units" label="Unidades que entran" /></div>
          <MoneyInput v-model="oBuy.cost" label="Cada una" />
        </div>
        <div class="field"><span>Pagado con</span><SegmentedControl v-model="oBuy.method" :options="aMethods" label="Pagado con" small /></div>
        <button type="button" class="button button--main" @click="buy">Apuntar compra<template v-if="oBuy.cost"> de {{ sayMoney(oBuy.cost * oBuy.units) }}</template></button>
      </div>
      <div v-else-if="sOpen === 'count'" class="stack inset">
        <div class="field"><span>Quedan de verdad</span><StepperInput v-model="oCount.units" label="Unidades que quedan" :min="0" /></div>
        <fieldset v-if="oCount.units < iUnits" class="reasons">
          <legend class="label">Por qué faltan</legend>
          <label v-for="(sReason, sKey) in mReasons" :key="sKey"><input v-model="oCount.reason" type="radio" name="reason" :value="sKey" /><span>{{ sReason }}</span></label>
        </fieldset>
        <button type="button" class="button button--main" @click="count">Dejarlo en {{ oCount.units }}</button>
      </div>
      <p v-if="oShelf?.sold" class="hint">Has vendido {{ oShelf.sold }}<template v-if="oShelf.lastSale">, la última vez {{ sayAgo(dayOf(oShelf.lastSale)) }}</template>.<template v-if="sFans"> Lo compran sobre todo {{ sFans }}.</template></p>
    </section>

    <p v-if="sError" class="form-error" role="alert">{{ sError }}</p>
    <div class="end">
      <button type="submit" class="button button--main" :class="{ 'is-loading': bBusy }">{{ oKnown ? 'Guardar' : 'Añadir producto' }}</button>
      <button v-if="!oKnown" type="button" class="button button--line" :disabled="bBusy" @click="save(true)">Añadir y seguir</button>
      <template v-else>
        <button type="button" class="button button--line" @click="retire">{{ oKnown.retired ? 'Volver a vender' : 'Dejar de vender' }}</button>
        <HoldButton v-if="!bUsed" @confirm="remove" />
      </template>
    </div>
  </form>
</template>

<style scoped>
.product { gap: var(--s-3); }
.top { display: grid; grid-template-columns: 132px minmax(0, 1fr); gap: var(--s-2); align-items: start; }
.take { position: relative; display: block; width: 100%; aspect-ratio: 9 / 16; border-radius: var(--r-photo); overflow: hidden; background: var(--well); transition: transform var(--time-touch) var(--ease-soft), box-shadow var(--time-touch); }
.take:active { transform: scale(0.98); }
.take.is-over { box-shadow: 0 0 0 3px var(--focus); }
.take img { width: 100%; height: 100%; object-fit: cover; }
.take-empty { display: grid; justify-items: center; align-content: center; gap: var(--s-1); height: 100%; font-weight: 640; box-shadow: inset 0 0 0 1.5px var(--line-strong); border-radius: var(--r-photo); }
.take-change { position: absolute; right: 8px; bottom: 8px; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: #171b21; color: #fff; }
.fields { gap: 12px; }
.by-bizum { margin-top: 4px; }
.part { padding-top: var(--s-3); border-top: 1px solid var(--line); }
.left { display: flex; align-items: center; gap: 12px; line-height: 1.2; font-weight: 640; }
.left b { font-size: 3.5rem; }
.left small { display: block; font-size: var(--t-small); font-weight: 480; color: var(--ink-soft); }
.button[aria-expanded='true'] { background: var(--paper-hover); box-shadow: inset 0 0 0 1.5px var(--ink); }
.inset { padding: var(--s-2); border-radius: var(--r-panel); background: var(--paper-hover); }
.reasons { display: flex; flex-wrap: wrap; gap: var(--s-1); }
.reasons legend { margin-bottom: 6px; }
.reasons label { position: relative; }
.reasons input { position: absolute; inset: 0; opacity: 0; margin: 0; width: 100%; height: 100%; cursor: pointer; }
.reasons span { display: grid; place-items: center; min-height: 40px; padding: 0 14px; border-radius: 20px; font-weight: 600; box-shadow: inset 0 0 0 1.5px var(--line-strong); transition: background-color var(--time-touch), color var(--time-touch); }
.reasons input:checked + span { background: var(--ink); color: var(--on-ink); box-shadow: none; }
.reasons input:focus-visible + span { outline: 3px solid var(--focus); outline-offset: 3px; }
.end { display: flex; flex-wrap: wrap; gap: var(--s-1); }
.end .button--main { flex: 1; min-width: 150px; }
@media (min-width: 720px) { .top { grid-template-columns: 180px minmax(0, 1fr); gap: var(--s-3); } }
</style>

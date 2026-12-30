/* «Generar foto»: draws the collage and leaves it copied, all in the same tap.

   It lives outside the component on purpose: Safari only lets a page copy inside the tap,
   so the copy starts right there, with a picture that is still on its way. */

import { computed, ref, shallowRef } from 'vue'
import { markOf } from '../domain/collage'
import { shelfOrder, unitsLeft } from '../domain/ledger'
import type { Product, Settings } from '../domain/types'
import { photoBlob } from './photos'
import { copyPicture, drawCollage, toPng } from './picture'
import { store } from './store'

export type CopyState = 'no' | 'copying' | 'copied' | 'failed'

const oPng = shallowRef<Blob | null>(null)
const sUrl = ref('')
const oShape = ref({ w: 9, h: 16 })
const bDrawing = ref(false)
const sCopy = ref<CopyState>('no')
const sError = ref('')
let iDrawing = 0
let oLatest: Promise<Blob> | null = null

const oOptions = computed(() => store.oSettings.value.photo)
const units = (oProduct: Product): number => unitsLeft(store.oLedger.value, oProduct.id)
/** Everything that is still sold. Sold out ones only if they are wanted. */
const aCandidates = computed(() => shelfOrder(Object.values(store.oDoc.value.products).filter((oProduct) => !oProduct.retired && (oOptions.value.soldOut || units(oProduct) > 0)), store.oLedger.value))
const isIn = (sProduct: string): boolean => !oOptions.value.hidden.includes(sProduct)
const aChosen = computed(() => aCandidates.value.filter((oProduct) => isIn(oProduct.id)))
const iSoldOut = computed(() => Object.values(store.oDoc.value.products).filter((oProduct) => !oProduct.retired && units(oProduct) <= 0).length)

function draw(): Promise<Blob> {
  const iThis = ++iDrawing
  bDrawing.value = true
  sCopy.value = 'no'
  const aTiles = aChosen.value.map((oProduct) => ({
    name: oProduct.name, price: oProduct.price, mark: markOf(units(oProduct)),
    photo: oProduct.photo ? () => photoBlob(oProduct.photo!) : null,
  }))
  const { names: bNames, prices: bPrices } = oOptions.value
  oLatest = (async () => {
    try {
      const oCanvas = await drawCollage(aTiles, { names: bNames, prices: bPrices })
      const oBlob = await toPng(oCanvas)
      if (iThis === iDrawing) {
        if (sUrl.value) URL.revokeObjectURL(sUrl.value)
        sUrl.value = URL.createObjectURL(oBlob)
        oShape.value = { w: oCanvas.width, h: oCanvas.height }
        oPng.value = oBlob
      }
      oCanvas.width = oCanvas.height = 0 // frees the memory now, not when Safari feels like it
      return oBlob
    } finally {
      if (iThis === iDrawing) bDrawing.value = false
    }
  })()
  oLatest.catch(() => undefined)
  return oLatest
}

/** Call it straight from the tap. */
async function copy(oPicture: Promise<Blob> = oLatest ?? draw()): Promise<void> {
  const iThis = iDrawing
  sCopy.value = 'copying'
  sError.value = ''
  try {
    await copyPicture(oPicture)
    if (iThis === iDrawing) sCopy.value = 'copied'
  } catch (oError) {
    if (iThis !== iDrawing) return
    sCopy.value = 'failed'
    sError.value = oError instanceof Error && !(oError instanceof DOMException) ? oError.message : 'El navegador no ha dejado copiarla. Prueba otra vez.'
  }
}
const start = (): void => {
  if (aChosen.value.length) void copy(draw())
}

const change = async (fnChange: (oPhoto: Settings['photo']) => void): Promise<void> => {
  await store.changeSettings((oDraft) => fnChange(oDraft.photo))
  if (aChosen.value.length) void draw()
}
const toggle = (sProduct: string): Promise<void> =>
  change((oPhoto) => (oPhoto.hidden = oPhoto.hidden.includes(sProduct) ? oPhoto.hidden.filter((sOther) => sOther !== sProduct) : [...oPhoto.hidden, sProduct]))
const all = (bIn: boolean): Promise<void> => change((oPhoto) => (oPhoto.hidden = bIn ? [] : aCandidates.value.map((oProduct) => oProduct.id)))

const file = (): File => new File([oPng.value!], 'productos.png', { type: 'image/png' })
const canShare = (): boolean => !!navigator.canShare && navigator.canShare({ files: [new File([], 'a.png', { type: 'image/png' })] })
async function share(): Promise<void> {
  try {
    await navigator.share({ files: [file()] })
  } catch {
    /* closed without choosing anyone */
  }
}
const download = (): void => {
  Object.assign(document.createElement('a'), { href: sUrl.value, download: 'productos.png' }).click()
}

export const studio = { sUrl, oShape, bDrawing, sCopy, sError, oPng, oOptions, aCandidates, aChosen, iSoldOut, units, isIn, start, draw, copy, change, toggle, all, canShare, share, download }

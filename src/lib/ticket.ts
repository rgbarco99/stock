/* The sale being made: what has been tapped on the shelf and who it is for. */

import { computed, reactive } from 'vue'
import { extraFor, linesTotal, unitsLeft, unitsOf } from '../domain/ledger'
import type { Cents } from '../domain/money'
import type { Draft } from './store'
import type { Adjustment, Line, Method, Product, Sale } from '../domain/types'
import { store } from './store'

const oState = reactive<{ lines: Line[]; customer: string | null }>({ lines: [], customer: null })

const inTicket = (sProduct: string): number => oState.lines.find((oLine) => oLine.product === sProduct)?.units ?? 0
/** What can still be added: never more than there is. */
const left = (sProduct: string): number => Math.max(0, unitsLeft(store.oLedger.value, sProduct) - inTicket(sProduct))

/** false when there are no more units. */
const add = (oProduct: Product): boolean => {
  if (!left(oProduct.id)) return false
  const oLine = oState.lines.find((oItem) => oItem.product === oProduct.id)
  if (oLine) oLine.units++
  else oState.lines.push({ product: oProduct.id, units: 1, price: oProduct.price })
  return true
}
const setUnits = (sProduct: string, iUnits: number): void => {
  const oLine = oState.lines.find((oItem) => oItem.product === sProduct)
  if (!oLine) return
  oLine.units = Math.min(iUnits, Math.max(0, unitsLeft(store.oLedger.value, sProduct)))
  if (oLine.units <= 0) oState.lines = oState.lines.filter((oItem) => oItem !== oLine)
  if (!oState.lines.length) oState.customer = null
}
const setPrice = (sProduct: string, iPrice: Cents): void => {
  const oLine = oState.lines.find((oItem) => oItem.product === sProduct)
  if (oLine) oLine.price = iPrice
}
const clear = (): void => {
  oState.lines = []
  oState.customer = null
}
const iUnits = computed(() => unitsOf(oState.lines))
const totalBy = (sMethod: Method): Cents => linesTotal(oState.lines) + extraFor(store.oSettings.value, sMethod, iUnits.value)

/** Writes the sale down and leaves the ticket empty. null: the customer will pay later. */
async function charge(sMethod: Method | null): Promise<Draft<Sale>> {
  const oSale: Draft<Sale> = {
    id: crypto.randomUUID(), kind: 'sale', at: new Date().toISOString(), note: '',
    lines: oState.lines.map((oLine) => ({ ...oLine })), customer: oState.customer,
    paid: sMethod !== null, method: sMethod, extra: extraFor(store.oSettings.value, sMethod, iUnits.value),
  }
  clear()
  await store.saveMovement(oSale)
  return oSale
}

/** Nobody pays: the units leave the shelf, and who took them stays written down. */
async function give(): Promise<Draft<Adjustment>> {
  const oGift: Draft<Adjustment> = {
    id: crypto.randomUUID(), kind: 'adjust', reason: 'gift', at: new Date().toISOString(), note: '',
    lines: oState.lines.map((oLine) => ({ product: oLine.product, units: -oLine.units, price: 0 })), customer: oState.customer,
  }
  clear()
  await store.saveMovement(oGift)
  return oGift
}

export const ticket = { oState, iUnits, inTicket, left, add, setUnits, setPrice, clear, totalBy, charge, give }

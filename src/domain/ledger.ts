/* The accounts, worked out from the movements.

   Cost: weighted average of what was paid, like the moving average price of SAP. Each
   sale takes units out at the average of that moment, so its profit does not change with
   what is bought later. Correct an old purchase and everything after it is redone. */

import type { Cents } from './money'
import type { Customer, DataDoc, Line, Method, Movement, Product, Sale, Settings } from './types'

export interface Shelf {
  units: number
  /** What the units on the shelf cost, all together. */
  value: Cents
  /** Average cost of one unit; null if it was never bought. */
  unitCost: Cents | null
  sold: number
  lastSale: string | null
}
export interface SaleResult {
  total: Cents
  units: number
  cost: Cents
  profit: Cents
  /** By product, for the rankings. The extra of Bizum is shared out by units. */
  byProduct: { product: string; units: number; income: Cents; profit: Cents }[]
}
export interface Ledger {
  shelves: Map<string, Shelf>
  sales: Map<string, SaleResult>
  /** What broken units, gifts and own use cost, by movement. */
  losses: Map<string, Cents>
  /** Everything that has been paid to me, and everything I have paid for the stock. */
  earned: Cents
  spent: Cents
  owed: Cents
  /** Products sold more times than there were units: two devices sold the last one. */
  short: string[]
}

export const unitsOf = (aLines: Line[]): number => aLines.reduce((iSum, oLine) => iSum + oLine.units, 0)
export const linesTotal = (aLines: Line[]): Cents => Math.round(aLines.reduce((fSum, oLine) => fSum + oLine.units * oLine.price, 0))
export const saleTotal = (oSale: Pick<Sale, 'lines' | 'extra'>): Cents => linesTotal(oSale.lines) + oSale.extra
export const extraFor = (oSettings: Pick<Settings, 'bizumExtra' | 'bizumPer'>, sMethod: Method | null, iUnits: number): Cents =>
  sMethod !== 'bizum' || iUnits <= 0 ? 0 : oSettings.bizumPer === 'unit' ? oSettings.bizumExtra * iUnits : oSettings.bizumExtra

const PRIORITY: Record<Movement['kind'], number> = { purchase: 0, adjust: 1, sale: 2 }
export const inOrder = (oDoc: DataDoc): Movement[] =>
  Object.values(oDoc.movements).sort((oOne, oOther) => oOne.at.localeCompare(oOther.at) || PRIORITY[oOne.kind] - PRIORITY[oOther.kind] || oOne.id.localeCompare(oOther.id))

export function buildLedger(oDoc: DataDoc): Ledger {
  const aMovements = inOrder(oDoc)
  const oLedger: Ledger = { shelves: new Map(), sales: new Map(), losses: new Map(), earned: 0, spent: 0, owed: 0, short: [] }
  // A sale written before its purchase takes the cost of the first purchase there is
  const mFirstCost = new Map<string, Cents>()
  for (const oMovement of aMovements) {
    if (oMovement.kind === 'purchase') for (const oLine of oMovement.lines) if (!mFirstCost.has(oLine.product)) mFirstCost.set(oLine.product, oLine.price)
  }
  const shelf = (sProduct: string): Shelf => {
    let oShelf = oLedger.shelves.get(sProduct)
    if (!oShelf) oLedger.shelves.set(sProduct, (oShelf = { units: 0, value: 0, unitCost: mFirstCost.get(sProduct) ?? null, sold: 0, lastSale: null }))
    return oShelf
  }
  /** Moves units at the average cost and says how much they were worth. */
  const move = (oShelf: Shelf, iUnits: number): Cents => {
    const fValue = iUnits * (oShelf.unitCost ?? 0)
    oShelf.units += iUnits
    oShelf.value = oShelf.units === 0 ? 0 : oShelf.value + fValue
    return Math.abs(fValue)
  }

  for (const oMovement of aMovements) {
    if (oMovement.kind === 'purchase') {
      for (const oLine of oMovement.lines) {
        const oShelf = shelf(oLine.product)
        oShelf.units += oLine.units
        oShelf.value += oLine.units * oLine.price
        // With units owed from before, the average would make no sense: the last price is taken
        oShelf.unitCost = oShelf.units > oLine.units ? oShelf.value / oShelf.units : oLine.price
        oShelf.value = oShelf.units * oShelf.unitCost
      }
      oLedger.spent += linesTotal(oMovement.lines)
    } else if (oMovement.kind === 'adjust') {
      let fLost = 0
      for (const oLine of oMovement.lines) {
        const fValue = move(shelf(oLine.product), oLine.units)
        fLost += oLine.units < 0 ? fValue : -fValue
      }
      oLedger.losses.set(oMovement.id, Math.round(fLost))
    } else {
      const iUnits = unitsOf(oMovement.lines)
      const iTotal = saleTotal(oMovement)
      let fCost = 0
      const aByProduct: SaleResult['byProduct'] = []
      for (const oLine of oMovement.lines) {
        const oShelf = shelf(oLine.product)
        const fLineCost = move(oShelf, -oLine.units)
        const fIncome = oLine.units * oLine.price + (iUnits ? (oMovement.extra * oLine.units) / iUnits : 0)
        oShelf.sold += oLine.units
        oShelf.lastSale = oMovement.at
        fCost += fLineCost
        aByProduct.push({ product: oLine.product, units: oLine.units, income: fIncome, profit: fIncome - fLineCost })
      }
      oLedger.sales.set(oMovement.id, { total: iTotal, units: iUnits, cost: Math.round(fCost), profit: Math.round(iTotal - fCost), byProduct: aByProduct })
      if (oMovement.paid) oLedger.earned += iTotal
      else oLedger.owed += iTotal
    }
  }
  oLedger.short = [...oLedger.shelves].filter(([sProduct, oShelf]) => oShelf.units < 0 && oDoc.products[sProduct]).map(([sProduct]) => sProduct)
  return oLedger
}

/** What a movement does to the balance. What is owed does nothing until it is paid. */
export const moneyOf = (oMovement: Movement): Cents =>
  oMovement.kind === 'purchase' ? -linesTotal(oMovement.lines) : oMovement.kind === 'sale' && oMovement.paid ? saleTotal(oMovement) : 0

/** Units of everything that is still sold: the total of the shelf. */
export const shelfUnits = (oDoc: DataDoc, oLedger: Ledger): number =>
  Object.values(oDoc.products).reduce((iSum, oProduct) => iSum + (oProduct.retired ? 0 : Math.max(0, unitsLeft(oLedger, oProduct.id))), 0)

export const unitsLeft = (oLedger: Ledger, sProduct: string): number => oLedger.shelves.get(sProduct)?.units ?? 0

/* --- The shelf ------------------------------------------------------------------------------------ */

const oCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
/** What can be sold first, then what has run out; by name inside each group. */
export const shelfOrder = (aProducts: Product[], oLedger: Ledger): Product[] =>
  [...aProducts].sort((oOne, oOther) => Number(unitsLeft(oLedger, oOne.id) <= 0) - Number(unitsLeft(oLedger, oOther.id) <= 0) || oCollator.compare(oOne.category, oOther.category) || oCollator.compare(oOne.name, oOther.name))
export const plain = (sText: string): string => sText.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/* --- Who buys ------------------------------------------------------------------------------------- */

export interface CustomerFacts {
  customer: Customer
  sales: number
  units: number
  spent: Cents
  profit: Cents
  owed: Cents
  last: string | null
  /** What they buy most, from more to less. */
  usual: { product: string; units: number }[]
}
export function customerFacts(oDoc: DataDoc, oLedger: Ledger): CustomerFacts[] {
  const mFacts = new Map<string, CustomerFacts>(Object.values(oDoc.customers).map((oCustomer) => [oCustomer.id, { customer: oCustomer, sales: 0, units: 0, spent: 0, profit: 0, owed: 0, last: null, usual: [] }]))
  for (const oMovement of Object.values(oDoc.movements)) {
    const oFacts = oMovement.kind === 'sale' && oMovement.customer ? mFacts.get(oMovement.customer) : undefined
    if (oMovement.kind !== 'sale' || !oFacts) continue
    const oResult = oLedger.sales.get(oMovement.id)!
    oFacts.sales++
    oFacts.units += oResult.units
    oFacts.spent += oResult.total
    oFacts.profit += oResult.profit
    if (!oMovement.paid) oFacts.owed += oResult.total
    if (!oFacts.last || oMovement.at > oFacts.last) oFacts.last = oMovement.at
    for (const oLine of oMovement.lines) {
      const oKnown = oFacts.usual.find((oItem) => oItem.product === oLine.product)
      if (oKnown) oKnown.units += oLine.units
      else oFacts.usual.push({ product: oLine.product, units: oLine.units })
    }
  }
  for (const oFacts of mFacts.values()) oFacts.usual.sort((oOne, oOther) => oOther.units - oOne.units)
  return [...mFacts.values()].sort((oOne, oOther) => Number(oOther.owed > 0) - Number(oOne.owed > 0) || (oOther.last ?? '').localeCompare(oOne.last ?? '') || oCollator.compare(oOne.customer.name, oOther.customer.name))
}
/** For the ticket: whoever buys often and lately goes first. A sale loses half its weight every 45 days. */
export function frequentCustomers(oDoc: DataDoc, oNow = new Date()): Customer[] {
  const mWeight = new Map<string, number>()
  for (const oMovement of Object.values(oDoc.movements)) {
    if (oMovement.kind !== 'sale' || !oMovement.customer) continue
    const fDays = Math.max(0, (oNow.getTime() - Date.parse(oMovement.at)) / 86_400_000)
    mWeight.set(oMovement.customer, (mWeight.get(oMovement.customer) ?? 0) + 0.5 ** (fDays / 45))
  }
  return Object.values(oDoc.customers).sort((oOne, oOther) => (mWeight.get(oOther.id) ?? 0) - (mWeight.get(oOne.id) ?? 0) || oCollator.compare(oOne.name, oOther.name))
}

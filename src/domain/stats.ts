import { addDays, addMonths, dayOf, daysBetween, monthLength, today, type Day } from './dates'
import { unitsLeft, type Ledger } from './ledger'
import type { Cents } from './money'
import type { DataDoc, Product } from './types'

export type Span = 'month' | 'year' | 'all'
export interface Period {
  span: Span
  from: Day
  to: Day
  /** Columns of the chart: days of the month, months of the year, or months or years. */
  buckets: string[]
  bucketOf: (sDay: Day) => string
}

export const firstDay = (oDoc: DataDoc): Day => {
  const aMoments = Object.values(oDoc.movements).map((oMovement) => oMovement.at)
  return aMoments.length ? dayOf(aMoments.reduce((sFirst, sAt) => (sAt < sFirst ? sAt : sFirst))) : today()
}
/** sAnchor is a month ("2026-12") for months and its year for years. */
export function periodFor(sSpan: Span, sAnchor: string, sFirst: Day, sToday = today()): Period {
  if (sSpan === 'month') {
    const iDays = monthLength(sAnchor)
    const aDays = Array.from({ length: iDays }, (_, iIndex) => `${sAnchor}-${String(iIndex + 1).padStart(2, '0')}`)
    return { span: sSpan, from: aDays[0], to: aDays[iDays - 1], buckets: aDays, bucketOf: (sDay) => sDay }
  }
  const byMonth = (sFrom: string, sTo: string): string[] => {
    const aMonths = [sFrom]
    while (aMonths[aMonths.length - 1] < sTo) aMonths.push(addMonths(aMonths[aMonths.length - 1], 1))
    return aMonths
  }
  const toMonth = (sDay: Day): string => sDay.slice(0, 7)
  if (sSpan === 'year') {
    const sYear = sAnchor.slice(0, 4)
    return { span: sSpan, from: `${sYear}-01-01`, to: `${sYear}-12-31`, buckets: byMonth(`${sYear}-01`, `${sYear}-12`), bucketOf: toMonth }
  }
  const aMonths = byMonth(sFirst.slice(0, 7), sToday.slice(0, 7))
  if (aMonths.length <= 24) return { span: sSpan, from: sFirst, to: sToday, buckets: aMonths, bucketOf: toMonth }
  const iFirstYear = Number(sFirst.slice(0, 4))
  return { span: sSpan, from: sFirst, to: sToday, buckets: Array.from({ length: Number(sToday.slice(0, 4)) - iFirstYear + 1 }, (_, iIndex) => String(iFirstYear + iIndex)), bucketOf: (sDay) => sDay.slice(0, 4) }
}

export interface Summary {
  income: Cents
  cost: Cents
  profit: Cents
  units: number
  sales: number
  losses: Cents
  owed: Cents
  /** What came in by each way, with the extra of Bizum apart. */
  cash: Cents
  bizum: Cents
  unsaid: Cents
  extra: Cents
  spent: Cents
  series: { bucket: string; income: Cents; cost: Cents; profit: Cents; units: number }[]
  best: { product: string; units: number; income: Cents; profit: Cents }[]
}
export function summarize(oDoc: DataDoc, oLedger: Ledger, oPeriod: Period): Summary {
  const mSeries = new Map(oPeriod.buckets.map((sBucket) => [sBucket, { bucket: sBucket, income: 0, cost: 0, profit: 0, units: 0 }]))
  const mBest = new Map<string, Summary['best'][number]>()
  const oSum: Summary = { income: 0, cost: 0, profit: 0, units: 0, sales: 0, losses: 0, owed: 0, cash: 0, bizum: 0, unsaid: 0, extra: 0, spent: 0, series: [], best: [] }
  for (const oMovement of Object.values(oDoc.movements)) {
    const sDay = dayOf(oMovement.at)
    if (sDay < oPeriod.from || sDay > oPeriod.to) continue
    if (oMovement.kind === 'purchase') oSum.spent += oMovement.lines.reduce((iSum, oLine) => iSum + oLine.units * oLine.price, 0)
    if (oMovement.kind === 'adjust') oSum.losses += oLedger.losses.get(oMovement.id) ?? 0
    if (oMovement.kind !== 'sale') continue
    const oResult = oLedger.sales.get(oMovement.id)!
    oSum.sales++
    oSum.units += oResult.units
    oSum.income += oResult.total
    oSum.cost += oResult.cost
    oSum.profit += oResult.profit
    oSum.extra += oMovement.extra
    oSum[!oMovement.paid ? 'owed' : (oMovement.method ?? 'unsaid')] += oResult.total
    const oBucket = mSeries.get(oPeriod.bucketOf(sDay))
    if (oBucket) {
      oBucket.income += oResult.total
      oBucket.cost += oResult.cost
      oBucket.profit += oResult.profit
      oBucket.units += oResult.units
    }
    for (const oPart of oResult.byProduct) {
      const oKnown = mBest.get(oPart.product) ?? { product: oPart.product, units: 0, income: 0, profit: 0 }
      mBest.set(oPart.product, { product: oPart.product, units: oKnown.units + oPart.units, income: oKnown.income + oPart.income, profit: oKnown.profit + oPart.profit })
    }
  }
  oSum.series = [...mSeries.values()]
  oSum.best = [...mBest.values()].sort((oOne, oOther) => oOther.profit - oOne.profit)
  return oSum
}

/** Money on the shelf: what it cost, and what it would bring at the price in cash. */
export function shelfWorth(oDoc: DataDoc, oLedger: Ledger): { units: number; cost: Cents; price: Cents } {
  const oWorth = { units: 0, cost: 0, price: 0 }
  for (const [sProduct, oShelf] of oLedger.shelves) {
    const oProduct = oDoc.products[sProduct]
    if (!oProduct || oShelf.units <= 0) continue
    oWorth.units += oShelf.units
    oWorth.cost += oShelf.value
    oWorth.price += oShelf.units * oProduct.price
  }
  return oWorth
}

const PACE_DAYS = 30
export interface Outlook {
  product: Product
  units: number
  days: number
}
/** At the pace of the last 30 days, when each one runs out. Only what sells and lasts two weeks or less. */
export function runningOut(oDoc: DataDoc, oLedger: Ledger, sToday = today()): Outlook[] {
  const sFrom = addDays(sToday, -PACE_DAYS + 1)
  const mSold = new Map<string, number>()
  for (const oMovement of Object.values(oDoc.movements)) {
    if (oMovement.kind !== 'sale' || dayOf(oMovement.at) < sFrom) continue
    for (const oLine of oMovement.lines) mSold.set(oLine.product, (mSold.get(oLine.product) ?? 0) + oLine.units)
  }
  return active(oDoc)
    .map((oProduct) => ({ product: oProduct, units: unitsLeft(oLedger, oProduct.id), days: Math.floor((unitsLeft(oLedger, oProduct.id) * PACE_DAYS) / (mSold.get(oProduct.id) ?? 0)) }))
    .filter((oItem) => oItem.units > 0 && oItem.days <= 14)
    .sort((oOne, oOther) => oOne.days - oOther.days)
}
/** With units on the shelf and nobody buying them for a month or more. */
export function notMoving(oDoc: DataDoc, oLedger: Ledger, sToday = today()): Outlook[] {
  return active(oDoc)
    .map((oProduct) => ({ product: oProduct, units: unitsLeft(oLedger, oProduct.id), days: daysBetween(dayOf(oLedger.shelves.get(oProduct.id)?.lastSale ?? oProduct.createdAt), sToday) }))
    .filter((oItem) => oItem.units > 0 && oItem.days >= 30)
    .sort((oOne, oOther) => oOther.days - oOne.days)
}
const active = (oDoc: DataDoc): Product[] => Object.values(oDoc.products).filter((oProduct) => !oProduct.retired)

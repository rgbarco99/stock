/* What is saved. Stock is never written down: it is the sum of the movements, so it
   always squares with them (see ledger.ts). */

import type { Cents } from './money'

export const EPOCH = '1970-01-01T00:00:00.000Z'

export type Method = 'cash' | 'bizum'
export type AdjustReason = 'count' | 'broken' | 'gift' | 'own'

interface Row {
  id: string
  updatedAt: string
  /** Set on what came from a file to try the app, so that it can be taken away in one go. */
  origin?: string
}
export interface Product extends Row {
  name: string
  /** What it costs in cash. By Bizum, see Settings.bizumExtra. */
  price: Cents
  category: string
  photo: string | null
  /** No longer sold: out of the shelf and of the picture, but its history stays. */
  retired: boolean
  createdAt: string
}
export interface Customer extends Row {
  name: string
  note: string
}
export interface Line {
  product: string
  units: number
  /** Of one unit. In a purchase it may have a fraction of a cent: 100 € between 3. */
  price: Cents
}
interface MovementRow extends Row {
  at: string
  note: string
}
export interface Sale extends MovementRow {
  kind: 'sale'
  lines: Line[]
  customer: string | null
  paid: boolean
  /** null: paid, but nobody wrote down how. */
  method: Method | null
  /** Added on top of the lines, for paying by Bizum. */
  extra: Cents
}
export interface Purchase extends MovementRow {
  kind: 'purchase'
  lines: Line[]
  method: Method | null
}
export interface Adjustment extends MovementRow {
  kind: 'adjust'
  /** Units may be negative here, and the price is not used. */
  lines: Line[]
  reason: AdjustReason
}
export interface CashEntry extends MovementRow {
  kind: 'cash'
  amount: Cents
  /** 'count': the difference found when counting the notes. */
  reason: 'in' | 'out' | 'count'
}
export type Movement = Sale | Purchase | Adjustment | CashEntry

export interface Settings {
  bizumExtra: Cents
  bizumPer: 'unit' | 'sale'
  photo: { names: boolean; prices: boolean; soldOut: boolean; hidden: string[] }
  updatedAt: string
}
export interface DataDoc {
  v: 1
  products: Record<string, Product>
  customers: Record<string, Customer>
  movements: Record<string, Movement>
  /** Deleted ids and when, so that an old copy in another device does not bring them back. */
  gone: Record<string, string>
  settings: Settings
}

export type Table = 'products' | 'customers' | 'movements'
export type Op =
  | { kind: 'products'; row: Product }
  | { kind: 'customers'; row: Customer }
  | { kind: 'movements'; row: Movement }
  | { kind: 'drop'; table: Table; id: string; at: string }
  | { kind: 'settings'; settings: Settings }

export const emptyDoc = (): DataDoc => ({
  v: 1,
  products: {},
  customers: {},
  movements: {},
  gone: {},
  settings: { bizumExtra: 200, bizumPer: 'unit', photo: { names: false, prices: false, soldOut: true, hidden: [] }, updatedAt: EPOCH },
})

/** Between two changes of the same thing, the latest one wins. Never touches what it is given. */
export function applyOps(oDoc: DataDoc, aOps: Op[]): DataDoc {
  if (!aOps.length) return oDoc
  const oNext: DataDoc = { ...oDoc, products: { ...oDoc.products }, customers: { ...oDoc.customers }, movements: { ...oDoc.movements }, gone: { ...oDoc.gone } }
  for (const oOp of aOps) {
    if (oOp.kind === 'settings') {
      if (oOp.settings.updatedAt >= oNext.settings.updatedAt) oNext.settings = oOp.settings
    } else if (oOp.kind === 'drop') {
      if ((oNext[oOp.table][oOp.id]?.updatedAt ?? '') > oOp.at) continue
      delete oNext[oOp.table][oOp.id]
      oNext.gone[oOp.id] = oOp.at
    } else {
      const mRows = oNext[oOp.kind] as Record<string, Row>
      if ((mRows[oOp.row.id]?.updatedAt ?? '') > oOp.row.updatedAt || (oNext.gone[oOp.row.id] ?? '') >= oOp.row.updatedAt) continue
      mRows[oOp.row.id] = oOp.row
      delete oNext.gone[oOp.row.id]
    }
  }
  return oNext
}

/* --- Reading a file that may be old, or not ours ------------------------------------------------ */

const isObject = (vValue: unknown): vValue is Record<string, unknown> => typeof vValue === 'object' && vValue !== null && !Array.isArray(vValue)
const text = (vValue: unknown): string => (typeof vValue === 'string' ? vValue : '')
const whole = (vValue: unknown): number => (Number.isFinite(vValue) ? Math.round(vValue as number) : 0)
const price = (vValue: unknown): number => (Number.isFinite(vValue) ? Math.round((vValue as number) * 1e4) / 1e4 : 0)
const moment = (vValue: unknown): string => (typeof vValue === 'string' && !Number.isNaN(Date.parse(vValue)) ? vValue : EPOCH)
const method = (vValue: unknown): Method | null => (vValue === 'cash' || vValue === 'bizum' ? vValue : null)

const rows = <T>(vTable: unknown, fnRead: (oRaw: Record<string, unknown>, oRow: Row) => T | null): Record<string, T> => {
  const mRows: Record<string, T> = {}
  for (const [sId, vRaw] of Object.entries(isObject(vTable) ? vTable : {})) {
    if (!isObject(vRaw)) continue
    const oRow = fnRead(vRaw, { id: sId, updatedAt: moment(vRaw.updatedAt), ...(vRaw.origin ? { origin: text(vRaw.origin) } : {}) })
    if (oRow) mRows[sId] = oRow
  }
  return mRows
}
const readLines = (vLines: unknown): Line[] =>
  (Array.isArray(vLines) ? vLines : []).filter((vLine) => isObject(vLine) && text(vLine.product) && whole(vLine.units) !== 0).map((oLine) => ({ product: text(oLine.product), units: whole(oLine.units), price: price(oLine.price) }))

const readMovement = (oRaw: Record<string, unknown>, oRow: Row): Movement | null => {
  const oBase = { ...oRow, at: moment(oRaw.at), note: text(oRaw.note) }
  if (oRaw.kind === 'cash') return { ...oBase, kind: 'cash', amount: whole(oRaw.amount), reason: oRaw.reason === 'in' || oRaw.reason === 'out' ? oRaw.reason : 'count' }
  const aLines = readLines(oRaw.lines)
  if (!aLines.length) return null
  if (oRaw.kind === 'sale') return { ...oBase, kind: 'sale', lines: aLines, customer: text(oRaw.customer) || null, paid: oRaw.paid !== false, method: method(oRaw.method), extra: whole(oRaw.extra) }
  if (oRaw.kind === 'purchase') return { ...oBase, kind: 'purchase', lines: aLines, method: method(oRaw.method) }
  if (oRaw.kind === 'adjust') return { ...oBase, kind: 'adjust', lines: aLines, reason: (['broken', 'gift', 'own'] as const).find((sReason) => sReason === oRaw.reason) ?? 'count' }
  return null
}

export function parseDoc(oRaw: unknown): DataDoc {
  const oClean = emptyDoc()
  if (!isObject(oRaw)) return oClean
  oClean.products = rows<Product>(oRaw.products, (oItem, oRow) => ({ ...oRow, name: text(oItem.name) || 'Sin nombre', price: Math.max(0, whole(oItem.price)), category: text(oItem.category), photo: text(oItem.photo) || null, retired: oItem.retired === true, createdAt: moment(oItem.createdAt) }))
  oClean.customers = rows<Customer>(oRaw.customers, (oItem, oRow) => (text(oItem.name) ? { ...oRow, name: text(oItem.name), note: text(oItem.note) } : null))
  oClean.movements = rows<Movement>(oRaw.movements, readMovement)
  for (const [sId, vAt] of Object.entries(isObject(oRaw.gone) ? oRaw.gone : {})) oClean.gone[sId] = moment(vAt)
  if (isObject(oRaw.settings)) {
    const oPhoto = isObject(oRaw.settings.photo) ? oRaw.settings.photo : {}
    oClean.settings = {
      bizumExtra: Number.isFinite(oRaw.settings.bizumExtra) ? Math.max(0, whole(oRaw.settings.bizumExtra)) : 200,
      bizumPer: oRaw.settings.bizumPer === 'sale' ? 'sale' : 'unit',
      photo: { names: oPhoto.names === true, prices: oPhoto.prices === true, soldOut: oPhoto.soldOut !== false, hidden: Array.isArray(oPhoto.hidden) ? oPhoto.hidden.map(text).filter(Boolean) : [] },
      updatedAt: moment(oRaw.settings.updatedAt),
    }
  }
  return oClean
}

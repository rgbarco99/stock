/* How movements are told. */

import { sayMoney, plural } from './money'
import { unitsOf } from './ledger'
import type { AdjustReason, DataDoc, Line, Method, Movement } from './types'

export const mMethods: Record<Method, string> = { cash: 'Cash', bizum: 'Bizum' }
export const mReasons: Record<AdjustReason, string> = { count: 'Recuento', broken: 'Roto', gift: 'Regalo', own: 'Para mí' }

export const nameOf = (oDoc: DataDoc, sProduct: string): string => oDoc.products[sProduct]?.name ?? 'Producto borrado'
export const customerName = (oDoc: DataDoc, sCustomer: string | null): string => (sCustomer ? (oDoc.customers[sCustomer]?.name ?? '') : '')

/** "2 Mango ice" or "Mango ice y 2 Lima"; from the third on, just how many. */
export const sayLines = (oDoc: DataDoc, aLines: Line[]): string => {
  const say = (oLine: Line): string => `${Math.abs(oLine.units) === 1 ? '' : `${Math.abs(oLine.units)} `}${nameOf(oDoc, oLine.product)}`
  if (aLines.length <= 2) return aLines.map(say).join(' y ')
  return `${say(aLines[0])}, ${say(aLines[1])} y ${plural(Math.abs(unitsOf(aLines.slice(2))), 'más', 'más')}`
}
export const sayTitle = (oDoc: DataDoc, oMovement: Movement): string => sayLines(oDoc, oMovement.lines)
/** Who it was for and what was noted down. How it was paid goes in its label. */
export const sayDetail = (oDoc: DataDoc, oMovement: Movement): string =>
  [oMovement.kind === 'purchase' ? '' : customerName(oDoc, oMovement.customer), oMovement.note].filter(Boolean).join(', ')

export type Tone = 'cash' | 'bizum' | 'gift' | 'debt' | 'plain'
/** The small label of a movement: how it was paid or, if there was no money, what it was. */
export const labelOf = (oMovement: Movement): { text: string; tone: Tone } | null => {
  if (oMovement.kind === 'adjust') return { text: mReasons[oMovement.reason], tone: oMovement.reason === 'gift' ? 'gift' : 'plain' }
  if (oMovement.kind === 'sale' && !oMovement.paid) return { text: 'Lo debe', tone: 'debt' }
  return oMovement.method ? { text: mMethods[oMovement.method], tone: oMovement.method } : null
}
export const sayUnits = (iUnits: number): string => plural(iUnits, 'unidad', 'unidades')
export { sayMoney }

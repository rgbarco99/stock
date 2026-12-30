/* How movements are told. */

import { plural, sayMoney } from './money'
import { unitsOf } from './ledger'
import type { AdjustReason, DataDoc, Line, Method, Movement } from './types'

export const mMethods: Record<Method, string> = { cash: 'Efectivo', bizum: 'Bizum' }
export const mReasons: Record<AdjustReason, string> = { count: 'Recuento', broken: 'Roto', gift: 'Regalo', own: 'Para mí' }
const mCash = { in: 'Efectivo que entra', out: 'Efectivo que sale', count: 'Recuento de efectivo' }

export const nameOf = (oDoc: DataDoc, sProduct: string): string => oDoc.products[sProduct]?.name ?? 'Producto borrado'
export const customerName = (oDoc: DataDoc, sCustomer: string | null): string => (sCustomer ? (oDoc.customers[sCustomer]?.name ?? '') : '')

/** "2 Mango ice" or "Mango ice y 2 Lima"; from the third on, just how many. */
export const sayLines = (oDoc: DataDoc, aLines: Line[]): string => {
  const say = (oLine: Line): string => `${Math.abs(oLine.units) === 1 ? '' : `${Math.abs(oLine.units)} `}${nameOf(oDoc, oLine.product)}`
  if (aLines.length <= 2) return aLines.map(say).join(' y ')
  return `${say(aLines[0])}, ${say(aLines[1])} y ${plural(Math.abs(unitsOf(aLines.slice(2))), 'más', 'más')}`
}
export const sayTitle = (oDoc: DataDoc, oMovement: Movement): string => (oMovement.kind === 'cash' ? mCash[oMovement.reason] : sayLines(oDoc, oMovement.lines))
export const sayDetail = (oDoc: DataDoc, oMovement: Movement): string => {
  if (oMovement.kind === 'cash') return oMovement.note
  if (oMovement.kind === 'adjust') return [mReasons[oMovement.reason], oMovement.note].filter(Boolean).join(', ')
  const sMethod = oMovement.method ? { cash: 'en efectivo', bizum: 'por Bizum' }[oMovement.method] : ''
  if (oMovement.kind === 'purchase') return [`Compra ${sMethod}`.trim(), oMovement.note].filter(Boolean).join(', ')
  const sWho = customerName(oDoc, oMovement.customer)
  return [sWho, oMovement.paid ? sMethod : '', oMovement.note].filter(Boolean).join(', ') || 'Sin cliente'
}
export const sayUnits = (iUnits: number): string => plural(iUnits, 'unidad', 'unidades')
export { sayMoney }

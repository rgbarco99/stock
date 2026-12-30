/* Money is counted in whole cents: 0.1 + 0.2 must be 0.3. */

export type Cents = number

const oWhole = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' } as Intl.NumberFormatOptions)
const oExact = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, useGrouping: 'always' } as Intl.NumberFormatOptions)

/** 1500 -> "15 €", 1550 -> "15,50 €" */
export const sayMoney = (iCents: Cents): string => {
  const iRounded = Math.round(iCents)
  return (iRounded % 100 === 0 ? oWhole : oExact).format(iRounded / 100).replace('-0', '0')
}
/** With its sign, for what comes in and goes out. */
export const saySigned = (iCents: Cents): string => (Math.round(iCents) > 0 ? `+${sayMoney(iCents)}` : sayMoney(iCents).replace('-', '−'))

/** "12,5", "12.50 €" or "1.200" -> cents. null when it is not an amount. */
export const parseMoney = (sTyped: string): Cents | null => {
  const sClean = sTyped.replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!/^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(sClean)) return null
  return Math.round(Number(sClean) * 100)
}
/** For a field: 1550 -> "15,50", 1500 -> "15" */
export const typeMoney = (iCents: Cents | null): string => (iCents === null ? '' : iCents % 100 === 0 ? String(iCents / 100) : (iCents / 100).toFixed(2).replace('.', ','))

export const plural = (iCount: number, sOne: string, sMany = `${sOne}s`): string => `${iCount.toLocaleString('es-ES')} ${iCount === 1 ? sOne : sMany}`

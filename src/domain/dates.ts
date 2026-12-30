/* Moments are ISO texts; days are "2026-12-30" in the local time of the device. */

export type Day = string

const pad = (iNumber: number): string => String(iNumber).padStart(2, '0')
export const dayOf = (sMoment: string | Date): Day => {
  const oDate = new Date(sMoment)
  return `${oDate.getFullYear()}-${pad(oDate.getMonth() + 1)}-${pad(oDate.getDate())}`
}
export const today = (): Day => dayOf(new Date())
const noon = (sDay: Day): Date => new Date(`${sDay}T12:00:00`)
export const addDays = (sDay: Day, iDays: number): Day => {
  const oDate = noon(sDay)
  oDate.setDate(oDate.getDate() + iDays)
  return dayOf(oDate)
}
export const daysBetween = (sFrom: Day, sTo: Day): number => Math.round((noon(sTo).getTime() - noon(sFrom).getTime()) / 86_400_000)
/** Moment for a movement written on some day: now if it is today, noon if it is another. */
export const momentOn = (sDay: Day, oNow = new Date()): string => (sDay === dayOf(oNow) ? oNow : noon(sDay)).toISOString()

const oLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const oWithYear = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
const oShort = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
const oMonth = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })
const oMonthName = new Intl.DateTimeFormat('es-ES', { month: 'short' })

export const capital = (sText: string): string => sText.charAt(0).toUpperCase() + sText.slice(1)
export const sayDay = (sDay: Day, sToday = today()): string => {
  const iAgo = daysBetween(sDay, sToday)
  if (iAgo === 0) return 'Hoy'
  if (iAgo === 1) return 'Ayer'
  return capital(sDay.slice(0, 4) === sToday.slice(0, 4) ? oLong.format(noon(sDay)) : oWithYear.format(noon(sDay)))
}
export const sayShort = (sDay: Day): string => oShort.format(noon(sDay)).replace('.', '')
export const sayMonth = (sMonth: string): string => capital(oMonth.format(noon(`${sMonth}-01`)).replace(' de ', ' '))
export const sayMonthName = (sMonth: string): string => capital(oMonthName.format(noon(`${sMonth}-01`)).replace('.', ''))
export const sayAgo = (sDay: Day, sToday = today()): string => {
  const iAgo = daysBetween(sDay, sToday)
  if (iAgo <= 0) return 'hoy'
  if (iAgo === 1) return 'ayer'
  if (iAgo < 60) return `hace ${iAgo} días`
  if (iAgo < 700) return `hace ${Math.round(iAgo / 30.4)} meses`
  return `hace ${Math.floor(iAgo / 365)} años`
}
export const monthLength = (sMonth: string): number => new Date(Number(sMonth.slice(0, 4)), Number(sMonth.slice(5, 7)), 0).getDate()
export const addMonths = (sMonth: string, iMonths: number): string => {
  const iTotal = Number(sMonth.slice(0, 4)) * 12 + Number(sMonth.slice(5, 7)) - 1 + iMonths
  return `${Math.floor(iTotal / 12)}-${pad((iTotal % 12) + 1)}`
}

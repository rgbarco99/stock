/* Sample data: cans of soda that do not exist, sold to people that do not exist. */

import { addDays, momentOn, today } from '../domain/dates'
import { applyOps, emptyDoc, type DataDoc, type Line, type Method, type Movement, type Op } from '../domain/types'
import { keepPhoto } from './photos'
import { PHOTO } from './picture'

/** name, category, price, cost, units bought, sky and ground of the photo, colour of the can, of the fruit */
const aCans: [string, string, number, number, number, string, string, string, string][] = [
  ['Mango helado', 'Fruta', 300, 120, 24, '#ffd9a0', '#f39b3a', '#f7a823', '#ffe08a'],
  ['Lima limón', 'Cítricos', 250, 95, 24, '#dff5c4', '#8fc653', '#5fae3b', '#e8f77c'],
  ['Sandía', 'Fruta', 300, 120, 18, '#ffd2d6', '#e2606f', '#d93a52', '#6fbf6a'],
  ['Cola clásica', 'Clásicas', 200, 70, 36, '#d9cfc8', '#6b4636', '#3b2219', '#c98a5a'],
  ['Frutos rojos', 'Fruta', 300, 125, 12, '#ead0f2', '#8d4aa8', '#6e2c8f', '#e0457b'],
  ['Naranja', 'Cítricos', 250, 90, 24, '#ffe0c2', '#ef7d2d', '#ec6a1c', '#ffc36b'],
  ['Menta polar', 'Clásicas', 250, 100, 10, '#cdf1ea', '#3fa695', '#1f8a7a', '#c8fff0'],
  ['Melocotón', 'Fruta', 300, 115, 15, '#ffe3d3', '#f1a07e', '#ee8b67', '#ffd7a8'],
  ['Pomelo rosa', 'Cítricos', 280, 110, 8, '#ffd9dc', '#ee7f8d', '#e9637a', '#fff0b8'],
  ['Uva', 'Fruta', 280, 110, 14, '#ddd6f7', '#6a5ab8', '#4e3fa1', '#b9a8ff'],
  ['Tónica', 'Clásicas', 220, 85, 20, '#d5e6f5', '#5d8fc0', '#336fa8', '#f4f9ff'],
  ['Coco', 'Fruta', 320, 140, 6, '#eef0ea', '#a8b09a', '#76806a', '#ffffff'],
]
const aNames = ['Lucía', 'Andrés', 'Marta', 'Óscar', 'Nuria', 'Iván']

function paint([sName, , , , , sSky, sGround, sCan, sFruit]: (typeof aCans)[number]): Promise<Blob> {
  const oCanvas = document.createElement('canvas')
  oCanvas.width = PHOTO.w
  oCanvas.height = PHOTO.h
  const oPen = oCanvas.getContext('2d')!
  const { w: iW, h: iH } = PHOTO
  const oWall = oPen.createLinearGradient(0, 0, 0, iH * 0.74)
  oWall.addColorStop(0, sSky)
  oWall.addColorStop(1, sGround)
  oPen.fillStyle = oWall
  oPen.fillRect(0, 0, iW, iH)
  oPen.fillStyle = 'rgb(0 0 0 / 0.16)'
  oPen.fillRect(0, iH * 0.74, iW, iH * 0.26)
  oPen.beginPath()
  oPen.ellipse(iW * 0.56, iH * 0.832, iW * 0.36, iH * 0.03, 0, 0, Math.PI * 2)
  oPen.fillStyle = 'rgb(0 0 0 / 0.28)'
  oPen.fill()
  // The can
  const [iX, iY, iWide, iHigh] = [iW * 0.23, iH * 0.24, iW * 0.54, iH * 0.59]
  oPen.save()
  oPen.beginPath()
  oPen.moveTo(iX + 36, iY)
  oPen.lineTo(iX + iWide - 36, iY)
  oPen.bezierCurveTo(iX + iWide - 20, iY + 30, iX + iWide, iY + 40, iX + iWide, iY + 90)
  oPen.lineTo(iX + iWide, iY + iHigh - 70)
  oPen.bezierCurveTo(iX + iWide, iY + iHigh - 30, iX + iWide - 26, iY + iHigh - 14, iX + iWide - 36, iY + iHigh)
  oPen.lineTo(iX + 36, iY + iHigh)
  oPen.bezierCurveTo(iX + 26, iY + iHigh - 14, iX, iY + iHigh - 30, iX, iY + iHigh - 70)
  oPen.lineTo(iX, iY + 90)
  oPen.bezierCurveTo(iX, iY + 40, iX + 20, iY + 30, iX + 36, iY)
  oPen.clip()
  oPen.fillStyle = sCan
  oPen.fillRect(iX, iY, iWide, iHigh)
  oPen.fillStyle = sFruit
  for (const [fX, fY, fR] of [[0.72, 0.62, 0.3], [0.24, 0.78, 0.17], [0.3, 0.52, 0.09], [0.86, 0.88, 0.12]]) {
    oPen.beginPath()
    oPen.arc(iX + iWide * fX, iY + iHigh * fY, iWide * fR, 0, Math.PI * 2)
    oPen.fill()
  }
  const oShine = oPen.createLinearGradient(iX, 0, iX + iWide, 0)
  for (const [fAt, sTone] of [[0, 'rgb(0 0 0 / 0.32)'], [0.16, 'rgb(255 255 255 / 0.34)'], [0.34, 'rgb(255 255 255 / 0)'], [0.78, 'rgb(0 0 0 / 0)'], [1, 'rgb(0 0 0 / 0.36)']] as const) oShine.addColorStop(fAt, sTone)
  oPen.fillStyle = oShine
  oPen.fillRect(iX, iY, iWide, iHigh)
  oPen.fillStyle = '#d3d8de'
  oPen.fillRect(iX, iY, iWide, 26)
  oPen.fillRect(iX, iY + iHigh - 18, iWide, 18)
  oPen.fillStyle = '#ffffff'
  oPen.textAlign = 'center'
  oPen.font = '800 104px "Sofia Sans Extra Condensed", sans-serif'
  sName.split(' ').forEach((sWord, iLine) => oPen.fillText(sWord, iX + iWide / 2, iY + 190 + iLine * 96, iWide * 0.86))
  oPen.restore()
  return new Promise((fnResolve) => oCanvas.toBlob((oBlob) => fnResolve(oBlob!), 'image/jpeg', 0.86))
}

export async function demoDoc(): Promise<DataDoc> {
  await document.fonts.load('800 104px "Sofia Sans Extra Condensed"').catch(() => undefined)
  const sToday = today()
  const at = (iAgo: number): string => momentOn(addDays(sToday, -iAgo))
  const aOps: Op[] = []
  let iId = 0
  const move = (oRow: object): void => void aOps.push({ kind: 'movements', row: { id: `m${iId++}`, note: '', updatedAt: at(0), ...oRow } as Movement })
  for (const [iIndex, aCan] of aCans.entries()) {
    const [sName, sCategory, iPrice, , , , , , ] = aCan
    aOps.push({ kind: 'products', row: { id: `p${iIndex}`, name: sName, category: sCategory, price: iPrice, photo: await keepPhoto(await paint(aCan), `demo-${iIndex}`), retired: sName === 'Coco', createdAt: at(92), updatedAt: at(0) } })
  }
  aNames.forEach((sName, iIndex) => aOps.push({ kind: 'customers', row: { id: `c${iIndex}`, name: sName, note: '', updatedAt: at(0) } }))
  move({ kind: 'cash', at: at(93), amount: 20000, reason: 'count' })
  move({ kind: 'purchase', at: at(92), method: 'cash', lines: aCans.slice(0, 7).map(([, , , iCost, iUnits], iIndex) => ({ product: `p${iIndex}`, units: iUnits, price: iCost })) })
  move({ kind: 'purchase', at: at(60), method: null, lines: aCans.slice(7).map(([, , , iCost, iUnits], iIndex) => ({ product: `p${iIndex + 7}`, units: iUnits, price: iCost })) })

  // The same sales every time: a small generator instead of chance
  let iSeed = 7
  const next = (iTop: number): number => (iSeed = (iSeed * 48271) % 2147483647) % iTop
  const mLeft = new Map(aCans.map(([, , , , iUnits], iIndex) => [`p${iIndex}`, iUnits]))
  // Some run out, some are nearly out, some hardly move
  const mKeep = new Map([['p2', 0], ['p4', 2], ['p6', 0], ['p8', 3], ['p10', 17], ['p9', 11], ['p11', 0], ['p1', 1]])
  for (let iAgo = 88; iAgo >= 0; iAgo -= 1 + next(2)) {
    const aLines: Line[] = []
    for (let iTimes = 1 + next(2); iTimes > 0; iTimes--) {
      const iPick = next(aCans.length)
      const sProduct = `p${iPick}`
      const iRoom = (mLeft.get(sProduct) ?? 0) - (mKeep.get(sProduct) ?? 5)
      if (iRoom <= 0 || (iPick >= 7 && iAgo > 58) || aLines.some((oLine) => oLine.product === sProduct)) continue
      const iUnits = Math.min(iRoom, 1 + next(3))
      mLeft.set(sProduct, mLeft.get(sProduct)! - iUnits)
      aLines.push({ product: sProduct, units: iUnits, price: aCans[iPick][2] })
    }
    if (!aLines.length) continue
    const sMethod: Method = next(3) ? 'cash' : 'bizum'
    const bOwed = iAgo > 1 && iAgo < 14 && next(3) === 0
    const iUnits = aLines.reduce((iSum, oLine) => iSum + oLine.units, 0)
    move({ kind: 'sale', at: at(iAgo), lines: aLines, customer: bOwed || next(5) ? `c${Math.min(next(6), next(6))}` : null, paid: !bOwed, method: bOwed ? null : sMethod, extra: !bOwed && sMethod === 'bizum' ? 50 * iUnits : 0 })
  }
  // What was left over from the plan is settled with a count, as in real life
  const aRest = [...mKeep].map(([sProduct, iKeep]) => ({ product: sProduct, units: iKeep - mLeft.get(sProduct)!, price: 0 })).filter((oLine) => oLine.units)
  if (aRest.length) move({ kind: 'adjust', at: at(20), reason: 'gift', note: 'Fiesta del barrio', lines: aRest })
  const oDoc = applyOps(emptyDoc(), aOps)
  return { ...oDoc, settings: { ...oDoc.settings, bizumExtra: 50 } }
}

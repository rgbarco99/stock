/* Pictures: every product photo is saved at the same size, 9:16, and the collage is drawn
   from them. */

import { layoutFor, type Mark } from '../domain/collage'
import { sayMoney, type Cents } from '../domain/money'

export const PHOTO = { w: 720, h: 1280 }

/** How a picture sits in the 9:16 frame: its centre, from 0 to 1, and its size (1 fills the frame). */
export interface Framing {
  x: number
  y: number
  zoom: number
  turns: number
}
const toBlob = (oCanvas: HTMLCanvasElement, sType: string, fQuality?: number): Promise<Blob> =>
  new Promise((fnResolve, fnReject) => oCanvas.toBlob((oBlob) => (oBlob ? fnResolve(oBlob) : fnReject(new Error('No se puede crear la imagen.'))), sType, fQuality))
const pen = (oCanvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const oPen = oCanvas.getContext('2d')
  if (!oPen) throw new Error('No se puede crear la imagen.')
  oPen.imageSmoothingQuality = 'high'
  return oPen
}

/** Scale at which a picture covers the frame, and the one at which it is seen whole. */
export const scalesFor = (oSize: { w: number; h: number }, iTurns: number, oFrame: { w: number; h: number }): { cover: number; whole: number } => {
  const [fWide, fHigh] = iTurns % 2 ? [oSize.h, oSize.w] : [oSize.w, oSize.h]
  return { cover: Math.max(oFrame.w / fWide, oFrame.h / fHigh), whole: Math.min(oFrame.w / fWide, oFrame.h / fHigh) }
}
/** Draws a picture in a frame. What it does not cover is filled with itself, large and blurred. */
export function drawFramed(oPen: CanvasRenderingContext2D, oPicture: ImageBitmap, oFrame: { w: number; h: number }, oFraming: Framing): void {
  const oSize = { w: oPicture.width, h: oPicture.height }
  const { cover: fCover } = scalesFor(oSize, oFraming.turns, oFrame)
  const paint = (fScale: number, fX: number, fY: number): void => {
    oPen.save()
    oPen.translate(oFrame.w * fX, oFrame.h * fY)
    oPen.rotate((oFraming.turns * Math.PI) / 2)
    oPen.scale(fScale, fScale)
    oPen.drawImage(oPicture, -oSize.w / 2, -oSize.h / 2)
    oPen.restore()
  }
  oPen.fillStyle = '#d9dce1'
  oPen.fillRect(0, 0, oFrame.w, oFrame.h)
  if (oFraming.zoom < 0.999) {
    // Blurred by making it tiny and large again, in two steps: Safari has no filters on a canvas
    const [oTiny, oSmall] = [[5, 9], [45, 80]].map(([iWide, iHigh]) => Object.assign(document.createElement('canvas'), { width: iWide, height: iHigh }))
    const oTinyPen = pen(oTiny)
    const fTiny = 5 / oFrame.w
    oTinyPen.translate(2.5, 4.5)
    oTinyPen.rotate((oFraming.turns * Math.PI) / 2)
    oTinyPen.scale(fCover * fTiny * 1.15, fCover * fTiny * 1.15)
    oTinyPen.drawImage(oPicture, -oSize.w / 2, -oSize.h / 2)
    pen(oSmall).drawImage(oTiny, 0, 0, 45, 80)
    oPen.drawImage(oSmall, 0, 0, oFrame.w, oFrame.h)
  }
  paint(fCover * oFraming.zoom, oFraming.x, oFraming.y)
}

export async function readPicture(oFile: Blob): Promise<ImageBitmap> {
  let oPicture: ImageBitmap
  try {
    oPicture = await createImageBitmap(oFile)
  } catch {
    throw new Error('No puedo leer esa foto. Si es .heic, ábrela en el iPhone o guárdala como JPG.')
  }
  // Large camera pictures are brought down once: dragging them stays smooth
  const fShrink = 2200 / Math.max(oPicture.width, oPicture.height)
  if (fShrink >= 1) return oPicture
  const oCanvas = document.createElement('canvas')
  oCanvas.width = Math.round(oPicture.width * fShrink)
  oCanvas.height = Math.round(oPicture.height * fShrink)
  pen(oCanvas).drawImage(oPicture, 0, 0, oCanvas.width, oCanvas.height)
  oPicture.close()
  return createImageBitmap(oCanvas)
}
export async function framePhoto(oPicture: ImageBitmap, oFraming: Framing): Promise<Blob> {
  const oCanvas = document.createElement('canvas')
  oCanvas.width = PHOTO.w
  oCanvas.height = PHOTO.h
  drawFramed(pen(oCanvas), oPicture, PHOTO, oFraming)
  return toBlob(oCanvas, 'image/jpeg', 0.86)
}

/* --- Collage --------------------------------------------------------------------------------------- */

export interface Tile {
  name: string
  price: Cents
  /** Opened when its turn comes and closed after drawing it: sixty at once do not fit in a phone. */
  photo: (() => Promise<Blob | null>) | null
  mark: Mark
}
const DISPLAY = '"Sofia Sans Extra Condensed", "Arial Narrow", sans-serif'
const TEXT = '"Sofia Sans", system-ui, sans-serif'
const INK = '#171b21'
const TAG = '#ff5a36'

const fitText = (oPen: CanvasRenderingContext2D, sText: string, fRoom: number): string => {
  if (oPen.measureText(sText).width <= fRoom) return sText
  let sCut = sText
  while (sCut && oPen.measureText(`${sCut}…`).width > fRoom) sCut = sCut.slice(0, -1).trimEnd()
  return `${sCut}…`
}
const splitName = (oPen: CanvasRenderingContext2D, sName: string, fRoom: number): string[] => {
  const aLines = ['']
  for (const sWord of sName.split(/\s+/)) {
    const sTry = aLines[aLines.length - 1] ? `${aLines[aLines.length - 1]} ${sWord}` : sWord
    if (aLines.length < 2 && aLines[0] && oPen.measureText(sTry).width > fRoom) aLines.push(sWord)
    else aLines[aLines.length - 1] = sTry
  }
  return aLines.map((sLine) => fitText(oPen, sLine, fRoom))
}

export async function drawCollage(aTiles: Tile[], oOptions: { names: boolean; prices: boolean }): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`800 40px ${DISPLAY}`, 'AGOTADO 123'), document.fonts.load(`600 40px ${TEXT}`, 'Aa')]).catch(() => undefined)
  const oLayout = layoutFor(aTiles.length, oOptions.names ? 0.34 : 0)
  const oCanvas = document.createElement('canvas')
  oCanvas.width = oLayout.width
  oCanvas.height = oLayout.height
  const oPen = pen(oCanvas)
  oPen.fillStyle = '#ffffff'
  oPen.fillRect(0, 0, oCanvas.width, oCanvas.height)
  const { w: iWide, h: iHigh } = oLayout.cell
  const fRound = iWide * 0.045

  for (const [iIndex, oTile] of aTiles.entries()) {
    const oPhoto = await oTile.photo?.().then((oBlob) => (oBlob ? createImageBitmap(oBlob) : null)).catch(() => null)
    const { x: iX, y: iY } = oLayout.places[iIndex]
    const bOut = oTile.mark === 'soldOut'
    oPen.save()
    oPen.beginPath()
    oPen.roundRect(iX, iY, iWide, iHigh, fRound)
    oPen.clip()
    if (oPhoto) {
      oPen.drawImage(oPhoto, iX, iY, iWide, iHigh)
      oPhoto.close()
    } else {
      oPen.fillStyle = '#dfe2e7'
      oPen.fillRect(iX, iY, iWide, iHigh)
      oPen.fillStyle = INK
      oPen.font = `800 ${Math.round(iWide * 0.17)}px ${DISPLAY}`
      oPen.textAlign = 'center'
      oPen.textBaseline = 'middle'
      splitName(oPen, oTile.name, iWide * 0.84).forEach((sLine, iLine, aLines) => oPen.fillText(sLine, iX + iWide / 2, iY + iHigh * 0.3 + (iLine - (aLines.length - 1) / 2) * iWide * 0.18))
    }
    if (bOut) {
      // Faded, with the word across. Mixed colours by hand: Safari has no filters on a canvas
      oPen.globalCompositeOperation = 'saturation'
      oPen.fillStyle = 'hsl(0 0% 50%)'
      oPen.fillRect(iX, iY, iWide, iHigh)
      oPen.globalCompositeOperation = 'source-over'
      oPen.fillStyle = 'rgb(23 27 33 / 0.5)'
      oPen.fillRect(iX, iY, iWide, iHigh)
      const iBand = Math.round(iWide * 0.34)
      oPen.fillStyle = INK
      oPen.fillRect(iX, iY + (iHigh - iBand) / 2, iWide, iBand)
      oPen.textAlign = 'center'
      oPen.textBaseline = 'alphabetic'
      oPen.fillStyle = '#ffffff'
      oPen.font = `800 100px ${DISPLAY}`
      const iSize = Math.min(iWide * 0.34, (100 * iWide * 0.86) / oPen.measureText('AGOTADO').width)
      oPen.font = `800 ${iSize}px ${DISPLAY}`
      const oBox = oPen.measureText('AGOTADO')
      oPen.fillText('AGOTADO', iX + iWide / 2, iY + iHigh / 2 + (oBox.actualBoundingBoxAscent - oBox.actualBoundingBoxDescent) / 2)
    }
    oPen.restore()

    if (typeof oTile.mark === 'number') {
      const fRadius = iWide * 0.125
      const oAt = { x: iX + iWide - fRadius - iWide * 0.05, y: iY + fRadius + iWide * 0.05 }
      oPen.beginPath()
      oPen.arc(oAt.x, oAt.y, fRadius + iWide * 0.014, 0, Math.PI * 2)
      oPen.fillStyle = '#ffffff'
      oPen.fill()
      oPen.beginPath()
      oPen.arc(oAt.x, oAt.y, fRadius, 0, Math.PI * 2)
      oPen.fillStyle = TAG
      oPen.fill()
      oPen.fillStyle = INK
      oPen.textAlign = 'center'
      oPen.textBaseline = 'alphabetic'
      oPen.font = `800 ${fRadius * 1.6}px ${DISPLAY}`
      const oBox = oPen.measureText(String(oTile.mark))
      oPen.fillText(String(oTile.mark), oAt.x, oAt.y + (oBox.actualBoundingBoxAscent - oBox.actualBoundingBoxDescent) / 2)
    }
    if (oOptions.prices && !bOut) {
      const iText = Math.round(iWide * 0.17)
      const sPrice = sayMoney(oTile.price)
      oPen.font = `800 ${iText}px ${DISPLAY}`
      const iBox = Math.round(oPen.measureText(sPrice).width + iText * 0.7)
      const iTall = Math.round(iText * 1.28)
      const oAt = { x: iX + iWide * 0.05, y: iY + iHigh - iTall - iWide * 0.05 }
      oPen.fillStyle = TAG
      oPen.beginPath()
      oPen.roundRect(oAt.x, oAt.y, iBox, iTall, iWide * 0.03)
      oPen.fill()
      oPen.fillStyle = INK
      oPen.textAlign = 'center'
      oPen.textBaseline = 'alphabetic'
      const oBox = oPen.measureText('0')
      oPen.fillText(sPrice, oAt.x + iBox / 2, oAt.y + (iTall + oBox.actualBoundingBoxAscent) / 2)
    }
    if (oOptions.names) {
      const iText = Math.round(iWide * 0.115)
      oPen.font = `600 ${iText}px ${TEXT}`
      oPen.fillStyle = INK
      oPen.textAlign = 'center'
      oPen.textBaseline = 'alphabetic'
      splitName(oPen, oTile.name, iWide * 0.96).forEach((sLine, iLine) => oPen.fillText(sLine, iX + iWide / 2, iY + iHigh + iText * (1.2 + iLine * 1.14)))
    }
  }
  return oCanvas
}
export const toPng = (oCanvas: HTMLCanvasElement): Promise<Blob> => toBlob(oCanvas, 'image/png')

/** Must be called in the same tap: Safari lets the picture arrive a moment later as a promise. */
export const copyPicture = (oPng: Promise<Blob>): Promise<void> => {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return Promise.reject(new Error('Este navegador no deja copiar imágenes. Usa Compartir o Descargar.'))
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': oPng })])
}

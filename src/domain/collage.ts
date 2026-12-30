/* The picture that is sent to people: every photo the same size, in 9:16. */

export type Mark = 'soldOut' | number | null

/** 0 left: sold out. 1 to 3: a small circle with the number. More: nothing. */
export const LOW_STOCK = 3
export const markOf = (iUnits: number): Mark => (iUnits <= 0 ? 'soldOut' : iUnits <= LOW_STOCK ? iUnits : null)

export interface CollageLayout {
  columns: number
  rows: number
  width: number
  height: number
  cell: { w: number; h: number }
  /** Top left corner of each photo. The last row, if it is not full, goes centred. */
  places: { x: number; y: number }[]
}

const MAX_COLUMNS = 8
/** An iPhone cannot draw more than 16 million pixels at once. */
const MAX_PIXELS = 12_000_000
/** Shape that looks well in a chat: a bit taller than wide. */
const BEST_SHAPE = 0.72

export const columnsFor = (iCount: number): number => {
  let iBest = 1
  let fBest = Infinity
  for (let iColumns = 1; iColumns <= Math.min(iCount, MAX_COLUMNS); iColumns++) {
    const iRows = Math.ceil(iCount / iColumns)
    const fEmpty = (iColumns * iRows - iCount) / iColumns
    const fShape = (iColumns * 9) / (iRows * 16)
    const fScore = Math.abs(Math.log(fShape / BEST_SHAPE)) + fEmpty * 1.3
    if (fScore < fBest - 1e-9) [iBest, fBest] = [iColumns, fScore]
  }
  return iBest
}

/** Total width by columns: enough to read each photo without making a file of 20 MB. */
const widthFor = (iColumns: number): number => [0, 1080, 1280, 1440, 1600, 1700, 1800, 1900, 2000][iColumns]

export function layoutFor(iCount: number, iFooter = 0): CollageLayout {
  const iColumns = columnsFor(Math.max(1, iCount))
  const iRows = Math.max(1, Math.ceil(iCount / iColumns))
  const iGap = 12
  const fRoom = (widthFor(iColumns) - iGap * (iColumns + 1)) / iColumns
  const fPixels = widthFor(iColumns) * iRows * (iGap + fRoom * (16 / 9 + iFooter))
  const iWide = Math.floor((fRoom * Math.min(1, Math.sqrt(MAX_PIXELS / fPixels))) / 9) * 9
  const oCell = { w: iWide, h: (iWide / 9) * 16 }
  const iStepY = oCell.h + iGap + Math.round(iWide * iFooter)
  const iWidth = iColumns * iWide + iGap * (iColumns + 1)
  const aPlaces = Array.from({ length: iCount }, (_, iIndex) => {
    const iRow = Math.floor(iIndex / iColumns)
    const iInRow = iRow === iRows - 1 ? iCount - iRow * iColumns : iColumns
    const iRowWidth = iInRow * iWide + (iInRow - 1) * iGap
    return { x: Math.round((iWidth - iRowWidth) / 2 + (iIndex % iColumns) * (iWide + iGap)), y: iGap + iRow * iStepY }
  })
  return { columns: iColumns, rows: iRows, width: iWidth, height: iGap + iRows * iStepY, cell: oCell, places: aPlaces }
}

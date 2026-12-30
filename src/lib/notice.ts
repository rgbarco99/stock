/* One notice at a time, at the bottom. With something to undo it stays longer, and what it
   undoes can also be found in Movimientos: nobody has to be quick. */

import { shallowRef } from 'vue'

export interface Notice {
  text: string
  action?: { label: string; run: () => void }
}
export const oNotice = shallowRef<Notice | null>(null)
let iTimer: ReturnType<typeof setTimeout> | undefined

export const dismiss = (): void => {
  clearTimeout(iTimer)
  oNotice.value = null
}
export function notify(sText: string, oAction?: Notice['action']): void {
  clearTimeout(iTimer)
  oNotice.value = { text: sText, action: oAction }
  iTimer = setTimeout(dismiss, oAction ? 8000 : 4000)
}
export const notifyUndo = (sText: string, fnUndo: () => unknown): void =>
  notify(sText, { label: 'Deshacer', run: () => { dismiss(); void fnUndo() } })

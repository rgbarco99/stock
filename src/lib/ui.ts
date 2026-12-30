/* Which place of the app is in sight, and the way to open a sheet from anywhere. */

import { ref } from 'vue'
import type { Movement } from '../domain/types'
import type { Draft } from './store'

export type Tab = 'stock' | 'moves' | 'people' | 'stats'
export interface Sheets {
  product: { id: string | null }
  movement: { draft: Draft<Movement>; isNew: boolean }
  cash: Record<string, never>
  customer: { id: string | null }
  studio: Record<string, never>
  settings: Record<string, never>
}
export const sTab = ref<Tab>('stock')
/** What Movimientos shows: everything, one kind, or what is owed. */
export type MovesFilter = 'all' | 'sale' | 'owed' | 'purchase' | 'other'
export const sMovesFilter = ref<MovesFilter>('all')

type Opener = <K extends keyof Sheets>(sSheet: K, oPayload: Sheets[K], oFrom: HTMLElement) => void
let fnOpener: Opener = () => undefined
export const registerSheets = (fnOpen: Opener): void => void (fnOpener = fnOpen)
export const openSheet: Opener = (sSheet, oPayload, oFrom) => fnOpener(sSheet, oPayload, oFrom)
export const from = (oEvent: Event): HTMLElement => oEvent.currentTarget as HTMLElement

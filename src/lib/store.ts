/* Everything, in memory and in sync.

     GitHub (private repo, one encrypted file)  <- source of truth
        |            ^
        v            |  queue of changes not sent yet
     base  +  queue  =  what the screen shows

   Every change goes to the queue and is on screen at once. The queue is sent a moment
   later as one commit, after the new photos. If another device saved first, its version is
   downloaded, the queue is applied on top and it is sent again. Without network the queue
   waits, also between visits: the local copy (encrypted too) lives in IndexedDB. */

import { computed, ref, shallowRef } from 'vue'
import { DATA_PATH, DATA_REPO } from '../config'
import { buildLedger, unitsLeft } from '../domain/ledger'
import { applyOps, emptyDoc, parseDoc, type Customer, type DataDoc, type Movement, type Op, type Product, type Settings, type Table } from '../domain/types'
import { fromB64, open, seal, toB64, type Sealed } from './crypto'
import { demoDoc } from './demo'
import { ConflictError } from './github'
import { idbGet, idbSet } from './idb'
import { forgetPhotos, keepPhoto, photoBlob, photosWaiting, restoreWaiting, sendPhotos } from './photos'
import { session } from './session'

export type SyncStatus = 'idle' | 'loading' | 'saving' | 'offline' | 'error'
/** Without the date, which is set when it is saved. */
export type Draft<T> = T extends { updatedAt: string } ? Omit<T, 'updatedAt'> : never

const KEY_BASE = 'base'
const KEY_QUEUE = 'queue'
const SEND_DELAY_MS = 600
const MAX_ATTEMPTS = 5

const oBase = shallowRef<{ doc: DataDoc; sha: string | null } | null>(null)
const aQueue = shallowRef<Op[]>([])
const sStatus = ref<SyncStatus>('loading')
const sError = ref('')
let iSendTimer: ReturnType<typeof setTimeout> | undefined
let oLock: Promise<unknown> = Promise.resolve()

const oDoc = computed<DataDoc>(() => (oBase.value ? applyOps(oBase.value.doc, aQueue.value) : emptyDoc()))
const oLedger = computed(() => buildLedger(oDoc.value))
const oSettings = computed(() => oDoc.value.settings)
const bReady = computed(() => oBase.value !== null)
const iPending = computed(() => aQueue.value.length)

const isDemo = (): boolean => session.sState.value === 'demo'
const masterKey = (): CryptoKey => {
  if (!session.oMasterKey.value) throw new Error('No hay sesión abierta.')
  return session.oMasterKey.value
}

/** Reads and writes never overlap: a slow read must not put an older version back. */
const exclusive = <T>(fnTask: () => Promise<T>): Promise<T> => {
  const oRun = oLock.then(fnTask, fnTask)
  oLock = oRun.catch(() => undefined)
  return oRun
}

const saveLocalBase = async (sText: string | null, sSha: string | null) => idbSet(KEY_BASE, { sText, sSha })
const saveLocalQueue = async () => idbSet(KEY_QUEUE, await seal(masterKey(), JSON.stringify(aQueue.value)))

async function restoreLocal(): Promise<void> {
  try {
    await restoreWaiting()
    const oLocal = await idbGet<{ sText: string | null; sSha: string | null }>(KEY_BASE)
    const oLocalQueue = await idbGet<Sealed>(KEY_QUEUE)
    if (oLocalQueue) aQueue.value = JSON.parse(await open(masterKey(), oLocalQueue)) as Op[]
    if (oLocal?.sText) {
      oBase.value = { doc: parseDoc(JSON.parse(await open(masterKey(), JSON.parse(oLocal.sText) as Sealed))), sha: oLocal.sSha }
    }
  } catch {
    // Written with another key (the app was set up again): start from the server copy
    aQueue.value = []
  }
}

async function pull(): Promise<void> {
  const oFile = await session.oClient.value!.readFile(DATA_REPO, DATA_PATH)
  if (oFile && oFile.sha === oBase.value?.sha) return
  const oNewDoc = oFile ? parseDoc(JSON.parse(await open(masterKey(), JSON.parse(oFile.text) as Sealed))) : emptyDoc()
  oBase.value = { doc: oNewDoc, sha: oFile?.sha ?? null }
  await saveLocalBase(oFile?.text ?? null, oFile?.sha ?? null)
}

async function push(): Promise<void> {
  for (let iAttempt = 1; aQueue.value.length > 0 || photosWaiting() > 0; iAttempt++) {
    try {
      await sendPhotos()
      if (!aQueue.value.length) return
      if (!oBase.value) await pull()
      const aSending = aQueue.value
      const oNext = applyOps(oBase.value!.doc, aSending)
      const sText = JSON.stringify(await seal(masterKey(), JSON.stringify(oNext)))
      // Commit messages can be read by anyone with access to the repository: they say nothing
      const sSha = await session.oClient.value!.writeFile(DATA_REPO, DATA_PATH, sText, oBase.value!.sha, 'Datos')
      oBase.value = { doc: oNext, sha: sSha }
      // Changes made while this was in flight stay for the next round
      aQueue.value = aQueue.value.slice(aSending.length)
      await saveLocalBase(sText, sSha)
      await saveLocalQueue()
      iAttempt = 0
    } catch (oError) {
      if (!(oError instanceof ConflictError) || iAttempt >= MAX_ATTEMPTS) throw oError
      await pull()
    }
  }
}

function sync(): Promise<void> {
  if (isDemo() || !session.oClient.value) return Promise.resolve()
  return exclusive(async () => {
    if (!navigator.onLine) {
      sStatus.value = 'offline'
      return
    }
    try {
      sStatus.value = aQueue.value.length ? 'saving' : 'loading'
      await pull()
      if (aQueue.value.length || photosWaiting()) {
        sStatus.value = 'saving'
        await push()
      }
      sStatus.value = 'idle'
      sError.value = ''
    } catch (oError) {
      // fetch() rejects with TypeError when there is no network
      const bNoNetwork = oError instanceof TypeError || !navigator.onLine
      sStatus.value = bNoNetwork ? 'offline' : 'error'
      sError.value = bNoNetwork ? '' : oError instanceof Error ? oError.message : String(oError)
    }
  })
}

async function init(): Promise<void> {
  if (isDemo()) {
    aQueue.value = []
    oBase.value = { doc: await demoDoc(), sha: null }
    sStatus.value = 'idle'
    return
  }
  sStatus.value = 'loading'
  await restoreLocal()
  await sync()
}

async function apply(aOps: Op[]): Promise<void> {
  if (!aOps.length) return
  // Plain copies: Vue proxies cannot be stored
  aQueue.value = [...aQueue.value, ...(JSON.parse(JSON.stringify(aOps)) as Op[])]
  if (isDemo()) return
  await saveLocalQueue()
  clearTimeout(iSendTimer)
  iSendTimer = setTimeout(() => void sync(), SEND_DELAY_MS)
}

/* --- Changes ------------------------------------------------------------------------------------ */

const now = (): string => new Date().toISOString()
/** Strictly later than what it replaces, even with the clock of this device behind. */
const after = (sTable: Table, sId: string): string => {
  const sKnown = [oDoc.value[sTable][sId]?.updatedAt ?? '', oDoc.value.gone[sId] ?? ''].sort()[1]
  const sNow = now()
  return sNow > sKnown ? sNow : new Date(Date.parse(sKnown) + 1).toISOString()
}
const put = (sTable: Table, oRow: { id: string }): Op => ({ kind: sTable, row: { ...oRow, updatedAt: after(sTable, oRow.id) } }) as Op

const saveProduct = (oRow: Draft<Product>, oFirstUnits?: Draft<Movement>): Promise<void> => apply([put('products', oRow), ...(oFirstUnits ? [put('movements', oFirstUnits)] : [])])
const saveCustomer = (oRow: Draft<Customer>): Promise<void> => apply([put('customers', oRow)])
const saveMovement = (oRow: Draft<Movement>): Promise<void> => apply([put('movements', oRow)])
const drop = (sTable: Table, sId: string): Promise<void> => apply([{ kind: 'drop', table: sTable, id: sId, at: after(sTable, sId) }])
const changeSettings = (fnChange: (oDraft: Settings) => void): Promise<void> => {
  const oDraft = JSON.parse(JSON.stringify(oSettings.value)) as Settings
  fnChange(oDraft)
  const sNow = now()
  return apply([{ kind: 'settings', settings: { ...oDraft, updatedAt: sNow > oDraft.updatedAt ? sNow : new Date(Date.parse(oDraft.updatedAt) + 1).toISOString() } }])
}

/** Would some product end up below zero with this movement instead of what it was (or without it, if null)?
    Says which one and how many there are. What was already below zero may only get better. */
function shortWith(sId: string, oNew: Draft<Movement> | null): { product: Product; units: number } | null {
  const oAfter = applyOps(oDoc.value, [oNew ? put('movements', oNew) : { kind: 'drop', table: 'movements', id: sId, at: after('movements', sId) }])
  const oNext = buildLedger(oAfter)
  for (const sProduct of oNext.short) {
    if (unitsLeft(oNext, sProduct) < Math.min(0, unitsLeft(oLedger.value, sProduct))) return { product: oDoc.value.products[sProduct], units: unitsLeft(oLedger.value, sProduct) }
  }
  return null
}

/* --- Copies ------------------------------------------------------------------------------------- */

/** Everything in one file, photos included. It is not encrypted. */
async function exportAll(): Promise<Blob> {
  const mPhotos: Record<string, string> = {}
  for (const oProduct of Object.values(oDoc.value.products)) {
    const oBlob = oProduct.photo ? await photoBlob(oProduct.photo) : null
    if (oBlob) mPhotos[oProduct.photo!] = toB64(await oBlob.arrayBuffer())
  }
  return new Blob([JSON.stringify({ app: 'stock', ...oDoc.value, photos: mPhotos })], { type: 'application/json' })
}

/** Adds what is in a file to what there is. The same file twice does not repeat anything: ids decide. */
async function importFile(sText: string): Promise<{ products: number; movements: number }> {
  const oRaw = JSON.parse(sText) as Record<string, unknown> | null
  if (oRaw?.app !== 'stock') throw new Error('Not a copy')
  const oIncoming = parseDoc(oRaw)
  const bFirst = !Object.keys(oDoc.value.products).length
  for (const [sId, vData] of Object.entries((oRaw.photos ?? {}) as Record<string, unknown>)) {
    if (typeof vData === 'string') await keepPhoto(new Blob([fromB64(vData)], { type: 'image/jpeg' }), sId)
  }
  const aOps: Op[] = (['products', 'customers', 'movements'] as const).flatMap((sTable) => Object.values(oIncoming[sTable]).map((oRow) => put(sTable, oRow)))
  if (bFirst && oRaw.settings) aOps.push({ kind: 'settings', settings: { ...oIncoming.settings, updatedAt: now() } })
  await apply(aOps)
  return { products: Object.keys(oIncoming.products).length, movements: Object.keys(oIncoming.movements).length }
}

const oTrial = computed(() => {
  const mine = <T extends { origin?: string }>(mRows: Record<string, T>): T[] => Object.values(mRows).filter((oRow) => oRow.origin)
  return { products: mine(oDoc.value.products), customers: mine(oDoc.value.customers), movements: mine(oDoc.value.movements) }
})
/** Takes away what came from a file to try the app. What has been used since then stays. */
async function dropTrial(): Promise<void> {
  const aOwn = Object.values(oDoc.value.movements).filter((oMovement) => !oMovement.origin)
  const mUsed = new Set(aOwn.flatMap((oMovement) => [...('lines' in oMovement ? oMovement.lines.map((oLine) => oLine.product) : []), ...(oMovement.kind === 'sale' && oMovement.customer ? [oMovement.customer] : [])]))
  const drops = (sTable: Table, aRows: { id: string }[]): Op[] => aRows.filter((oRow) => !mUsed.has(oRow.id)).map((oRow) => ({ kind: 'drop', table: sTable, id: oRow.id, at: after(sTable, oRow.id) }))
  await apply([...drops('movements', oTrial.value.movements), ...drops('products', oTrial.value.products), ...drops('customers', oTrial.value.customers)])
}

function reset(): void {
  clearTimeout(iSendTimer)
  oBase.value = null
  aQueue.value = []
  sStatus.value = 'loading'
  sError.value = ''
  forgetPhotos()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void sync())
  window.addEventListener('offline', () => (sStatus.value = isDemo() ? 'idle' : 'offline'))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && bReady.value) void sync()
  })
}

export const store = {
  oDoc, oLedger, oSettings, bReady, iPending, sStatus, sError, oTrial,
  init, sync, saveProduct, saveCustomer, saveMovement, drop, changeSettings, shortWith, exportAll, importFile, dropTrial, reset,
}

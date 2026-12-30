/* The photos of the products. Each one is a file of its own, encrypted, in the private
   repository. The copy of the device is encrypted too; in the clear they only exist in
   memory while the app is open. A photo never changes: another picture is another id. */

import { computed, shallowReactive, type ComputedRef } from 'vue'
import { DATA_REPO, photoPath } from '../config'
import { openBytes, sealBytes, type Bytes } from './crypto'
import { idbGet, idbSet } from './idb'
import { session } from './session'

const KEY_WAITING = 'photos-waiting'
const keyOf = (sId: string): string => `photo:${sId}`

const mUrls = shallowReactive(new Map<string, string>())
const mBlobs = new Map<string, Blob>()
const mAsked = new Map<string, Promise<boolean>>()
let aWaiting: string[] = [] // in this device, not in GitHub yet

const isDemo = (): boolean => session.sState.value === 'demo'

const show = (sId: string, oBlob: Blob): void => {
  mBlobs.set(sId, oBlob)
  mUrls.set(sId, URL.createObjectURL(oBlob))
}

async function load(sId: string): Promise<boolean> {
  const oKey = session.oMasterKey.value
  if (!oKey) return false
  let aSealed = await idbGet<Bytes>(keyOf(sId))
  if (!aSealed) {
    aSealed = (await session.oClient.value?.readBytes(DATA_REPO, photoPath(sId))) ?? undefined
    if (!aSealed) return false
    await idbSet(keyOf(sId), aSealed)
  }
  show(sId, new Blob([await openBytes(oKey, aSealed)], { type: 'image/jpeg' }))
  return true
}

/** Asks for it once. If it cannot be read now (no network), it can be asked for again. */
export const askPhoto = (sId: string): Promise<boolean> => {
  if (mUrls.has(sId)) return Promise.resolve(true)
  let oAsking = mAsked.get(sId)
  if (!oAsking) {
    oAsking = load(sId).catch(() => false).finally(() => mAsked.delete(sId))
    mAsked.set(sId, oAsking)
  }
  return oAsking
}

/** Address of a photo for an <img>, empty until it is ready. */
export const usePhoto = (fnId: () => string | null | undefined): ComputedRef<string> =>
  computed(() => {
    const sId = fnId()
    if (!sId) return ''
    const sUrl = mUrls.get(sId)
    if (!sUrl) void askPhoto(sId)
    return sUrl ?? ''
  })

export const photoBlob = async (sId: string): Promise<Blob | null> => ((await askPhoto(sId)) ? mBlobs.get(sId)! : null)

/** Keeps a new photo and says its id. It goes up with the next sending. */
export async function keepPhoto(oBlob: Blob, sId: string = crypto.randomUUID()): Promise<string> {
  if (!isDemo()) {
    const oKey = session.oMasterKey.value
    if (!oKey) throw new Error('No hay sesión abierta.')
    await idbSet(keyOf(sId), await sealBytes(oKey, new Uint8Array(await oBlob.arrayBuffer())))
    aWaiting = [...aWaiting, sId]
    await idbSet(KEY_WAITING, aWaiting)
  }
  show(sId, oBlob)
  return sId
}

export const restoreWaiting = async (): Promise<void> => {
  aWaiting = (await idbGet<string[]>(KEY_WAITING)) ?? []
}
export const photosWaiting = (): number => aWaiting.length

/** One at a time: GitHub does not accept two commits at once. */
export async function sendPhotos(): Promise<void> {
  while (aWaiting.length) {
    const sId = aWaiting[0]
    const aSealed = await idbGet<Bytes>(keyOf(sId))
    if (aSealed) await session.oClient.value!.addBytes(DATA_REPO, photoPath(sId), aSealed, 'Foto')
    aWaiting = aWaiting.filter((sOther) => sOther !== sId)
    await idbSet(KEY_WAITING, aWaiting)
  }
}

export function forgetPhotos(): void {
  for (const sUrl of mUrls.values()) URL.revokeObjectURL(sUrl)
  mUrls.clear()
  mBlobs.clear()
  aWaiting = []
}

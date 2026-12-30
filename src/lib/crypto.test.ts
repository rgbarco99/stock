import { describe, expect, it } from 'vitest'
import { importMasterKey, newMasterKeyBytes, newRecoveryCode, normalizeRecoveryCode, open, openBytes, seal, sealBytes, unwrapMasterKey, wrapMasterKey } from './crypto'

describe('encryption', () => {
  it('opens with the password and with the recovery code, and with nothing else', async () => {
    const aRaw = newMasterKeyBytes()
    const sCode = newRecoveryCode()
    const oByPassword = await wrapMasterKey(aRaw, 'una contraseña larga')
    const oByCode = await wrapMasterKey(aRaw, sCode)
    expect(await unwrapMasterKey(oByPassword, 'una contraseña larga')).toEqual(aRaw)
    expect(await unwrapMasterKey(oByCode, normalizeRecoveryCode(` ${sCode.toLowerCase().replaceAll('-', ' ')} `))).toEqual(aRaw)
    expect(await unwrapMasterKey(oByPassword, 'una contraseña larga.')).toBeNull()
  })
  it('never writes the same text twice in the same way, and notices any change', async () => {
    const oKey = await importMasterKey(newMasterKeyBytes())
    const oFirst = await seal(oKey, '26,70 €')
    const oSecond = await seal(oKey, '26,70 €')
    expect(oFirst.data).not.toBe(oSecond.data)
    expect(await open(oKey, oFirst)).toBe('26,70 €')
    const sTampered = (oFirst.data[0] === 'A' ? 'B' : 'A') + oFirst.data.slice(1)
    await expect(open(oKey, { ...oFirst, data: sTampered })).rejects.toThrow()
  })
  it('makes codes of 32 symbols without lookalikes', () => {
    expect(newRecoveryCode()).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/)
  })
})

describe('photos', () => {
  it('come back byte by byte, and do not show what they are', async () => {
    const oKey = await importMasterKey(newMasterKeyBytes())
    const aPhoto = Uint8Array.from({ length: 5000 }, (_, iIndex) => (iIndex < 3 ? [0xff, 0xd8, 0xff][iIndex] : iIndex % 251))
    const aSealed = await sealBytes(oKey, aPhoto)
    expect(aSealed.length).toBe(5000 + 12 + 16)
    expect([...aSealed.subarray(12, 15)]).not.toEqual([0xff, 0xd8, 0xff])
    expect(await openBytes(oKey, aSealed)).toEqual(aPhoto)
    aSealed[40] ^= 1
    await expect(openBytes(oKey, aSealed)).rejects.toThrow()
  })
})

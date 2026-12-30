import { describe, expect, it } from 'vitest'
import { columnsFor, layoutFor, markOf } from './collage'
import { buildLedger, customerFacts, extraFor, frequentCustomers, moneyOf, saleTotal, shelfOrder, shelfUnits, unitsLeft } from './ledger'
import { parseMoney, sayMoney, saySigned, typeMoney } from './money'
import { notMoving, periodFor, runningOut, shelfWorth, summarize } from './stats'
import { applyOps, emptyDoc, parseDoc, type DataDoc, type Line, type Movement, type Op, type Product } from './types'

const AT = '2026-12-01T10:00:00.000Z'
const product = (sId: string, oMore: Partial<Product> = {}): Op => ({ kind: 'products', row: { id: sId, name: sId, price: 1500, category: '', photo: null, retired: false, createdAt: AT, updatedAt: AT, ...oMore } })
const line = (sProduct: string, iUnits: number, iPrice = 0): Line => ({ product: sProduct, units: iUnits, price: iPrice })
const move = (oRow: Partial<Movement> & { id: string; kind: Movement['kind'] }): Op => ({ kind: 'movements', row: { at: AT, note: '', updatedAt: AT, ...(oRow.kind === 'sale' ? { customer: null, paid: true, method: 'cash', extra: 0 } : oRow.kind === 'adjust' ? { reason: 'broken', customer: null } : { method: null }), ...oRow } as Movement })
const build = (...aOps: Op[]): DataDoc => applyOps(emptyDoc(), aOps)
const day = (iDay: number): string => `2026-12-${String(iDay).padStart(2, '0')}T10:00:00.000Z`

describe('money', () => {
  it('reads what people type', () => {
    expect(['15', '15,5', '15.50 €', '1.200', '1.200,50', ',50', '', 'x', '1,234'].map(parseMoney)).toEqual([1500, 1550, 1550, 120000, 120050, 50, null, null, null])
  })
  it('says cents only when there are some', () => {
    expect([1500, 1550, 120000, 0].map((iCents) => sayMoney(iCents).replace(/\s/g, ' '))).toEqual(['15 €', '15,50 €', '1.200 €', '0 €'])
    expect(saySigned(-300).replace(/\s/g, ' ')).toBe('−3 €')
    expect([typeMoney(1500), typeMoney(1550), typeMoney(null)]).toEqual(['15', '15,50', ''])
  })
})

describe('stock and cost', () => {
  const oDoc = build(
    product('mango'),
    move({ id: 'a', kind: 'purchase', at: day(1), lines: [line('mango', 10, 400)] }),
    move({ id: 'b', kind: 'purchase', at: day(2), lines: [line('mango', 10, 500)] }),
    move({ id: 'c', kind: 'sale', at: day(3), lines: [line('mango', 2, 800)] }),
    move({ id: 'd', kind: 'purchase', at: day(4), lines: [line('mango', 18, 900)] }),
    move({ id: 'e', kind: 'adjust', at: day(5), lines: [line('mango', -1)] }),
  )
  const oLedger = buildLedger(oDoc)
  it('adds up the movements', () => expect(unitsLeft(oLedger, 'mango')).toBe(35))
  it('sells at the average cost of that moment', () => {
    expect(oLedger.sales.get('c')).toMatchObject({ total: 1600, cost: 900, profit: 700, units: 2 })
    expect(oLedger.shelves.get('mango')?.unitCost).toBe(675) // (18 x 4.50 + 18 x 9) / 36
    expect(oLedger.losses.get('e')).toBe(675)
  })
  it('redoes everything when an old purchase is corrected', () => {
    const oFixed = applyOps(oDoc, [move({ id: 'a', kind: 'purchase', at: day(1), updatedAt: day(9), lines: [line('mango', 10, 300)] })])
    expect(buildLedger(oFixed).sales.get('c')?.cost).toBe(800)
  })
  it('gives a cost to a sale written before its purchase', () => {
    const oEarly = buildLedger(build(product('x'), move({ id: 's', kind: 'sale', at: day(1), lines: [line('x', 1, 1700)] }), move({ id: 'p', kind: 'purchase', at: day(8), lines: [line('x', 50, 850)] })))
    expect(oEarly.sales.get('s')?.profit).toBe(850)
    expect(oEarly.shelves.get('x')).toMatchObject({ units: 49, unitCost: 850, value: 49 * 850 })
    expect(oEarly.short).toEqual([])
  })
  it('points out the unit that two devices sold', () => {
    const aSales = ['1', '2'].map((sId) => move({ id: sId, kind: 'sale', at: day(2), lines: [line('x', 1, 1500)] }))
    expect(buildLedger(build(product('x'), move({ id: 'p', kind: 'purchase', lines: [line('x', 1, 800)] }), ...aSales)).short).toEqual(['x'])
  })
})

describe('getting paid', () => {
  const oSettings = emptyDoc().settings
  it('charges 2 € more for each unit by Bizum', () => {
    expect([extraFor(oSettings, 'bizum', 3), extraFor(oSettings, 'cash', 3), extraFor(oSettings, null, 3)]).toEqual([600, 0, 0])
    expect(extraFor({ bizumExtra: 200, bizumPer: 'sale' }, 'bizum', 3)).toBe(200)
  })
  it('adds up what came in and what went out, and leaves apart what is owed', () => {
    const oLedger = buildLedger(build(
      product('x'),
      move({ id: 'p', kind: 'purchase', lines: [line('x', 10, 850)], method: 'cash' }),
      move({ id: 'c', kind: 'sale', lines: [line('x', 2, 1500)] }),
      move({ id: 'b', kind: 'sale', lines: [line('x', 1, 1500)], method: 'bizum', extra: 200 }),
      move({ id: 'o', kind: 'sale', lines: [line('x', 1, 1500)], method: null, paid: false }),
      move({ id: 'n', kind: 'sale', lines: [line('x', 1, 1500)], method: null }),
      move({ id: 'g', kind: 'adjust', lines: [line('x', -1)], reason: 'gift' }),
    ))
    expect([oLedger.earned, oLedger.spent, oLedger.earned - oLedger.spent]).toEqual([3000 + 1700 + 1500, 8500, -2300])
    expect(oLedger.owed).toBe(1500)
    expect(oLedger.sales.get('b')).toMatchObject({ total: 1700, profit: 850 })
  })
  it('totals a sale', () => expect(saleTotal({ lines: [line('x', 2, 1500), line('y', 1, 1000)], extra: 600 })).toBe(4600))
})

describe('customers', () => {
  const sale = (sId: string, sCustomer: string, iDay: number, bPaid = true): Op => move({ id: sId, kind: 'sale', at: day(iDay), customer: sCustomer, paid: bPaid, lines: [line('x', 2, 1500)] })
  const oDoc = build(product('x'), ...['ana', 'luis', 'eva'].map((sId): Op => ({ kind: 'customers', row: { id: sId, name: sId, note: '', updatedAt: AT } })), sale('1', 'luis', 1), sale('2', 'luis', 2), sale('3', 'ana', 3, false))
  it('knows what each one buys and owes', () => {
    const [oFirst, oSecond, oThird] = customerFacts(oDoc, buildLedger(oDoc))
    expect(oFirst).toMatchObject({ customer: { id: 'ana' }, owed: 3000, usual: [{ product: 'x', units: 2 }] })
    expect(oSecond).toMatchObject({ customer: { id: 'luis' }, sales: 2, units: 4, spent: 6000, owed: 0 })
    expect(oThird).toMatchObject({ customer: { id: 'eva' }, sales: 0, last: null })
  })
  it('puts the usual ones first', () => expect(frequentCustomers(oDoc, new Date(day(4))).map((oCustomer) => oCustomer.id)).toEqual(['luis', 'ana', 'eva']))
})

describe('the picture', () => {
  it('marks what is out and what is nearly out', () => expect([-1, 0, 1, 3, 4, 50].map(markOf)).toEqual(['soldOut', 'soldOut', 1, 3, null, null]))
  it('chooses the columns', () => expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 20, 30].map(columnsFor)).toMatchInlineSnapshot(`
    [
      1,
      2,
      3,
      2,
      3,
      3,
      4,
      4,
      3,
      5,
      4,
      4,
      5,
      6,
    ]
  `))
  it('gives every photo the same 9:16 and centres the last row', () => {
    const oLayout = layoutFor(5)
    expect(oLayout.cell.w / oLayout.cell.h).toBeCloseTo(9 / 16, 10)
    expect(oLayout.columns).toBe(3)
    expect(oLayout.places[3].x).toBeGreaterThan(oLayout.places[0].x)
    expect(oLayout.places[3].x - 0).toBeCloseTo(oLayout.width - oLayout.places[4].x - oLayout.cell.w, -1)
    for (let iCount = 1; iCount <= 150; iCount++) {
      const oEach = layoutFor(iCount, 0.4)
      expect(oEach.places).toHaveLength(iCount)
      expect(oEach.width * oEach.height).toBeLessThan(13_000_000)
      expect(oEach.places.every((oPlace) => oPlace.x >= 0 && oPlace.x + oEach.cell.w <= oEach.width && oPlace.y + oEach.cell.h <= oEach.height)).toBe(true)
    }
  })
})

describe('statistics', () => {
  const oDoc = build(
    product('fast'), product('slow'), product('old', { retired: true }),
    move({ id: 'p', kind: 'purchase', at: '2026-10-01T10:00:00.000Z', lines: [line('fast', 20, 500), line('slow', 5, 500), line('old', 5, 500)] }),
    move({ id: '0', kind: 'sale', at: '2026-10-05T10:00:00.000Z', lines: [line('slow', 1, 1000)] }),
    move({ id: '1', kind: 'sale', at: day(3), lines: [line('fast', 10, 1500)] }),
    move({ id: '2', kind: 'sale', at: day(20), lines: [line('fast', 5, 1500)], method: 'bizum', extra: 1000 }),
    move({ id: '3', kind: 'adjust', at: day(21), lines: [line('fast', -1)] }),
  )
  const oLedger = buildLedger(oDoc)
  it('adds up a month', () => {
    const oSum = summarize(oDoc, oLedger, periodFor('month', '2026-12', '2026-10-01', '2026-12-30'))
    expect(oSum).toMatchObject({ units: 15, sales: 2, income: 23500, cost: 7500, profit: 16000, cash: 15000, bizum: 8500, extra: 1000, losses: 500, spent: 0 })
    expect(oSum.series).toHaveLength(31)
    expect(oSum.series[2].profit).toBe(10000)
    expect(oSum.best.map((oItem) => oItem.product)).toEqual(['fast'])
  })
  it('covers a year and everything', () => {
    expect(summarize(oDoc, oLedger, periodFor('year', '2026-12', '2026-10-01')).spent).toBe(15000)
    expect(periodFor('all', '', '2026-10-01', '2026-12-30').buckets).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(periodFor('all', '', '2023-01-01', '2026-12-30').buckets).toEqual(['2023', '2024', '2025', '2026'])
  })
  it('sees what runs out and what does not move, without the retired ones', () => {
    expect(runningOut(oDoc, oLedger, '2026-12-30').map((oItem) => [oItem.product.id, oItem.units, oItem.days])).toEqual([['fast', 4, 8]])
    expect(notMoving(oDoc, oLedger, '2026-12-30').map((oItem) => [oItem.product.id, oItem.days])).toEqual([['slow', 86]])
    expect(shelfWorth(oDoc, oLedger)).toEqual({ units: 13, cost: 6500, price: 19500 })
    expect(shelfUnits(oDoc, oLedger)).toBe(8)
    expect(['p', '2', '3'].map((sId) => moneyOf(oDoc.movements[sId]))).toEqual([-15000, 8500, 0])
  })
  it('leaves what is sold out at the end of the shelf', () => {
    const oShort = build(product('a'), product('b'), move({ id: 'p', kind: 'purchase', lines: [line('b', 1, 1)] }))
    expect(shelfOrder(Object.values(oShort.products), buildLedger(oShort)).map((oItem) => oItem.id)).toEqual(['b', 'a'])
  })
})

describe('changes from two devices', () => {
  const sLater = '2026-12-02T10:00:00.000Z'
  it('keeps the last one', () => {
    const oDoc = build(product('x', { name: 'new', updatedAt: sLater }), product('x', { name: 'old' }))
    expect(oDoc.products.x.name).toBe('new')
  })
  it('does not bring back what was deleted, unless it is written again', () => {
    const oGone = build(product('x'), { kind: 'drop', table: 'products', id: 'x', at: sLater }, product('x'))
    expect(oGone.products).toEqual({})
    expect(applyOps(oGone, [product('x', { updatedAt: '2026-12-03T10:00:00.000Z' })]).products.x).toBeTruthy()
  })
  it('reads what it writes, and survives a file that is not right', () => {
    const oDoc = build(product('x'), move({ id: 's', kind: 'sale', lines: [line('x', 1, 1500)] }))
    expect(parseDoc(JSON.parse(JSON.stringify(oDoc)))).toEqual(oDoc)
    expect(parseDoc(null)).toEqual(emptyDoc())
    const oStrange = parseDoc({ products: { x: null, y: { name: 3, price: 'a' } }, movements: { m: { kind: 'sale', lines: 'no' }, n: { kind: '?' } }, settings: {} })
    expect(oStrange.products.y).toMatchObject({ name: 'Sin nombre', price: 0 })
    expect(oStrange.movements).toEqual({})
    // Counts of cash of the first version
    expect(parseDoc({ movements: { k: { kind: 'cash', amount: 500 } } }).movements).toEqual({})
    expect(build({ kind: 'movements', row: { id: 'k', kind: 'cash', at: AT, note: '', updatedAt: AT, amount: 500 } } as unknown as Op).movements).toEqual({})
    expect(oStrange.settings.bizumExtra).toBe(200)
  })
})

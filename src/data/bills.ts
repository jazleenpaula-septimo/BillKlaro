import { pctChange } from '../lib/format'

export type ChargeId = 'generation' | 'transmission' | 'loss' | 'distribution' | 'metering' | 'supply' | 'other' | 'taxes'
export type IconName = 'bolt' | 'tower' | 'layers' | 'grid' | 'bill' | 'percent'

export interface ChargeInfo {
  id: ChargeId
  label: string
  short: string
  icon: IconName
  /** General, plain-language meaning. Never presented as an official tariff. */
  meaning: string
  keep: string
}

export const CHARGES: Record<ChargeId, ChargeInfo> = {
  generation: {
    id: 'generation', label: 'Generation charge', short: 'Generation', icon: 'bolt',
    meaning: 'Helps cover the cost of producing or purchasing the electricity supplied to you.',
    keep: 'Generation is usually the largest part of a bill, and it can move when power-purchase costs change. This is a general description, not an official tariff.',
  },
  transmission: {
    id: 'transmission', label: 'Transmission charge', short: 'Transmission', icon: 'tower',
    meaning: 'Generally helps cover moving electricity through the high-voltage grid from power plants to your local distribution network.',
    keep: 'This example does not reproduce an official transmission charge.',
  },
  loss: {
    id: 'loss', label: 'System loss charge', short: 'System loss', icon: 'layers',
    meaning: 'Generally relates to electricity lost while power travels through the network before it reaches your home.',
    keep: 'Actual treatment is subject to applicable billing and regulatory rules, which can change. Check the legend on your actual bill.',
  },
  distribution: {
    id: 'distribution', label: 'Distribution charge', short: 'Distribution', icon: 'grid',
    meaning: 'Generally relates to delivering electricity through the local network of poles, lines and transformers to your home.',
    keep: 'Other bills may split this into several lines, so check how yours is labelled.',
  },
  metering: {
    id: 'metering', label: 'Metering charge', short: 'Metering', icon: 'bill',
    meaning: 'Generally relates to the meter and the service of reading it.',
    keep: 'Providers label metering differently, so check the legend printed on your bill.',
  },
  supply: {
    id: 'supply', label: 'Supply charge', short: 'Supply', icon: 'bill',
    meaning: 'Generally relates to the cost of serving you as a customer, such as billing and customer service.',
    keep: 'Providers label supply differently, so check the legend printed on your bill.',
  },
  other: {
    id: 'other', label: 'Other charges', short: 'Other', icon: 'percent',
    meaning: 'A grouped line for remaining items on the bill, such as applicable taxes, levies or adjustments.',
    keep: 'This group is not a legally accurate computation. Read the itemised legend on your actual bill.',
  },
  taxes: {
    id: 'taxes', label: 'Taxes & other charges', short: 'Taxes & other', icon: 'percent',
    meaning: 'A grouped example for applicable taxes and other billing items.',
    keep: 'This is a grouped line, not a tax computation. Read the itemised legend on your bill for the exact items.',
  },
}

export interface Bill {
  id: string
  label: string
  /** 'current' = the latest bill; 'earlier' = bills from previous months. */
  kind: 'current' | 'earlier'
  kwh: number
  total: number
  lines: { id: ChargeId; amount: number }[]
  account?: string
  readings?: { previous: number; current: number }
  /** Only set where the bill actually states it. */
  generationRate?: number
}

const ACCOUNT = 'Residential Customer •••• 0001'
/** Recent bills use seven itemised lines; older ones group metering, supply and other under "taxes & other". */
const seven = (g: number, t: number, l: number, d: number, m: number, s: number, o: number): Bill['lines'] => [
  { id: 'generation', amount: g }, { id: 'transmission', amount: t }, { id: 'loss', amount: l },
  { id: 'distribution', amount: d }, { id: 'metering', amount: m }, { id: 'supply', amount: s }, { id: 'other', amount: o },
]
const five = (g: number, d: number, t: number, l: number, x: number): Bill['lines'] => [
  { id: 'generation', amount: g }, { id: 'distribution', amount: d }, { id: 'transmission', amount: t }, { id: 'loss', amount: l }, { id: 'taxes', amount: x },
]

/** Newest first. Meter readings chain from month to month (each bill's previous reading is the one before's current). */
export const BILLS: Bill[] = [
  { id: 'oct-2026', label: 'October 2026', kind: 'current', kwh: 150, total: 1650, account: ACCOUNT, readings: { previous: 12350, current: 12500 }, generationRate: 5.5, lines: seven(825, 165, 90, 375, 30, 45, 120) },
  { id: 'sep-2026', label: 'September 2026', kind: 'earlier', kwh: 140, total: 1523, account: ACCOUNT, readings: { previous: 12210, current: 12350 }, generationRate: 5.45, lines: seven(763, 150, 80, 350, 30, 45, 105) },
  { id: 'aug-2026', label: 'August 2026', kind: 'earlier', kwh: 145, total: 1570, account: ACCOUNT, readings: { previous: 12065, current: 12210 }, generationRate: 5.4, lines: seven(783, 155, 85, 360, 30, 45, 112) },
  { id: 'jul-2026', label: 'July 2026', kind: 'earlier', kwh: 155, total: 2080, account: ACCOUNT, readings: { previous: 11910, current: 12065 }, lines: five(1100, 420, 185, 95, 280) },
  { id: 'jun-2026', label: 'June 2026', kind: 'earlier', kwh: 150, total: 1980, account: ACCOUNT, readings: { previous: 11760, current: 11910 }, lines: five(1050, 400, 180, 90, 260) },
  { id: 'may-2026', label: 'May 2026', kind: 'earlier', kwh: 142, total: 1918, account: ACCOUNT, readings: { previous: 11618, current: 11760 }, lines: five(1010, 395, 175, 88, 250) },
  { id: 'apr-2026', label: 'April 2026', kind: 'earlier', kwh: 138, total: 1873, account: ACCOUNT, readings: { previous: 11480, current: 11618 }, lines: five(980, 390, 172, 86, 245) },
]

export const bill = (id: string) => BILLS.find((b) => b.id === id)
export const INCLUDED = BILLS[0]
export const JUNE = bill('jun-2026')!
export const JULY = bill('jul-2026')!
/** Month name only: "October". */
export const mon = (b: Bill) => b.label.split(' ')[0]
/** The bill for the month before `b`, if there is one. */
export const earlierBill = (b: Bill) => BILLS[BILLS.findIndex((x) => x.id === b.id) + 1]
/** The bill for the month after `b`, if there is one. */
export const laterBill = (b: Bill) => BILLS[BILLS.findIndex((x) => x.id === b.id) - 1]

export const lineAmount = (b: Bill, id: ChargeId) => b.lines.find((l) => l.id === id)?.amount

/** Residential reference estimates (June–July). Separate from the October bill's component rates. */
export const RATE_REFERENCE = {
  june: { label: 'June 2026', rate: 13.3949, kwh: 150, total: 2009.23 },
  july: { label: 'July 2026', rate: 13.6099, kwh: 150, total: 2041.48 },
}

export interface Comparison {
  from: Bill
  to: Bill
  delta: number
  deltaPct: number
  kwhDelta: number
  /** True when the two bills are itemised differently, so lines were combined into shared groups. */
  grouped: boolean
  rows: { id: ChargeId; from: number; to: number; delta: number; pct: number }[]
}

const GROUP: Record<ChargeId, ChargeId> = {
  generation: 'generation', transmission: 'transmission', loss: 'loss', distribution: 'distribution',
  metering: 'taxes', supply: 'taxes', other: 'taxes', taxes: 'taxes',
}
function grouped(b: Bill): Bill['lines'] {
  const m = new Map<ChargeId, number>()
  for (const l of b.lines) m.set(GROUP[l.id], (m.get(GROUP[l.id]) ?? 0) + l.amount)
  return [...m].map(([id, amount]) => ({ id, amount }))
}

export function compare(from: Bill, to: Bill): Comparison {
  const same = from.lines.length === to.lines.length && from.lines.every((l) => to.lines.some((t) => t.id === l.id))
  const A = same ? from.lines : grouped(from)
  const B = same ? to.lines : grouped(to)
  const ids = [...new Set([...B, ...A].map((l) => l.id))]
  return {
    from, to, grouped: !same,
    delta: +(to.total - from.total).toFixed(2),
    deltaPct: pctChange(from.total, to.total),
    kwhDelta: to.kwh - from.kwh,
    rows: ids.map((id) => {
      const a = A.find((l) => l.id === id)?.amount ?? 0
      const b = B.find((l) => l.id === id)?.amount ?? 0
      return { id, from: a, to: b, delta: +(b - a).toFixed(2), pct: pctChange(a, b) }
    }),
  }
}

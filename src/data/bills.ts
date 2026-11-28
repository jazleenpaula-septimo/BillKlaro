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
  /** 'current' = the latest bill with meter readings; 'earlier' = June/July bills used for comparison. */
  kind: 'current' | 'earlier'
  kwh: number
  total: number
  lines: { id: ChargeId; amount: number }[]
  account?: string
  readings?: { previous: number; current: number }
  /** Only set where the bill actually states it. */
  generationRate?: number
}

export const BILLS: Bill[] = [
  {
    id: 'oct-2026', label: 'October 2026', kind: 'current', kwh: 150, total: 1650, account: 'Residential Customer •••• 0001',
    readings: { previous: 12350, current: 12500 }, generationRate: 5.5,
    lines: [
      { id: 'generation', amount: 825 }, { id: 'transmission', amount: 165 }, { id: 'loss', amount: 90 },
      { id: 'distribution', amount: 375 }, { id: 'metering', amount: 30 }, { id: 'supply', amount: 45 }, { id: 'other', amount: 120 },
    ],
  },
  {
    id: 'jul-2026', label: 'July 2026', kind: 'earlier', kwh: 155, total: 2080,
    lines: [
      { id: 'generation', amount: 1100 }, { id: 'distribution', amount: 420 }, { id: 'transmission', amount: 185 },
      { id: 'loss', amount: 95 }, { id: 'taxes', amount: 280 },
    ],
  },
  {
    id: 'jun-2026', label: 'June 2026', kind: 'earlier', kwh: 150, total: 1980,
    lines: [
      { id: 'generation', amount: 1050 }, { id: 'distribution', amount: 400 }, { id: 'transmission', amount: 180 },
      { id: 'loss', amount: 90 }, { id: 'taxes', amount: 260 },
    ],
  },
]

export const bill = (id: string) => BILLS.find((b) => b.id === id)
export const INCLUDED = BILLS[0]
export const JUNE = BILLS[2]
export const JULY = BILLS[1]
export const SAMPLE_MONTHS = [JUNE, JULY]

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
  rows: { id: ChargeId; from: number; to: number; delta: number; pct: number }[]
}

export function compare(from: Bill, to: Bill): Comparison {
  const ids = [...new Set([...from.lines, ...to.lines].map((l) => l.id))]
  return {
    from, to,
    delta: +(to.total - from.total).toFixed(2),
    deltaPct: pctChange(from.total, to.total),
    kwhDelta: to.kwh - from.kwh,
    rows: ids.map((id) => {
      const a = lineAmount(from, id) ?? 0
      const b = lineAmount(to, id) ?? 0
      return { id, from: a, to: b, delta: +(b - a).toFixed(2), pct: pctChange(a, b) }
    }),
  }
}

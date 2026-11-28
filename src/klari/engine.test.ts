import { describe, expect, it } from 'vitest'
import { reply } from './engine'

const oct = { billId: 'oct-2026' }
const jul = { billId: 'jul-2026' }

describe('Klari engine', () => {
  it('explains generation from the bill with its real calculation', () => {
    const r = reply('Why is my generation charge ₱825?', oct)
    expect(r.source).toBe('bill')
    expect(r.text).toContain('150 kWh × ₱5.50 = ₱825.00')
    expect(r.charge).toBe('generation')
  })

  it('explains consumption from meter readings', () => {
    const r = reply('How was my consumption calculated?', oct)
    expect(r.text).toContain('12,500 − 12,350 = 150 kWh')
  })

  it('admits when the selected bill has no meter readings', () => {
    expect(reply('how was my consumption calculated', jul).text).toMatch(/no meter readings/)
  })

  it('explains the June → July change without claiming an error', () => {
    const r = reply('Why did my bill increase?', jul)
    expect(r.text).toContain('+₱100.00')
    expect(r.text).toMatch(/can’t show why your provider’s charges changed/)
  })

  it('does not invent an increase for the single October bill', () => {
    expect(reply('why did my bill increase', oct).text).toMatch(/no earlier month/)
  })

  it('refuses to judge whether a real bill is correct', () => {
    const r = reply('Am I being overcharged?', oct)
    expect(r.source).toBe('limit')
  })

  it('does not pretend to take payments or know due dates', () => {
    expect(reply('can I pay with gcash', oct).source).toBe('limit')
    expect(reply('when is it due', oct).text).toMatch(/don’t include due dates/)
  })

  it('is text-only', () => {
    expect(reply('can you talk to me with your voice', oct).text).toMatch(/text-only/)
  })

  it('stays honest outside its scope', () => {
    expect(reply('what is the capital of France', oct).source).toBe('limit')
    expect(reply('explain my water bill', oct).text).toMatch(/electricity bills only/)
  })

  it('names a month in the question', () => {
    expect(reply('Can you explain my July bill?', oct).text).toContain('₱2,080.00')
  })

  it('does not leak the previous HUTline domain', () => {
    for (const q of ['water interruption', 'report a leak', 'schedule']) {
      expect(reply(q, oct).text.toLowerCase()).not.toMatch(/huttie|hutline|barangay|purok/)
    }
  })
})

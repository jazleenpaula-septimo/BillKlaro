const fmt = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₱1,650.00 */
export const peso = (n: number) => `${n < 0 ? '−' : ''}₱${fmt.format(Math.abs(n))}`
/** +₱100.00 / −₱20.00 */
export const pesoDelta = (n: number) => `${n < 0 ? '−' : '+'}₱${fmt.format(Math.abs(n))}`
export const pct = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(2)}%`
export const kwh = (n: number) => `${new Intl.NumberFormat('en-PH').format(n)} kWh`
export const pctChange = (from: number, to: number) => (from === 0 ? 0 : ((to - from) / from) * 100)
export const rate4 = (n: number) => `₱${n.toFixed(4)}/kWh`
export const clock = (t: number) => new Date(t).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
export const greeting = (d = new Date()) => (d.getHours() < 12 ? 'Good morning' : d.getHours() < 18 ? 'Good afternoon' : 'Good evening')

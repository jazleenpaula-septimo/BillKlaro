/**
 * Klari — BillKlaro's billing assistant.
 *
 * Adapted from the iSY "HUTTIE" chat engine: a deterministic, offline intent engine that answers only from
 * (a) the bills in the account, (b) a curated BillKlaro knowledge base, and (c) clearly-labelled general
 * explanations. It never calls an external service, never invents account data, and says so when a question is
 * outside what it can see. Text only — no voice.
 *
 * Conversational layer: "did my bill go up?", "did my consumption go up?", "which charge changed most?" are answered
 * directly (yes/no first), with the exact figures, against the right month: the one you name, otherwise the month
 * before the bill you're viewing.
 */
import {
  BILLS, CHARGES, INCLUDED, RATE_REFERENCE, bill as findBill, compare, earlierBill, laterBill, lineAmount, mon,
  type Bill, type ChargeId, type Comparison,
} from '../data/bills'
import { FAQ, VOCAB } from '../data/knowledge'
import { kwh, peso, pesoDelta, pct, rate4 } from '../lib/format'

export type Topic = 'charge' | 'total' | 'consumption' | 'increase' | 'rate' | 'vocab' | 'nav' | 'budget' | 'app' | 'trend' | 'history'
/** Where the answer came from — shown to the user so general text is never mistaken for their data. */
export type Source = 'bill' | 'general' | 'app' | 'limit'

export type SubjectKind = 'total' | 'consumption' | 'rate' | 'charge'
export interface KlariCtx {
  billId: string
  lastTopic?: Topic
  lastCharge?: ChargeId
  /** What the last answer was about, so "and last month?" or "what about August?" can reuse it. */
  lastSubject?: SubjectKind
  /** The two bill ids the last comparison used (older, newer). */
  lastPair?: [string, string]
  /** The next thing Klari offered, used when the user just says "yes". */
  lastOffer?: string
}
export interface KlariAction { label: string; to?: string; ask?: string }
export interface KlariReply {
  text: string
  source: Source
  facts?: { label: string; value: string }[]
  actions?: KlariAction[]
  followUps?: string[]
  topic?: Topic
  charge?: ChargeId
  subject?: SubjectKind
  pair?: [string, string]
}

export const SOURCE_LABEL: Record<Source, string> = {
  bill: 'From your bill',
  general: 'General explanation',
  app: 'About BillKlaro',
  limit: 'Outside what Klari can see',
}

export const norm = (s: string) =>
  s.toLowerCase().replace(/[’']/g, '').replace(/₱/g, ' php ').replace(/[^a-z0-9.%\s]/g, ' ').replace(/\s+/g, ' ').trim()

/** Domain words used to repair small typos ("consumtion", "tranmission", "septmber"). */
const WORDS = [
  'consumption', 'generation', 'transmission', 'distribution', 'metering', 'increase', 'increased', 'compare', 'compared', 'difference',
  'september', 'october', 'august', 'history', 'average', 'expensive', 'electricity', 'kilowatt', 'billing', 'charges', 'usage', 'calculated',
  'estimate', 'typical', 'highest', 'lowest', 'biggest', 'changed', 'explain', 'forecast', 'reading', 'readings', 'previous', 'february',
  'charge', 'change', 'changes', 'month', 'months', 'general', 'whats', 'which', 'bills',
]
const WORD_SET = new Set(WORDS)
function lev(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
/** Replaces near-miss spellings of domain words with the intended word. */
export function fix(t: string) {
  return t.split(' ').map((w) => {
    if (w.length < 5 || WORD_SET.has(w) || /\d/.test(w)) return w
    const lim = w.length >= 8 ? 2 : 1
    let best = w, bd = lim + 1
    for (const v of WORDS) {
      if (Math.abs(v.length - w.length) > lim) continue
      if (v === w + 's' || w === v + 's' || v === w + 'ed' || w === v + 'ed') continue
      const d = lev(w, v)
      if (d < bd) { bd = d; best = v }
    }
    return bd <= lim ? best : w
  }).join(' ')
}
export type Lang = 'en' | 'fil' | 'ceb'
let LANG: Lang = 'en'
/** Picks the wording for the language of the current question. English is the default. */
const tl = (en: string, fil: string, ceb: string) => (LANG === 'fil' ? fil : LANG === 'ceb' ? ceb : en)
/** Bisaya (Cebuano) first, then Tagalog; anything else is English. Numbers, charge names and month names stay as on the bill. */
export function detectLang(t: string): Lang {
  if (/\b(akong|imong|iyang|unsa|pila|ngano|nganong|misaka|nisaka|nitaas|mitaas|miubos|niubos|mikunhod|nikunhod|nidugang|midugang|gigamit|migamit|nagamit|palihug|miaging|niaging|karong|dili|gyud|bitaw|diay|kaayo|kaha|maayong|daghang|tabang|mas daghan|gamay)\b/.test(t)) return 'ceb'
  if (/\b(tumaas|bumaba|nagtaas|nagbaba|magkano|bakit|ano ang|gamit|nakaraang|ngayong|hindi|paano|bayarin|singil|po|ko|mo|ba)\b/.test(t) && !/\b(do|did|is|was|the|my|bill|how|what)\b.*\b(ba)\b/.test(t)) return 'fil'
  return 'en'
}

/** A tiny, stable hash so wording varies by question without being random (tests stay deterministic). */
const pickBy = <T,>(t: string, list: T[]) => list[[...t].reduce((a, c) => a + c.charCodeAt(0), 0) % list.length]

const RX = {
  hello: /^(hi|hello|hey|yo|good (morning|afternoon|evening)|kumusta|musta|hola|maayong (buntag|hapon|gabii|adlaw))\b/,
  thanks: /\b(thanks|thank you|thankyou|salamat|ty|appreciate)\b/,
  bye: /^(bye|goodbye|see you|ok bye|that is all|thats all)\b/,
  who: /\b(who are you|what are you|your name|are you (a |an )?(bot|ai|human|real|robot))\b/,
  can: /\b(what can you do|how can you help|what do you know|help me|^help$|what can i ask|what should i ask|tabang|tulong|palihug tabang)\b/,
  voice: /\b(voice|speak|speech|talk to you|call me|phone call|say it out loud|read (it )?aloud)\b/,
  pay: /\b(gcash|maya|autopay|installment|credit card|bayad online)\b|\b(can|could|how (do|can|should) i|where (do|can) i|want to|need to|let me|help me|should i|to)\s+(pay|settle)\b|\bpay (my|the|this|it) (bill )?(online|now|here)\b/,
  due: /\b(due date|deadline|disconnect\w*|late fee|penalty|surcharge|when is it due|when do i pay)\b/,
  complain: /\b(complain\w*|complaint|reklamo|dispute|refund|file a|report a)\b/,
  wrong: /\b(wrong|error|mistake|overcharg\w*|over charg\w*|incorrect|scam|rip ?off|inaccurate|sobra|dayaan|is my bill right|is this right|is it correct|correct bill)\b/,
  account: /\b(my account|account number|account balance|real bill|my actual bill|provider records|payment history|meter number)\b/,
  provider: /\b(ilpi|iligan light|connected to|linked to|official|affiliated)\b/,
  upload: /\b(upload|scan|photo|picture|screenshot|pdf|my own bill|add my bill|read my bill)\b/,
  charges: {
    generation: /\b(generation|generating|gen charge|power cost)\b/,
    transmission: /\b(transmission|grid|trans charge)\b/,
    loss: /\b(system loss\w*|losses|loss charge|loss)\b/,
    distribution: /\bdistribution\b/,
    metering: /\b(metering|meter charge|meter fee)\b/,
    supply: /\bsupply (charge|fee)\b|\bsupply\b/,
    other: /\bother (charges?|items?|fees?|lines?)\b/,
    taxes: /\b(tax|taxes|vat)\b/,
  } as Record<ChargeId, RegExp>,
  total: /\b(total|whole bill|overall|how much|amount due|bottom line|php\s?1650|1650)\b/,
  consumption: /\b(consumption|kwh|kilowatt\w*|meter readings?|readings?|usage|energy used)\b/,
  calc: /\b(calculat\w*|computed?|computation|work(ed)? out|breakdown|break down|add up|adds up|made up)\b/,
  increase: /\b(increas\w*|higher|went up|going up|rise|rose|raised|spike\w*|jump\w*|more expensive|bigger|mas mahal|mas taas|taas|expensive|so high|too high|tumaas|nagtaas|misaka|nisaka|mitaas|nitaas|nidugang|midugang|dumami)\b/,
  decrease: /\b(decreas\w*|lower|went down|dropped|cheaper|bumaba|nagbaba|miubos|niubos|mikunhod|nikunhod|ubos)\b/,
  compare: /\b(compar\w*|versus|vs|difference|what changed|changed)\b/,
  rate: /\b(rate|rates|per kwh|price per|cost per|tariff)\b/,
  more: /^(why|why is that|how come|tell me more|more|more details?|explain( more| that| it)?|go on|and|what about (it|that)|can you explain( that)?|elaborate)\??$/,
  nav: /\b(how (do|can|would) i|where (is|do|can|are)|how to|navigate|find|open|go to|take me|show me)\b/,
  budget: /\b(budget\w*|sav(e|ing|ings)|reduce|lower my|cut|estimate|forecast|plan|tips?|conserve)\b/,
  other: /\b(water|internet|wifi|wi fi|broadband|telecom\w*|globe|smart|pldt|converge|cable|mobile plan|postpaid|gas)\b/,
  prepare: /\b(prepare|draft|write)( a| my)? (question|message)\b|\bprepared question\b/,
  clear: /\b(clear|reset|start over|delete)( the| this| my)? (chat|conversation)\b/,
  // conversational
  up: /\b(up|higher|more|increas\w*|rise|rose|risen|bigger|jump\w*|spik\w*|expensive|climb\w*|grow|grew|gone up|went up|tumaas|nagtaas|mataas|misaka|nmisaka|dumami|dagdag|nisaka|mitaas|nitaas|nidugang|midugang|dugang|daghan|gitaas)\b/,
  down: /\b(down|lower|less|decreas\w*|drop\w*|fell|fall|cheaper|smaller|reduc\w*|dip\w*|bumaba|nagbaba|mikunhod|nikunhod|mura|miubos|niubos|ubos|kunhod|gamay)\b/,
  yesno: /^(did|does|do|is|was|has|have|are|were)\b/,
  howMuch: /\b(how much|how many|by how much|magkano|pila)\b/,
  cmpWords: /\b(last month|previous month|prior month|than|compared|vs|versus|since|before)\b/,
  biggest: /\b(biggest|largest|highest|most expensive|top|main|takes? the most|costs? the most)\b/,
  mostChange: /\b(which|what)\b.*\b(charge|part|item|line)\b.*\b(up|increas\w*|jump\w*|rose|went up|down|dropped|changed|most)\b/,
  perKwh: /\b(per kwh|cost per|price per|each kwh|every kwh|how much is (a|one|1) kwh)\b/,
  perDay: /\b(per day|daily|a day|each day|every day)\b/,
  history: /\b(history|trend|past (few )?months|last (few|\d+) months|over the months|all (my )?bills|highest bill|lowest bill|biggest bill|smallest bill|cheapest bill|average bill|typical|normal|usual|on average|so far)\b/,
  lastMonth: /\b(last|previous|prior) month\b|\b(miaging|niaging|nakaraang|nakaraan) (bulan|buwan)\b/,
  yes: /^(yes|yeah|yep|yup|sure|ok|okay|please|go ahead|do it|sige|oo|yes please|sure thing|why not)\b/,
  no: /^(no|nope|nah|no thanks|not now|not really|hindi|dili)\b/,
  ack: /^(great|nice|cool|wow|awesome|alright|got it|i see|makes sense|oh|ah|hmm|thats good|good to know|interesting)\b/,
  howAreYou: /\b(how are you|how is it going|how are things|kumusta ka|whats up)\b/,
  worry: /\b(worried|worry|stress\w*|afraid|scared|anxious|can t afford|cant afford|shocked|shocking|surpris\w*|alarm\w*|grabe|nakakagulat|sobra|hirap|overwhelm\w*|nabalaka|nahadlok|kapoy)\b/,
  whatIf: /\b(what if|if i|suppose|say i|assuming|lets say)\b/,
  forecast: /\b(next (month|bill)|will my bill|forecast|predict\w*|expect|projected?|how much will)\b/,
  superlativeMonth: /\b(which|what) month\b.*\b(highest|lowest|most|least|biggest|smallest|cheapest|expensive|peak)\b/,
  paidQ: /\b(how much|what).*\b(did i pay|i paid|was my payment|have i paid)\b/,
}

const VOCAB_KEYS: [RegExp, number][] = [
  [/\bkwh\b|kilowatt/, 0], [/billing period/, 1], [/\b(rate|per kwh)\b/, 2], [/consumption/, 3], [/meter reading/, 4], [/system loss/, 5],
]

const sum = (b: Bill) => b.lines.reduce((a, l) => a + l.amount, 0)
const share = (amt: number, total: number) => `${((amt / total) * 100).toFixed(1)}%`
const avg = (b: Bill) => b.total / b.kwh
const idx = (b: Bill) => BILLS.findIndex((x) => x.id === b.id)
type Went = 'up' | 'down' | 'flat'
const went = (n: number): Went => (n > 0.004 ? 'up' : n < -0.004 ? 'down' : 'flat')
const signed = (n: number, unit = 'kWh') => `${n >= 0 ? '+' : '−'}${Math.abs(n)} ${unit}`

function detectCharge(t: string): ChargeId | undefined {
  // "other charges" and "taxes" are specific; check them before the broader "supply"/"loss" words.
  const order: ChargeId[] = ['other', 'taxes', 'generation', 'transmission', 'distribution', 'metering', 'loss', 'supply']
  return order.find((id) => RX.charges[id].test(t))
}

/** Months named in the question, oldest first. "may" only counts when it clearly means the month. */
function mentioned(t: string): Bill[] {
  const hits: { b: Bill; i: number }[] = []
  for (const b of BILLS) {
    const m = mon(b).toLowerCase()
    const rx = m === 'may'
      ? /\bmay (bill|2026)\b|\b(in|of|for|from|to|and|vs|versus|between|than|with) may\b|\bmay (and|vs|versus|to)\b|\bmayo\b/
      : new RegExp(`\\b(${m}|${m.slice(0, 3)}${m === 'september' ? '|sept|setyembre|septiyembre' : ''}${m === 'april' ? '|abril' : ''}${m === 'june' ? '|hunyo' : ''}${m === 'july' ? '|hulyo' : ''}${m === 'august' ? '|agosto' : ''}${m === 'october' ? '|oktubre' : ''})\\b`)
    const x = rx.exec(t)
    if (x) hits.push({ b, i: x.index })
  }
  return hits.sort((a, b) => a.i - b.i).map((h) => h.b)
}

const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
/** "2 months ago", "three months ago", "this month", "current bill". */
function relativeBill(t: string, active: Bill): Bill | undefined {
  const r = /\b(\d+|one|two|three|four|five|six) months? ago\b/.exec(t)
  if (r) return BILLS[idx(active) + (NUM_WORDS[r[1]] ?? Number(r[1]))]
  if (/\b(this month|current bill|latest bill|newest bill|this months bill|karong bulan|ngayong buwan|karon nga bulan)\b/.test(t)) return INCLUDED
  return undefined
}
/** Months named in the question, else a relative one ("2 months ago"). */
function namedBills(t: string, active: Bill): Bill[] {
  const m = mentioned(t)
  if (m.length) return m
  const r = relativeBill(t, active)
  return r ? [r] : []
}

/** Which two bills a comparison question is about: the months named, else the viewed bill against the month before it. */
function pairFor(t: string, active: Bill, force?: [Bill, Bill]): { from?: Bill; to: Bill } {
  if (force) return { from: force[0], to: force[1] }
  const m = namedBills(t, active)
  if (m.length >= 2) {
    const [older, newer] = m.slice(0, 2).sort((a, b) => idx(b) - idx(a))
    return { from: older, to: newer }
  }
  if (m.length === 1) return { from: earlierBill(m[0]), to: m[0] }
  return { from: earlierBill(active), to: active }
}

const SUGGEST_BASE = ['What is the generation charge?', 'How was my consumption calculated?', 'Did my bill go up?']

const compareAction = (c: Comparison): KlariAction => ({ label: 'Open comparison', to: `/compare?from=${c.from.id}&to=${c.to.id}` })

function noEarlier(b: Bill): KlariReply {
  const next = laterBill(b)
  return {
    text: `${b.label} is the earliest bill I have, so there’s nothing before it to compare with.${next ? ` I can compare it with ${mon(next)} instead if you like.` : ''}`,
    source: 'bill', topic: 'trend',
    followUps: next ? [`Compare ${mon(b)} and ${mon(next)}`, 'Show my bill history'] : ['Show my bill history'],
  }
}

function chargeReply(id: ChargeId, b: Bill): KlariReply {
  const info = CHARGES[id]
  const amt = lineAmount(b, id)
  const to = `/bill/charge/${id}?b=${b.id}`
  if (amt === undefined) {
    const others = b.lines.map((l) => CHARGES[l.id].short.toLowerCase()).join(', ')
    return {
      text: `${info.label} isn’t itemised on your ${b.label} bill. That bill shows: ${others}. ${info.meaning} (general description).`,
      source: 'bill', topic: 'charge', charge: id,
      actions: [{ label: 'Switch to October 2026', ask: '__switch:oct-2026' }, { label: 'Learn about this charge', to: `/understand/${id}` }],
      followUps: SUGGEST_BASE,
    }
  }
  const facts = [
    { label: 'Amount', value: peso(amt) },
    { label: 'Share of total', value: share(amt, b.total) },
    { label: 'Bill', value: b.label },
  ]
  let text = `On your ${b.label} bill, ${info.label.toLowerCase()} is ${peso(amt)}, about ${share(amt, b.total)} of the ${peso(b.total)} total. ${info.meaning}`
  if (id === 'generation' && b.generationRate) {
    text = `Your ${b.label} bill shows ${kwh(b.kwh)} at ₱${b.generationRate.toFixed(2)} per kWh. ${kwh(b.kwh)} × ₱${b.generationRate.toFixed(2)} = ${peso(amt)}. ${info.meaning}`
    facts.splice(1, 0, { label: 'Calculation', value: `${b.kwh} × ₱${b.generationRate.toFixed(2)}` })
  } else if (id === 'generation') {
    text += ` Dividing by ${kwh(b.kwh)} gives about ₱${(amt / b.kwh).toFixed(2)} per kWh. That is an average across the whole charge, not a published rate.`
  }
  const p = earlierBill(b)
  const prev = p ? lineAmount(p, id) : undefined
  if (p && prev !== undefined) text += ` In ${mon(p)} it was ${peso(prev)}, so it moved ${pesoDelta(amt - prev)}.`
  return {
    text: `${text} ${info.keep}`, source: 'bill', topic: 'charge', charge: id, subject: 'charge', facts,
    actions: [{ label: `Open ${info.short}`, to }],
    followUps: ['Did this charge go up?', 'How was my consumption calculated?', 'What is the total bill made of?'],
  }
}

function totalReply(b: Bill, lead = ''): KlariReply {
  const parts = b.lines.map((l) => `${CHARGES[l.id].short.toLowerCase()} ${peso(l.amount)}`).join(', ')
  const check = Math.abs(sum(b) - b.total) < 0.005
  return {
    text: `${lead}Your ${b.label} total is ${peso(b.total)} for ${kwh(b.kwh)}. It is made up of ${parts}.${check ? ` Together they add up to ${peso(sum(b))}.` : ''} Which charge would you like to understand?`,
    source: 'bill', topic: 'total', subject: 'total',
    facts: [{ label: 'Total', value: peso(b.total) }, { label: 'Consumption', value: kwh(b.kwh) }, { label: 'Lines', value: String(b.lines.length) }],
    actions: [{ label: 'Open bill details', to: `/bill?b=${b.id}` }],
    followUps: ['What is the generation charge?', 'How was my consumption calculated?', 'Did my bill go up?'],
  }
}

function consumptionReply(b: Bill): KlariReply {
  const p = earlierBill(b)
  const vs = p ? ` That’s ${Math.abs(b.kwh - p.kwh)} kWh ${b.kwh >= p.kwh ? 'more' : 'less'} than ${mon(p)} (${kwh(p.kwh)}).` : ''
  if (b.readings) {
    return {
      text: `Consumption is the current meter reading minus the previous one: ${b.readings.current.toLocaleString('en-PH')} − ${b.readings.previous.toLocaleString('en-PH')} = ${kwh(b.kwh)} for ${b.label}.${vs} Several charges, such as generation, depend on those kWh; others are fixed or grouped.`,
      source: 'bill', topic: 'consumption', subject: 'consumption',
      facts: [{ label: 'Previous', value: kwh(b.readings.previous) }, { label: 'Current', value: kwh(b.readings.current) }, { label: 'Used', value: kwh(b.kwh) }],
      actions: [{ label: 'See the calculation', to: `/bill?b=${b.id}#calculation` }],
      followUps: ['Did my consumption go up?', 'What is a kWh?', 'What is the generation charge?'],
    }
  }
  return {
    text: `Your ${b.label} bill records ${kwh(b.kwh)} but no meter readings, so I can’t show the subtraction for it.${vs} In general, consumption is the current reading minus the previous reading.`,
    source: 'bill', topic: 'consumption', followUps: ['What is a kWh?', 'Did my consumption go up?'],
  }
}

function localIncrease(c: Comparison, w: Went, movers: Comparison['rows']): string {
  const list = movers.map((r) => `${CHARGES[r.id].short.toLowerCase()} ${pesoDelta(r.delta)}`).join(', ')
  const f = c.from, t = c.to
  if (w === 'flat') return tl('', `Pareho ang ${t.label} bill mo sa ${mon(f)}: ${peso(t.total)}.`, `Parehas ang imong ${t.label} nga bill sa ${mon(f)}: ${peso(t.total)}.`)
  const useFil = c.kwhDelta === 0 ? '' : ` Gumamit ka rin ng ${Math.abs(c.kwhDelta)} kWh na ${c.kwhDelta > 0 ? 'mas marami' : 'mas kaunti'}.`
  const useCeb = c.kwhDelta === 0 ? '' : ` Migamit ka usab og ${Math.abs(c.kwhDelta)} kWh nga ${c.kwhDelta > 0 ? 'mas daghan' : 'mas gamay'}.`
  return tl('',
    `${w === 'up' ? 'Tumaas' : 'Bumaba'} ng ${peso(Math.abs(c.delta))} (${pct(c.deltaPct)}) ang bill mo, mula ${peso(f.total)} noong ${mon(f)} hanggang ${peso(t.total)} noong ${mon(t)}.${list ? ` Pinakamalaki ang galaw ng: ${list}.` : ''}${useFil} Hindi sapat ang mga numerong ito para sabihin kung bakit nagbago ang singil ng provider mo o kung tama ang isang singil.`,
    `${w === 'up' ? 'Misaka' : 'Mikunhod'} og ${peso(Math.abs(c.delta))} (${pct(c.deltaPct)}) ang imong bill, gikan sa ${peso(f.total)} sa ${mon(f)} ngadto sa ${peso(t.total)} sa ${mon(t)}.${list ? ` Pinakadaghan ang kausaban sa: ${list}.` : ''}${useCeb} Dili igo ang mga numero nga kini aron mahibaw-an kung nganong nausab ang singil sa imong provider o kung husto ba ang usa ka singil.`)
}

/** "Why did my bill go up?" — explains the move between the bill and the month before it. */
function increaseReply(b: Bill, t = ''): KlariReply {
  const { from, to } = pairFor(t, b)
  if (!from) return noEarlier(to)
  const c = compare(from, to)
  const w = went(c.delta)
  const movers = [...c.rows].filter((r) => went(r.delta) === w).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, 3)
  const driver = movers.length ? ` The biggest ${w === 'down' ? 'drops' : 'moves'}: ${movers.map((r) => `${CHARGES[r.id].short.toLowerCase()} ${pesoDelta(r.delta)}`).join(', ')}.` : ''
  const use = c.kwhDelta === 0 ? 'Your use was the same.' : `You also used ${Math.abs(c.kwhDelta)} kWh ${c.kwhDelta > 0 ? 'more' : 'less'} (${from.kwh} → ${to.kwh} kWh).`
  const head = w === 'flat'
    ? `Your ${to.label} bill is the same as ${mon(from)}’s: ${peso(to.total)}.`
    : `Your bill went ${w} ${peso(Math.abs(c.delta))} (${pct(c.deltaPct)}), from ${peso(from.total)} in ${mon(from)} to ${peso(to.total)} in ${mon(to)}.`
  const note = c.grouped ? ` (${mon(from)} and ${mon(to)} are itemised differently, so I compared them by group.)` : ''
  return {
    text: LANG !== 'en' ? localIncrease(c, w, movers) : `${head}${driver} ${use}${note} These figures alone can’t show why your provider’s charges changed or whether a charge is correct. Common reasons are higher use, a longer billing period, or a changed rate.`,
    source: 'bill', topic: 'increase', pair: [from.id, to.id], subject: 'total',
    facts: [{ label: 'Change', value: `${pesoDelta(c.delta)} (${pct(c.deltaPct)})` }, { label: `${mon(from)} → ${mon(to)}`, value: `${from.kwh} → ${to.kwh} kWh` }],
    actions: [{ label: 'Open What changed?', to: `/compare/what-changed?from=${from.id}&to=${to.id}` }, compareAction(c)],
    followUps: ['Which charge changed the most?', 'Did my consumption go up?', 'Prepare a question for my provider'],
  }
}

type Subject = { kind: 'total' } | { kind: 'consumption' } | { kind: 'rate' } | { kind: 'charge'; id: ChargeId }

function detectSubject(t: string): Subject | undefined {
  const charge = detectCharge(t)
  if (charge) return { kind: 'charge', id: charge }
  if (/\b(consumption|kwh|usage|use|used|electricity use|energy|konsumo|gamit|gigamit|migamit|nagamit|gigasto)\b/.test(t)) return { kind: 'consumption' }
  if (/\b(rate|price|per kwh|cost per|presyo)\b/.test(t)) return { kind: 'rate' }
  if (/\b(bill|total|amount|payment|charges?|bayarin|singil|kuryente|bayronon|gibayran)\b/.test(t)) return { kind: 'total' }
  return undefined
}

/** Direct, conversational answer to "did X go up/down?" and "how much more/less…?". */
function trendReply(subj: Subject, t: string, active: Bill, yn: boolean, dir: 'up' | 'down' | null, force?: [Bill, Bill]): KlariReply {
  const { from, to } = pairFor(t, active, force)
  if (!from) return noEarlier(to)
  const c = compare(from, to)
  const lead = (w: Went) => (!yn || !dir ? '' : w === 'flat' ? tl('Not really', 'Hindi naman masyado', 'Dili kaayo') + ' — ' : (dir === w ? tl('Yes', 'Oo', 'Oo') : tl('No', 'Hindi', 'Dili')) + ' — ')
  const base = { source: 'bill' as const, topic: 'trend' as const, actions: [compareAction(c)], subject: subj.kind, pair: [from.id, to.id] as [string, string] }
  const what = (r: Comparison['rows'][number]) => `${CHARGES[r.id].short.toLowerCase()} ${pesoDelta(r.delta)}`

  if (subj.kind === 'consumption') {
    const d = c.kwhDelta
    const w = went(d)
    const pc = ((to.kwh - from.kwh) / from.kwh) * 100
    const gen = c.rows.find((r) => r.id === 'generation')
    const textEn = w === 'flat'
      ? `${lead(w)}you used ${kwh(to.kwh)} in both ${mon(from)} and ${mon(to)}.`
      : `${lead(w)}you used ${kwh(to.kwh)} in ${mon(to)} versus ${kwh(from.kwh)} in ${mon(from)}, which is ${Math.abs(d)} kWh ${w === 'up' ? 'more' : 'less'} (${pct(pc)}).${gen && gen.delta !== 0 ? ` Over the same period your generation charge moved ${pesoDelta(gen.delta)}.` : ''}${to.readings ? ` Your meter went from ${to.readings.previous.toLocaleString('en-PH')} to ${to.readings.current.toLocaleString('en-PH')} kWh that month.` : ''}`
    const text = LANG === 'en' ? textEn
      : w === 'flat' ? tl('', `${lead(w)}${kwh(to.kwh)} ang nagamit mo sa ${mon(from)} at ${mon(to)}.`, `${lead(w)}${kwh(to.kwh)} ang imong nagamit sa ${mon(from)} ug ${mon(to)}.`)
      : tl('', `${lead(w)}gumamit ka ng ${kwh(to.kwh)} noong ${mon(to)} kumpara sa ${kwh(from.kwh)} noong ${mon(from)}, ${Math.abs(d)} kWh na ${w === 'up' ? 'mas marami' : 'mas kaunti'} (${pct(pc)}).`, `${lead(w)}migamit ka og ${kwh(to.kwh)} sa ${mon(to)} kumpara sa ${kwh(from.kwh)} sa ${mon(from)}, ${Math.abs(d)} kWh nga ${w === 'up' ? 'mas daghan' : 'mas gamay'} (${pct(pc)}).`)
    return { ...base, text, facts: [{ label: mon(from), value: kwh(from.kwh) }, { label: mon(to), value: kwh(to.kwh) }, { label: 'Change', value: signed(d) }], followUps: ['Did my bill go up?', 'Which charge changed the most?', 'How was my consumption calculated?'] }
  }

  if (subj.kind === 'rate') {
    const a1 = avg(from), a2 = avg(to)
    const w = went(a2 - a1)
    const gr = from.generationRate && to.generationRate
      ? ` Your generation rate was ₱${from.generationRate.toFixed(2)}/kWh in ${mon(from)} and ₱${to.generationRate.toFixed(2)}/kWh in ${mon(to)}.`
      : ''
    const text = `${lead(w)}per kWh you paid about ₱${a2.toFixed(2)} in ${mon(to)} versus ₱${a1.toFixed(2)} in ${mon(from)} (everything on the bill divided by kWh, so it’s an average, not a published rate).${gr}`
    return { ...base, text, facts: [{ label: `${mon(from)} avg`, value: `₱${a1.toFixed(2)}/kWh` }, { label: `${mon(to)} avg`, value: `₱${a2.toFixed(2)}/kWh` }], followUps: ['Did my bill go up?', 'Why did the rate change?', 'What is a rate?'] }
  }

  if (subj.kind === 'charge') {
    const r = c.rows.find((x) => x.id === subj.id)
    if (!r || (r.from === 0 && r.to === 0)) {
      return { ...base, text: `${CHARGES[subj.id].label} isn’t on both ${mon(from)} and ${mon(to)}, so I can’t compare it directly.`, followUps: ['Which charge changed the most?', 'Did my bill go up?'] }
    }
    const w = went(r.delta)
    const text = w === 'flat'
      ? `${lead(w)}your ${CHARGES[subj.id].label.toLowerCase()} stayed at ${peso(r.to)} in both ${mon(from)} and ${mon(to)}.`
      : `${lead(w)}your ${CHARGES[subj.id].label.toLowerCase()} was ${peso(r.to)} in ${mon(to)}, ${w} ${peso(Math.abs(r.delta))} (${pct(r.pct)}) from ${peso(r.from)} in ${mon(from)}.${c.kwhDelta !== 0 && subj.id === 'generation' ? ` That tracks your use, which moved ${signed(c.kwhDelta)}.` : ''}`
    return { ...base, text, charge: subj.id, facts: [{ label: mon(from), value: peso(r.from) }, { label: mon(to), value: peso(r.to) }, { label: 'Change', value: pesoDelta(r.delta) }], followUps: ['Did my bill go up?', 'Which charge changed the most?', `What is the ${CHARGES[subj.id].short.toLowerCase()} charge?`] }
  }

  const w = went(c.delta)
  const movers = [...c.rows].filter((r) => went(r.delta) === w).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, 2)
  const textEn = w === 'flat'
    ? `${lead(w)}your ${mon(to)} bill is ${peso(to.total)}, the same as ${mon(from)}.`
    : `${lead(w)}your ${mon(to)} bill is ${peso(to.total)}, ${w} ${peso(Math.abs(c.delta))} (${pct(c.deltaPct)}) from ${mon(from)}’s ${peso(from.total)}.${movers.length ? ` Most of that is ${movers.map(what).join(' and ')}.` : ''}${c.kwhDelta !== 0 ? ` You also used ${Math.abs(c.kwhDelta)} kWh ${c.kwhDelta > 0 ? 'more' : 'less'}.` : ''}${w === 'up' ? ' A higher bill alone doesn’t mean a mistake.' : ''}`
  const useFil = c.kwhDelta === 0 ? '' : ` Gumamit ka rin ng ${Math.abs(c.kwhDelta)} kWh na ${c.kwhDelta > 0 ? 'mas marami' : 'mas kaunti'}.`
  const useCeb = c.kwhDelta === 0 ? '' : ` Migamit ka usab og ${Math.abs(c.kwhDelta)} kWh nga ${c.kwhDelta > 0 ? 'mas daghan' : 'mas gamay'}.`
  const text = LANG === 'en' ? textEn
    : w === 'flat' ? tl('', `${lead(w)}pareho ang ${mon(to)} bill mo sa ${mon(from)}: ${peso(to.total)}.`, `${lead(w)}parehas ang imong ${mon(to)} nga bill sa ${mon(from)}: ${peso(to.total)}.`)
    : tl('', `${lead(w)}ang ${mon(to)} bill mo ay ${peso(to.total)}, ${w === 'up' ? 'tumaas' : 'bumaba'} ng ${peso(Math.abs(c.delta))} (${pct(c.deltaPct)}) mula sa ${peso(from.total)} noong ${mon(from)}.${useFil}`, `${lead(w)}ang imong ${mon(to)} nga bill kay ${peso(to.total)}, ${w === 'up' ? 'misaka' : 'mikunhod'} og ${peso(Math.abs(c.delta))} (${pct(c.deltaPct)}) gikan sa ${peso(from.total)} sa ${mon(from)}.${useCeb}`)
  return {
    ...base, text, facts: [{ label: mon(from), value: peso(from.total) }, { label: mon(to), value: peso(to.total) }, { label: 'Change', value: `${pesoDelta(c.delta)} (${pct(c.deltaPct)})` }],
    followUps: ['Which charge changed the most?', 'Did my consumption go up?', 'Show my bill history'],
  }
}

function biggestChangeReply(t: string, active: Bill): KlariReply {
  const { from, to } = pairFor(t, active)
  if (!from) return noEarlier(to)
  const c = compare(from, to)
  const wantDown = RX.down.test(t) && !RX.up.test(t)
  const rows = [...c.rows].filter((r) => (wantDown ? r.delta < 0 : RX.up.test(t) ? r.delta > 0 : r.delta !== 0)).sort((a, b) => (wantDown ? a.delta - b.delta : Math.abs(b.delta) - Math.abs(a.delta)))
  if (!rows.length) {
    return { text: `Nothing ${wantDown ? 'dropped' : 'went up'} between ${mon(from)} and ${mon(to)}.`, source: 'bill', topic: 'trend', actions: [compareAction(c)], followUps: ['Did my bill go up?', 'Show my bill history'] }
  }
  const [top, ...rest] = rows
  const list = rest.slice(0, 2).map((r) => `${CHARGES[r.id].short.toLowerCase()} ${pesoDelta(r.delta)}`).join(', ')
  return {
    text: `Between ${mon(from)} and ${mon(to)}, the biggest ${wantDown ? 'drop' : 'move'} was ${CHARGES[top.id].short.toLowerCase()}: ${pesoDelta(top.delta)} (${peso(top.from)} → ${peso(top.to)}, ${pct(top.pct)}).${list ? ` After that: ${list}.` : ''}${c.grouped ? ' The two bills are itemised differently, so I compared by group.' : ''}`,
    source: 'bill', topic: 'trend', charge: top.id, actions: [compareAction(c)], pair: [from.id, to.id],
    facts: [{ label: 'Biggest change', value: `${CHARGES[top.id].short} ${pesoDelta(top.delta)}` }],
    followUps: [`What is the ${CHARGES[top.id].short.toLowerCase()} charge?`, 'Did my bill go up?', 'Did my consumption go up?'],
  }
}

function biggestChargeReply(b: Bill): KlariReply {
  const rows = [...b.lines].sort((x, y) => y.amount - x.amount)
  const [top, ...rest] = rows
  return {
    text: `Your biggest charge in ${mon(b)} is ${CHARGES[top.id].short.toLowerCase()}: ${peso(top.amount)}, about ${share(top.amount, b.total)} of the bill. Next are ${rest.slice(0, 2).map((r) => `${CHARGES[r.id].short.toLowerCase()} (${peso(r.amount)})`).join(' and ')}.`,
    source: 'bill', topic: 'charge', charge: top.id, facts: [{ label: 'Biggest', value: `${CHARGES[top.id].short} ${peso(top.amount)}` }, { label: 'Share', value: share(top.amount, b.total) }],
    actions: [{ label: `Open ${CHARGES[top.id].short}`, to: `/bill/charge/${top.id}?b=${b.id}` }],
    followUps: [`What is the ${CHARGES[top.id].short.toLowerCase()} charge?`, 'Which charge changed the most?'],
  }
}

function perKwhReply(b: Bill): KlariReply {
  const a = avg(b)
  const gr = b.generationRate ? ` Your generation rate alone is ₱${b.generationRate.toFixed(2)} per kWh.` : ''
  return {
    text: `On your ${mon(b)} bill, ${peso(b.total)} ÷ ${kwh(b.kwh)} works out to about ₱${a.toFixed(2)} for every kWh, with all charges included.${gr} That’s an average, not a published rate: some charges are fixed and don’t change with use.`,
    source: 'bill', topic: 'rate', subject: 'rate', facts: [{ label: 'Average', value: `₱${a.toFixed(2)}/kWh` }],
    followUps: ['Did the rate change?', 'Estimate 200 kWh', 'How can I lower my bill?'],
  }
}

function perDayReply(b: Bill): KlariReply {
  return {
    text: `Your bills don’t show the exact billing dates, so I can’t be precise. If ${mon(b)} covered about 30 days, ${peso(b.total)} is roughly ${peso(b.total / 30)} a day, or about ${(b.kwh / 30).toFixed(1)} kWh a day. Check the dates on your actual bill for the real figure.`,
    source: 'bill', topic: 'budget', followUps: ['How can I lower my bill?', 'Did my bill go up?'],
  }
}

function lastN(t: string) {
  const r = /\blast (\d+|two|three|four|five|six) months\b/.exec(t)
  return r ? Math.min(NUM_WORDS[r[1]] ?? Number(r[1]), BILLS.length) : 0
}

function historyReply(active: Bill, t: string): KlariReply {
  const n = lastN(t)
  const chrono = [...(n >= 2 ? BILLS.slice(0, n) : BILLS)].reverse()
  const hi = chrono.reduce((a, b) => (b.total > a.total ? b : a))
  const lo = chrono.reduce((a, b) => (b.total < a.total ? b : a))
  const mean = chrono.reduce((a, b) => a + b.total, 0) / chrono.length
  const first = chrono[0], last = chrono[chrono.length - 1]
  const line = chrono.map((b) => `${mon(b).slice(0, 3)} ${peso(b.total)}`).join(' · ')
  const vs = active.total - mean
  const normal = /\b(normal|typical|usual|average|on average)\b/.test(t)
  const place = Math.abs(vs) < 40 ? 'right around' : vs > 0 ? `${peso(vs)} above` : `${peso(-vs)} below`
  return {
    text: `${normal ? `Compared with your own history, your ${mon(active)} bill (${peso(active.total)}) is ${place} your ${chrono.length}-month average of ${peso(mean)}. ` : `Here’s how your bills have looked from ${mon(first)} to ${mon(last)}: `}${normal ? 'Your highest was ' : ''}${normal ? '' : line + '. Your highest was '}${mon(hi)} (${peso(hi.total)}) and your lowest was ${mon(lo)} (${peso(lo.total)}). Averaged out, you’re paying about ${peso(mean)} a month. I can only compare against your own bills, not other households.`,
    source: 'bill', topic: 'history',
    facts: [{ label: 'Highest', value: `${mon(hi)} ${peso(hi.total)}` }, { label: 'Lowest', value: `${mon(lo)} ${peso(lo.total)}` }, { label: 'Average', value: peso(mean) }],
    actions: [{ label: 'Open Compare', to: '/compare' }],
    followUps: ['Did my bill go up?', 'Which charge changed the most?', 'How can I lower my bill?'],
  }
}

function lastMonthReply(active: Bill): KlariReply {
  const p = earlierBill(active)
  if (!p) return noEarlier(active)
  const r = totalReply(p, `Last month was ${mon(p)}. `)
  return { ...r, text: r.text.replace(`Your ${p.label} total is`, 'Your bill was') }
}

function rateReply(): KlariReply {
  const { june, july } = RATE_REFERENCE
  const d = july.total - june.total
  return {
    text: `In the supplied residential reference figures, the rate rose from ${rate4(june.rate)} in June to ${rate4(july.rate)} in July at the same ${kwh(july.kwh)}. The reported estimates moved from ${peso(june.total)} to ${peso(july.total)}: ${pesoDelta(d)} (${pct((d / june.total) * 100)}). That reference comparison shows a rate change, not higher use. It is separate from the component rates on your bills.`,
    source: 'bill', topic: 'rate',
    facts: [{ label: 'June rate', value: rate4(june.rate) }, { label: 'July rate', value: rate4(july.rate) }, { label: 'Estimate change', value: pesoDelta(d) }],
    actions: [{ label: 'Open rate comparison', to: '/compare/rate-reference' }],
    followUps: ['Why did my bill increase?', 'What is a rate?'],
  }
}

function vocabReply(i: number): KlariReply {
  const v = VOCAB[i]
  return { text: `${v.term}: ${v.def}`, source: 'general', topic: 'vocab', actions: [{ label: 'Billing vocabulary', to: '/guide/vocabulary' }], followUps: SUGGEST_BASE }
}

function navReply(t: string): KlariReply | undefined {
  const maps: [RegExp, string, KlariAction[]][] = [
    [/compar/, 'Open Compare, pick any two of your months, and you will see the total change, consumption change and a per-charge breakdown. “What changed?” explains it in plain language.', [{ label: 'Open Compare', to: '/compare' }]],
    [/upload|scan|photo/, 'Open My Bill, then Upload. BillKlaro can’t read uploaded documents yet, so use the bills already in your account.', [{ label: 'Open Upload', to: '/bill/upload' }]],
    [/prepare|question|ask my provider/, 'Open Questions, choose your concern, add details, then review, save or copy the question to take to your provider.', [{ label: 'Prepare a question', to: '/questions/new' }]],
    [/faq|common question/, 'The FAQ answers the most common questions, such as whether a higher bill means an error.', [{ label: 'Open FAQ', to: '/guide/faq' }]],
    [/vocab|glossary|meaning|terms?/, 'Billing vocabulary explains words like kWh, billing period, rate and consumption.', [{ label: 'Open vocabulary', to: '/guide/vocabulary' }]],
    [/guide|learn/, 'The Learning guide groups the charge explanations, vocabulary, FAQ and official sources.', [{ label: 'Open the guide', to: '/guide' }]],
    [/setting|sign ?out|log ?out|account|profile/, 'Open More for your profile, preferences, help and sign out.', [{ label: 'Open More', to: '/more' }]],
    [/bill|breakdown|charge/, 'My Bill shows the total, meter readings and a line for each charge. Tap a charge to learn what it generally means. Use the tabs at the top to switch months.', [{ label: 'Open My Bill', to: '/bill' }]],
    [/clear|reset/, 'Use the Clear button at the top of this chat to start a fresh conversation. Your selected bill stays available.', []],
  ]
  const hit = maps.find(([rx]) => rx.test(t))
  return hit ? { text: hit[1], source: 'app', topic: 'nav', actions: hit[2], followUps: SUGGEST_BASE } : undefined
}

function budgetReply(t: string, b: Bill): KlariReply {
  const m = t.match(/(\d{2,4})\s?kwh/)
  if (m) {
    const n = Number(m[1])
    const est = n * avg(b)
    return {
      text: `Using what you paid per kWh on your ${mon(b)} bill (about ₱${avg(b).toFixed(2)}, everything included), ${n} kWh would come to roughly ${peso(est)}. It’s only an estimate: real totals also depend on the billing period, fixed charges and the rules for your account.`,
      source: 'bill', topic: 'budget', facts: [{ label: 'Estimate', value: peso(est) }],
      actions: [{ label: 'Open rate comparison', to: '/compare/rate-reference' }], followUps: ['How can I lower my bill?', 'How was my consumption calculated?'],
    }
  }
  const a = avg(b)
  return {
    text: `Here’s a practical way to look at it: you’re paying about ₱${a.toFixed(2)} for every kWh, so cutting 10 kWh a month would save roughly ${peso(a * 10)}. To find where to cut, (1) note which appliances run longest, since use in kWh drives the generation charge; (2) check your bill each month and compare it with the one before; (3) ask me to “estimate 200 kWh” to see a rough cost. These are general tips, not advice tailored to your home.`,
    source: 'general', topic: 'budget',
    actions: [{ label: 'Compare months', to: '/compare' }], followUps: ['Estimate 200 kWh', 'Did my consumption go up?', 'Show my bill history'],
  }
}

const LIMITS: { rx: RegExp; text: string; actions?: KlariAction[] }[] = [
  { rx: RX.voice, text: 'Klari is text-only. You can type a question here and I will answer in writing.' },
  { rx: RX.pay, text: 'BillKlaro doesn’t process payments or connect to any payment provider, and I can’t see payment records. To pay, use the payment options printed on your actual bill or your provider’s official channels.', actions: [{ label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.due, text: 'Your bills in BillKlaro don’t include due dates, penalties or disconnection information, so I can’t tell you any of that. Check the due date on your actual bill or contact your provider.', actions: [{ label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.complain, text: 'BillKlaro can’t file complaints or disputes. I can help you prepare a clear question to bring to your provider, along with the bill details to mention.', actions: [{ label: 'Prepare a question', to: '/questions/new' }, { label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.wrong, text: 'I can’t tell whether a bill is correct. A higher amount alone doesn’t establish an error, and I can’t verify your provider’s computation. I can explain how a charge is generally made up, show how it changed from month to month, and help you prepare a question for your provider.', actions: [{ label: 'Prepare a question', to: '/questions/new' }, { label: 'FAQ', to: '/guide/faq' }] },
  { rx: RX.account, text: 'I only see the bills in your BillKlaro account. I don’t have access to your payment history, meter number or your provider’s records.' },
  { rx: RX.provider, text: 'BillKlaro is an independent service. It isn’t affiliated with ILPI or any electricity provider, so I can’t see anything held by your provider.', actions: [{ label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.upload, text: 'BillKlaro can’t read uploaded documents yet. Use the bills already in your account and ask me about any charge.', actions: [{ label: 'Open Upload', to: '/bill/upload' }] },
]

function faqReply(t: string): KlariReply | undefined {
  const words = new Set(t.split(' ').filter((w) => w.length > 3))
  let best: { i: number; score: number } | undefined
  FAQ.forEach((f, i) => {
    const q = norm(f.q).split(' ').filter((w) => w.length > 3)
    const score = q.filter((w) => words.has(w)).length
    if (score >= 2 && (!best || score > best.score)) best = { i, score }
  })
  return best ? { text: FAQ[best.i].a, source: 'app', topic: 'app', actions: [{ label: 'More FAQ', to: '/guide/faq' }], followUps: SUGGEST_BASE } : undefined
}

/** Highest / lowest / average kWh across the months on file. */
function usageHistoryReply(active: Bill): KlariReply {
  const chrono = [...BILLS].reverse()
  const hi = chrono.reduce((a, b) => (b.kwh > a.kwh ? b : a))
  const lo = chrono.reduce((a, b) => (b.kwh < a.kwh ? b : a))
  const mean = chrono.reduce((a, b) => a + b.kwh, 0) / chrono.length
  const diff = active.kwh - mean
  return {
    text: `Your use has ranged from ${kwh(lo.kwh)} (${mon(lo)}) to ${kwh(hi.kwh)} (${mon(hi)}), averaging about ${Math.round(mean)} kWh a month. ${mon(active)} was ${kwh(active.kwh)}, which is ${Math.abs(diff) < 2 ? 'right on' : `${Math.abs(Math.round(diff))} kWh ${diff > 0 ? 'above' : 'below'}`} your average.`,
    source: 'bill', topic: 'history', subject: 'consumption',
    facts: [{ label: 'Highest', value: `${mon(hi)} ${kwh(hi.kwh)}` }, { label: 'Lowest', value: `${mon(lo)} ${kwh(lo.kwh)}` }, { label: 'Average', value: kwh(Math.round(mean)) }],
    followUps: ['Did my consumption go up?', 'Show my bill history', 'How can I lower my bill?'],
  }
}

/** "What if I use 120 kWh?" / "What if I cut 20 kWh?" — a range, because only some charges move with use. */
function whatIfReply(t: string, raw: string, b: Bill): KlariReply | undefined {
  const cut = /\b(cut|reduce|lower|save|drop|use (\d+ )?less)\b/.test(t)
  const num = Number((/(\d{1,4})\s?kwh/.exec(t) ?? /\b(?:by|cut|reduce|save)\s+(\d{1,4})\b/.exec(t) ?? /(\d{1,4})/.exec(raw))?.[1])
  if (!num) return undefined
  const a = avg(b)
  const gen = b.generationRate
  if (cut) {
    const low = gen ? num * gen : num * a * 0.5
    return {
      text: `If you used ${num} kWh less each month, you’d save somewhere between about ${peso(low)} and ${peso(num * a)}. ${gen ? `The lower end is just your generation charge (₱${gen.toFixed(2)} per kWh), which moves with use; the higher end assumes every charge scales with kWh, which some don’t.` : 'Only some charges move with use, so the real figure sits in that range.'} It’s an estimate from your ${mon(b)} bill, not your provider’s figure.`,
      source: 'bill', topic: 'budget', facts: [{ label: 'Likely saving', value: `${peso(low)}–${peso(num * a)}` }],
      followUps: ['How can I lower my bill?', 'Estimate 200 kWh', 'Did my consumption go up?'],
    }
  }
  const fixed = gen ? b.total - gen * b.kwh : undefined
  const est = fixed !== undefined ? fixed + gen! * num : num * a
  return {
    text: `If you used ${num} kWh, your bill would land around ${peso(est)} on the same rates as ${mon(b)}${fixed !== undefined ? ` (the fixed and grouped charges, about ${peso(fixed)}, plus ₱${gen!.toFixed(2)} for each kWh of generation)` : ` (₱${a.toFixed(2)} per kWh on average)`}. It’s an estimate; your actual total depends on the billing period and your provider’s rules.`,
    source: 'bill', topic: 'budget', facts: [{ label: 'Estimate', value: peso(est) }],
    followUps: ['What if I cut 20 kWh?', 'How can I lower my bill?', 'Show my bill history'],
  }
}

/** "How much will next month's bill be?" — an honest range from the last three bills. */
function forecastReply(): KlariReply {
  const last = BILLS.slice(0, 3)
  const mean = last.reduce((a, b) => a + b.total, 0) / last.length
  const hi = Math.max(...last.map((b) => b.total)), lo = Math.min(...last.map((b) => b.total))
  return {
    text: `Going by your last three bills (${last.map((b) => `${mon(b)} ${peso(b.total)}`).join(', ')}), next month would likely land around ${peso(mean)}, somewhere between ${peso(lo)} and ${peso(hi)}, if your use stays similar. It’s only an estimate from your own history, not your provider’s figure.`,
    source: 'bill', topic: 'budget', facts: [{ label: 'Likely', value: peso(mean) }, { label: 'Range', value: `${peso(lo)}–${peso(hi)}` }],
    followUps: ['Show my bill history', 'What if I cut 20 kWh?', 'Did my bill go up?'],
  }
}

/** "Why is 375 so high?" — finds which line (or the total) that amount is on the bill being viewed. */
function amountReply(raw: string, b: Bill): KlariReply | undefined {
  const nums = (raw.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, ''))).filter((n) => n >= 20)
  for (const n of nums) {
    if (Math.abs(n - b.total) < 0.5) return totalReply(b, `${peso(n)} is your ${mon(b)} total. `)
    const line = b.lines.find((l) => Math.abs(l.amount - n) < 0.5)
    if (line) return chargeReply(line.id, b)
  }
  return undefined
}

/** A short, human acknowledgement, then the figures. */
function worryReply(t: string, active: Bill): KlariReply {
  const r = increaseReply(active, t)
  return {
    ...r,
    text: `That sounds stressful, and it’s fair to want answers. ${r.text} If you’d like to bring the number down, ask me “How can I lower my bill?”`,
    followUps: ['How can I lower my bill?', 'Which charge changed the most?', 'Prepare a question for my provider'],
  }
}

export const WELCOME = (b: Bill): KlariReply => {
  const p = earlierBill(b)
  return {
    text: b.kind === 'current'
      ? `Hi! I’m Klari, your BillKlaro billing assistant. I’ve loaded your ${b.label} bill, and I can see your earlier months too. Ask me things like “did my bill go up?” or “why is my generation charge ${peso(lineAmount(b, 'generation') ?? 0).replace('.00', '')}?” What would you like to know?`
      : `Hi! I’m Klari. I’ve loaded your ${b.label} bill${p ? ` and can compare it with ${mon(p)}` : ''}. Ask me about a charge, how it changed from the month before, or how the total is made up.`,
    source: 'app',
    followUps: b.kind === 'current'
      ? ['Did my bill go up?', 'Did my consumption go up?', 'What’s my biggest charge?', 'How can I lower my bill?']
      : [p ? 'Did my bill go up from last month?' : 'What is the generation charge?', 'Which charge changed the most?', 'How was my consumption calculated?', 'Show my bill history'],
  }
}

export function reply(input: string, ctx: KlariCtx): KlariReply {
  const raw = input.trim()
  const t = fix(norm(raw))
  LANG = detectLang(t)
  const active = findBill(ctx.billId) ?? INCLUDED
  // A single month named in the question wins over the bill selected in the app ("explain my July bill").
  const m = namedBills(t, active)
  const b = m.length === 1 ? m[0] : active
  if (!t) return { text: 'Type a question about your bill and I’ll help.', source: 'app', followUps: SUGGEST_BASE }
  if (raw.length > 400) return { text: 'That’s a long message. Could you shorten it to one question, such as one charge or one month?', source: 'app', followUps: SUGGEST_BASE }

  if (RX.clear.test(t)) return { text: 'To start fresh, use the Clear button at the top of this chat. Your selected bill stays available.', source: 'app' }
  if (RX.hello.test(t) && t.split(' ').length <= 4) {
    if (LANG === 'en') return { ...WELCOME(active), topic: ctx.lastTopic }
    return {
      text: tl('', 'Kumusta! Ako si Klari, ang billing assistant mo. Subukan mong itanong: “Tumaas ba ang bill ko?”', 'Kumusta! Ako si Klari, ang imong billing assistant. Sulayi pangutana: “Misaka ba ang akong bill?”'),
      source: 'app', followUps: ['Did my bill go up?', 'Did my consumption go up?', 'What’s my biggest charge?'],
    }
  }
  if (RX.thanks.test(t) && !RX.no.test(t) && t.split(' ').length <= 6) return { text: tl('You’re welcome! Ask me anything else about your bill whenever you like.', 'Walang anuman! Magtanong ka lang ulit tungkol sa bill mo kahit kailan.', 'Walay sapayan! Pangutana lang pag-usab bahin sa imong bill bisan kanus-a.'), source: 'app', followUps: SUGGEST_BASE }
  if (RX.bye.test(t)) return { text: 'Take care! Your selected bill and this conversation will be here when you return.', source: 'app' }
  if (t.split(' ').length <= 4) {
    if (RX.yes.test(t)) {
      return ctx.lastOffer
        ? reply(ctx.lastOffer, { ...ctx, lastOffer: undefined })
        : { text: 'Great! What would you like to know about your bill?', source: 'app', followUps: ['Did my bill go up?', 'Did my consumption go up?', 'What’s my biggest charge?'] }
    }
    if (RX.no.test(t)) return { text: tl('No problem. I’m here whenever you want to check something else on your bill.', 'Sige, walang problema. Nandito lang ako kapag may gusto kang tingnan sa bill mo.', 'Okay ra, walay problema. Naa ra ko diri kung naay laing gusto nimo tan-awon sa imong bill.'), source: 'app', followUps: SUGGEST_BASE }
    if (RX.ack.test(t)) return { text: pickBy(t, ['Glad that helped! Anything else you’d like to look at?', 'Happy to help. Want to check another charge or month?', 'Good. Ask me anything else about your bill.']), source: 'app', followUps: SUGGEST_BASE }
  }
  if (RX.howAreYou.test(t)) return { text: tl('Doing well, thanks for asking! I’m ready to dig into your bill whenever you are.', 'Mabuti naman, salamat sa pagtanong! Handa akong tumulong sa bill mo.', 'Maayo ra, salamat sa pagpangutana! Andam ko motabang sa imong bill.'), source: 'app', followUps: SUGGEST_BASE }
  if (RX.who.test(t)) return { text: 'I’m Klari, BillKlaro’s billing assistant. I answer using the bills in your account and BillKlaro’s own guide. I’m not connected to your provider, so I can’t see payments or provider records.', source: 'app', followUps: SUGGEST_BASE }
  if (RX.can.test(t)) {
    return {
      text: 'I can tell you whether your bill, consumption or any charge went up or down and by how much, explain each charge, show how consumption and the total are calculated, walk through your bill history, explain billing words like kWh, give budgeting ideas, and point you to the right BillKlaro screen. I can’t take payments, contact your provider or confirm whether a bill is correct.',
      source: 'app', topic: 'app', followUps: ['Did my bill go up?', 'Show my bill history', 'What’s my biggest charge?'],
    }
  }

  // "How much did I pay last month?" is a question about the bill, not about taking payments.
  if (RX.paidQ.test(t)) return RX.lastMonth.test(t) ? lastMonthReply(active) : totalReply(b)

  // Boundaries first: these must never be answered from a guess.
  for (const l of LIMITS) {
    if (l.rx.test(t)) {
      const isUploadHow = l.rx === RX.upload && RX.nav.test(t)
      if (isUploadHow) break
      return { text: l.text, source: 'limit', actions: l.actions, followUps: SUGGEST_BASE }
    }
  }

  if (RX.other.test(t) && !detectCharge(t)) {
    return {
      text: 'BillKlaro currently covers residential electricity bills only, and Klari can’t explain water, internet or phone bills from this app. As a general idea, most utility bills show usage × a rate, plus fixed fees and taxes, so the same habits help: note the billing period, compare months and read the bill’s own legend.',
      source: 'general', followUps: SUGGEST_BASE,
    }
  }

  if (RX.prepare.test(t)) return { text: 'I can’t send anything to a provider, but you can draft a clear question and save or copy it. Pick your concern, add details, and review the wording.', source: 'app', topic: 'nav', actions: [{ label: 'Prepare a question', to: '/questions/new' }], followUps: SUGGEST_BASE }

  const charge = detectCharge(t)
  const vocabHit = /\b(what is|what are|whats|what does|define|meaning of|mean|unsa ang|unsa|ano ang)\b/.test(t) ? VOCAB_KEYS.find(([rx]) => rx.test(t)) : undefined

  if (RX.nav.test(t) && !RX.budget.test(t)) {
    const nav = navReply(t)
    if (nav && !(charge && /what|why|explain/.test(t))) return nav
  }
  if (vocabHit && !charge) return vocabReply(vocabHit[1])

  // ── Conversational questions about change over time ──
  const dir: 'up' | 'down' | null = RX.up.test(t) && !RX.down.test(t) ? 'up' : RX.down.test(t) && !RX.up.test(t) ? 'down' : null
  const yn = RX.yesno.test(t) || /\b(ba|kaha|bitaw|diay)\b/.test(t)
  const asksChange = yn || RX.howMuch.test(t) || RX.cmpWords.test(t) || /\b(change|changed|different|difference)\b/.test(t)
  let subj = detectSubject(t)
  // "How much more was July than June?" has no subject word: it is about the total.
  if (!subj && (m.length >= 2 || (m.length === 1 && /\bthan\b/.test(t)))) subj = { kind: 'total' }
  // "Did this charge go up?" right after talking about a charge keeps that charge as the subject.
  if (subj?.kind === 'total' && /\b(this|that|the) charge\b|\bit\b/.test(t) && ctx.lastCharge && ctx.lastTopic === 'charge') subj = { kind: 'charge', id: ctx.lastCharge }

  // Follow-ups that lean on the last answer: "and last month?", "what about August?", "and my consumption?"
  const word = t.split(' ').length
  const ellipsis = ctx.lastSubject && (/^(and|what about|how about|same for|same with|also|then|ok and|okay and|what of)\b/.test(t) || (word <= 3 && (m.length > 0 || charge !== undefined || /\b(consumption|usage|rate|bill|total|last month|previous month)\b/.test(t))))
  if (ellipsis && ctx.lastSubject && !RX.history.test(t)) {
    const last: Subject = ctx.lastSubject === 'charge' && ctx.lastCharge ? { kind: 'charge', id: ctx.lastCharge } : ctx.lastSubject === 'charge' ? { kind: 'total' } : { kind: ctx.lastSubject }
    const pick: Subject = charge ? { kind: 'charge', id: charge } : subj && !(subj.kind === 'total' && m.length > 0) ? subj : last
    const named = m.length >= 1
    const lp = ctx.lastPair?.map((id) => findBill(id)) as [Bill, Bill] | undefined
    const force = !named && !RX.lastMonth.test(t) && lp && lp[0] && lp[1] ? lp : undefined
    return trendReply(pick, t, active, false, null, force)
  }

  if (RX.worry.test(t)) return worryReply(t, active)
  if (RX.forecast.test(t)) return forecastReply()
  if (RX.whatIf.test(t) && /\b(use|used|consume|cut|reduce|lower|save|drop|kwh)\b/.test(t)) {
    const r = whatIfReply(t, raw, b)
    if (r) return r
  }
  if (/\b(highest|lowest|most|least|biggest|smallest|peak)\b/.test(t) && subj?.kind === 'consumption' && !asksChange) return usageHistoryReply(b)
  if (RX.superlativeMonth.test(t)) return subj?.kind === 'consumption' ? usageHistoryReply(b) : historyReply(b, t)
  if (RX.mostChange.test(t) || (RX.biggest.test(t) && /\b(change|changed|jump\w*|increase\w*|went up|rose|drop\w*)\b/.test(t))) return biggestChangeReply(t, active)
  if (RX.biggest.test(t) && (charge === undefined) && /\b(charge|bill|part|expens\w*|cost)\b/.test(t) && !RX.history.test(t)) return biggestChargeReply(b)
  if (RX.history.test(t) && !(subj?.kind === 'charge')) return subj?.kind === 'consumption' ? usageHistoryReply(b) : historyReply(b, t)
  if (RX.perKwh.test(t) && !dir && !/\b(change|changed|than|vs|versus|last month)\b/.test(t)) return perKwhReply(b)
  if (RX.perDay.test(t)) return perDayReply(b)
  if (RX.lastMonth.test(t) && !dir && !/\b(change|changed|difference|compare\w*|vs|versus|than)\b/.test(t) && /\b(bill|pay|paid|total|how much|amount)\b/.test(t)) return lastMonthReply(active)
  if (subj && asksChange && (dir || /\b(change|changed|difference|compare\w*|vs|versus)\b/.test(t) || (yn && RX.cmpWords.test(t)))) {
    if (subj.kind === 'rate' && /\b(reference|ilpi|june to july|june and july)\b/.test(t)) return rateReply()
    return trendReply(subj, t, active, yn, dir)
  }

  // "What was my bill in June?" / "my bill 2 months ago"
  if (subj?.kind === 'total' && m.length === 1 && !dir && !/\b(change|changed|than|vs|versus|difference|compare\w*|last month)\b/.test(t)) return totalReply(b)
  if (charge) return chargeReply(charge, b)
  if (!charge && !subj) {
    // "Why is 375 so high?" — an amount that matches a line on the bill.
    const hit = amountReply(raw, b)
    if (hit) return hit
  }

  if (/\bestimate\b|\bbudget/.test(t) || (RX.budget.test(t) && !RX.increase.test(t))) return budgetReply(t, b)
  if (RX.rate.test(t) && !RX.consumption.test(t)) return /\b(change\w*|why)\b/.test(t) ? rateReply() : perKwhReply(b)
  const wantsSummary = /\b(explain|summar\w*|tell me about|walk me through|break ?down)\b/.test(t) && /\bbill\b/.test(t) && !/\b(change\w*|why|increas\w*|higher|compar\w*|differen\w*|vs|versus)\b/.test(t)
  if (wantsSummary) return totalReply(b)
  if (RX.increase.test(t) || RX.decrease.test(t) || RX.compare.test(t)) return increaseReply(active, t)
  if (RX.consumption.test(t)) return consumptionReply(b)
  if (RX.total.test(t) || RX.calc.test(t)) return totalReply(b)

  const faq = faqReply(t)
  if (faq) return faq

  if (RX.more.test(t) && ctx.lastTopic) {
    if (ctx.lastTopic === 'charge' && ctx.lastCharge) return chargeReply(ctx.lastCharge, b)
    if (ctx.lastTopic === 'increase' || ctx.lastTopic === 'trend') return biggestChangeReply('', active)
    if (ctx.lastTopic === 'consumption') return totalReply(b)
    if (ctx.lastTopic === 'total') return consumptionReply(b)
    return { text: 'Tell me which charge or month you’d like to go deeper on, and I’ll use your bill to explain it.', source: 'app', followUps: SUGGEST_BASE }
  }

  // Partial understanding: say what was recognised and offer the likely next steps.
  if (m.length >= 1 || subj) {
    const where = m.length ? mon(m[0]) : mon(b)
    return {
      text: `I caught that you’re asking about ${m.length ? `${where}` : subj?.kind === 'charge' ? CHARGES[subj.id].short.toLowerCase() : subj?.kind === 'consumption' ? 'your use' : 'your bill'}, but I’m not sure what you want to know. I can show the total, how it changed from the month before, or how it’s calculated.`,
      source: 'app',
      followUps: m.length
        ? [`How much was my ${where} bill?`, `Did my bill go up in ${where}?`, `How was my consumption calculated in ${where}?`]
        : ['Did my bill go up?', 'Did my consumption go up?', 'How was my consumption calculated?'],
    }
  }
  if (LANG !== 'en') {
    return {
      text: tl('', 'Pasensya na, hindi ako sigurado kung masasagot ko iyan mula sa mga bill mo, at ayokong manghula. Subukan mong itanong kung tumaas ba ang bill o konsumo mo, aling singil ang pinakanagbago, o ang history ng bill mo.', 'Pasensya, dili ko sigurado nga masugdan nako kana gikan sa imong mga bill, ug dili ko gusto manag-ana. Sulayi pangutana kung misaka ba ang imong bill o konsumo, hain nga singil ang pinakanausab, o ang history sa imong bill.'),
      source: 'limit', followUps: ['Did my bill go up?', 'Show my bill history', 'What’s my biggest charge?'],
    }
  }
  return {
    text: pickBy(t, ['I’m not sure I can answer that from your bills or BillKlaro’s guide, and I’d rather not guess.', 'I don’t have a good answer for that from your bills, and I’d rather not make something up.']) + ' Try asking whether your bill or consumption went up, which charge changed the most, your bill history, or how to use BillKlaro.',
    source: 'limit', followUps: ['Did my bill go up?', 'Show my bill history', 'What’s my biggest charge?'],
  }
}

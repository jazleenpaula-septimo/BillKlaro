/**
 * Klari — BillKlaro's billing assistant.
 *
 * Adapted from the iSY "HUTTIE" chat engine: a deterministic, offline intent engine that answers only from
 * (a) the bill the user is viewing, (b) a curated BillKlaro knowledge base, and (c) clearly-labelled
 * general explanations. It never calls an external service, never invents account data, and says so when
 * a question is outside what it can see. Text only — no voice.
 */
import { CHARGES, INCLUDED, JULY, JUNE, RATE_REFERENCE, bill as findBill, compare, lineAmount, type Bill, type ChargeId } from '../data/bills'
import { FAQ, VOCAB } from '../data/knowledge'
import { kwh, peso, pesoDelta, pct, rate4 } from '../lib/format'

export type Topic = 'charge' | 'total' | 'consumption' | 'increase' | 'rate' | 'vocab' | 'nav' | 'budget' | 'app'
/** Where the answer came from — shown to the user so general text is never mistaken for their data. */
export type Source = 'bill' | 'general' | 'app' | 'limit'

export interface KlariCtx { billId: string; lastTopic?: Topic; lastCharge?: ChargeId }
export interface KlariAction { label: string; to?: string; ask?: string }
export interface KlariReply {
  text: string
  source: Source
  facts?: { label: string; value: string }[]
  actions?: KlariAction[]
  followUps?: string[]
  topic?: Topic
  charge?: ChargeId
}

export const SOURCE_LABEL: Record<Source, string> = {
  bill: 'From your bill',
  general: 'General explanation',
  app: 'About BillKlaro',
  limit: 'Outside what Klari can see',
}

export const norm = (s: string) =>
  s.toLowerCase().replace(/[’']/g, '').replace(/₱/g, ' php ').replace(/[^a-z0-9.%\s]/g, ' ').replace(/\s+/g, ' ').trim()

const RX = {
  hello: /^(hi|hello|hey|yo|good (morning|afternoon|evening)|kumusta|musta|hola)\b/,
  thanks: /\b(thanks|thank you|thankyou|salamat|ty|appreciate)\b/,
  bye: /^(bye|goodbye|see you|ok bye|that is all|thats all)\b/,
  who: /\b(who are you|what are you|your name|are you (a |an )?(bot|ai|human|real|robot))\b/,
  can: /\b(what can you do|how can you help|what do you know|help me|^help$|what can i ask|what should i ask)\b/,
  voice: /\b(voice|speak|speech|talk to you|call me|phone call|say it out loud|read (it )?aloud)\b/,
  pay: /\b(pay|paying|payment|gcash|maya|bayad|settle|installment|autopay|credit card)\b/,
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
  increase: /\b(increas\w*|higher|went up|going up|rise|rose|raised|spike\w*|jump\w*|more expensive|bigger|mas mahal|mas taas|taas)\b/,
  decrease: /\b(decreas\w*|lower|went down|dropped|cheaper|bumaba)\b/,
  compare: /\b(compar\w*|versus|vs|difference|what changed|changed|june|july)\b/,
  rate: /\b(rate|rates|per kwh|price per|cost per|tariff)\b/,
  more: /^(why|why is that|how come|tell me more|more|more details?|explain( more| that| it)?|go on|and|what about (it|that)|can you explain( that)?|elaborate)\??$/,
  nav: /\b(how (do|can|would) i|where (is|do|can|are)|how to|navigate|find|open|go to|take me|show me)\b/,
  budget: /\b(budget\w*|sav(e|ing|ings)|reduce|lower my|cut|estimate|forecast|plan|tips?|conserve)\b/,
  other: /\b(water|internet|wifi|wi fi|broadband|telecom\w*|globe|smart|pldt|converge|cable|mobile plan|postpaid|gas)\b/,
  prepare: /\b(prepare|draft|write)( a| my)? (question|message)\b|\bprepared question\b/,
  clear: /\b(clear|reset|start over|delete)( the| this| my)? (chat|conversation)\b/,
}

const VOCAB_KEYS: [RegExp, number][] = [
  [/\bkwh\b|kilowatt/, 0], [/billing period/, 1], [/\b(rate|per kwh)\b/, 2], [/consumption/, 3], [/meter reading/, 4], [/system loss/, 5],
]

const sum = (b: Bill) => b.lines.reduce((a, l) => a + l.amount, 0)
const share = (amt: number, total: number) => `${((amt / total) * 100).toFixed(1)}%`

function detectCharge(t: string): ChargeId | undefined {
  // "other charges" and "taxes" are specific; check them before the broader "supply"/"loss" words.
  const order: ChargeId[] = ['other', 'taxes', 'generation', 'transmission', 'distribution', 'metering', 'loss', 'supply']
  return order.find((id) => RX.charges[id].test(t))
}

const SUGGEST_BASE = ['What is the generation charge?', 'How was my consumption calculated?', 'Why did my bill increase?']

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
  if (b.id === JULY.id || b.id === JUNE.id) {
    const other = b.id === JULY.id ? JUNE : JULY
    const prev = lineAmount(other, id)
    if (prev !== undefined) {
      const d = b.id === JULY.id ? amt - prev : prev - amt
      text += b.id === JULY.id ? ` In June it was ${peso(prev)}, so it moved ${pesoDelta(d)} to July.` : ` In July it was ${peso(prev)}.`
    }
  }
  return {
    text: `${text} ${info.keep}`, source: 'bill', topic: 'charge', charge: id, facts,
    actions: [{ label: `Open ${info.short}`, to }],
    followUps: ['How was my consumption calculated?', 'What is the total bill made of?', 'Why did my bill increase?'],
  }
}

function totalReply(b: Bill): KlariReply {
  const parts = b.lines.map((l) => `${CHARGES[l.id].short.toLowerCase()} ${peso(l.amount)}`).join(', ')
  const check = Math.abs(sum(b) - b.total) < 0.005
  return {
    text: `Your ${b.label} total is ${peso(b.total)} for ${kwh(b.kwh)}. It is made up of ${parts}.${check ? ` Together they add up to ${peso(sum(b))}.` : ''} Which charge would you like to understand?`,
    source: 'bill', topic: 'total',
    facts: [{ label: 'Total', value: peso(b.total) }, { label: 'Consumption', value: kwh(b.kwh) }, { label: 'Lines', value: String(b.lines.length) }],
    actions: [{ label: 'Open bill details', to: `/bill?b=${b.id}` }],
    followUps: ['What is the generation charge?', 'How was my consumption calculated?'],
  }
}

function consumptionReply(b: Bill): KlariReply {
  if (b.readings) {
    return {
      text: `Consumption is the current meter reading minus the previous one: ${b.readings.current.toLocaleString('en-PH')} − ${b.readings.previous.toLocaleString('en-PH')} = ${kwh(b.kwh)} for ${b.label}. Several charges, such as generation, depend on those kWh; others are fixed or grouped.`,
      source: 'bill', topic: 'consumption',
      facts: [{ label: 'Previous', value: kwh(b.readings.previous) }, { label: 'Current', value: kwh(b.readings.current) }, { label: 'Used', value: kwh(b.kwh) }],
      actions: [{ label: 'See the calculation', to: `/bill?b=${b.id}#calculation` }],
      followUps: ['What is the generation charge?', 'What is a kWh?'],
    }
  }
  return {
    text: `Your ${b.label} bill records ${kwh(b.kwh)} but no meter readings, so I can’t show the subtraction for it. In general, consumption is the current reading minus the previous reading. The October 2026 bill includes both readings.`,
    source: 'bill', topic: 'consumption',
    actions: [{ label: 'Switch to October 2026', ask: '__switch:oct-2026' }],
    followUps: ['What is a kWh?', 'What is the generation charge?'],
  }
}

function increaseReply(b: Bill): KlariReply {
  const c = compare(JUNE, JULY)
  const rows = c.rows.map((r) => `${CHARGES[r.id].short.toLowerCase()} ${pesoDelta(r.delta)}`).join(', ')
  const lead = b.kind === 'current'
    ? `Your ${b.label} bill has no earlier month alongside it in the same format, so I can’t say it increased. Your June and July bills do show a change: `
    : ''
  return {
    text: `${lead}The total rose from ${peso(c.from.total)} in June to ${peso(c.to.total)} in July: ${pesoDelta(c.delta)} (${pct(c.deltaPct)}). Consumption went from ${c.from.kwh} to ${c.to.kwh} kWh (${c.kwhDelta >= 0 ? '+' : ''}${c.kwhDelta} kWh), and every charge also moved: ${rows}. These figures alone can’t show why your provider’s charges changed or whether a charge is correct. Common general reasons include higher use, a different billing period length, or a changed rate.`,
    source: 'bill', topic: 'increase',
    facts: [{ label: 'Change', value: `${pesoDelta(c.delta)} (${pct(c.deltaPct)})` }, { label: 'June → July', value: `${c.from.kwh} → ${c.to.kwh} kWh` }],
    actions: [{ label: 'Open What changed?', to: '/compare/what-changed' }, { label: 'Compare months', to: '/compare' }],
    followUps: ['Did the rate change?', 'Prepare a question for my provider'],
  }
}

function rateReply(): KlariReply {
  const { june, july } = RATE_REFERENCE
  const d = july.total - june.total
  return {
    text: `In the supplied residential reference figures, the rate rose from ${rate4(june.rate)} in June to ${rate4(july.rate)} in July at the same ${kwh(july.kwh)}. The reported estimates moved from ${peso(june.total)} to ${peso(july.total)}: ${pesoDelta(d)} (${pct((d / june.total) * 100)}). That reference comparison shows a rate change, not higher use. It is separate from the October bill’s component rates.`,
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
    [/compar/, 'Open Compare, pick two months, and you will see the total change, consumption change and a per-charge breakdown. “What changed?” explains it in plain language.', [{ label: 'Open Compare', to: '/compare' }]],
    [/upload|scan|photo/, 'Open My Bill, then Upload. BillKlaro can’t read uploaded documents yet, so use the bills already in your account.', [{ label: 'Open Upload', to: '/bill/upload' }]],
    [/prepare|question|ask my provider/, 'Open Questions, choose your concern, add details, then review, save or copy the question to take to your provider.', [{ label: 'Prepare a question', to: '/questions/new' }]],
    [/faq|common question/, 'The FAQ answers the most common questions, such as whether a higher bill means an error.', [{ label: 'Open FAQ', to: '/guide/faq' }]],
    [/vocab|glossary|meaning|terms?/, 'Billing vocabulary explains words like kWh, billing period, rate and consumption.', [{ label: 'Open vocabulary', to: '/guide/vocabulary' }]],
    [/guide|learn/, 'The Learning guide groups the charge explanations, vocabulary, FAQ and official sources.', [{ label: 'Open the guide', to: '/guide' }]],
    [/setting|sign ?out|log ?out|account|profile/, 'Open More for your profile, preferences, help and sign out.', [{ label: 'Open More', to: '/more' }]],
    [/bill|breakdown|charge/, 'My Bill shows the total, meter readings and a line for each charge. Tap a charge to learn what it generally means.', [{ label: 'Open My Bill', to: '/bill' }]],
    [/clear|reset/, 'Use the Clear button at the top of this chat to start a fresh conversation. Your selected bill stays available.', []],
  ]
  const hit = maps.find(([rx]) => rx.test(t))
  return hit ? { text: hit[1], source: 'app', topic: 'nav', actions: hit[2], followUps: SUGGEST_BASE } : undefined
}

function budgetReply(t: string): KlariReply {
  const m = t.match(/(\d{2,4})\s?kwh/)
  if (m) {
    const n = Number(m[1])
    const est = n * RATE_REFERENCE.july.rate
    return {
      text: `As a rough estimate: ${n} kWh × ${rate4(RATE_REFERENCE.july.rate)} (the July reference rate) ≈ ${peso(est)}. This is not your actual bill: real totals also depend on the billing period, fixed charges and rules that apply to your account.`,
      source: 'general', topic: 'budget', facts: [{ label: 'Estimate', value: peso(est) }],
      actions: [{ label: 'Open rate comparison', to: '/compare/rate-reference' }], followUps: ['Why did the rate change?', 'How was my consumption calculated?'],
    }
  }
  return {
    text: 'General budgeting ideas: (1) note your total and kWh each month so you can spot changes early; (2) compare months in BillKlaro to see whether use or charges moved; (3) check which appliances run longest, since use in kWh drives several charges. For a rough estimate, ask “estimate 200 kWh”. These are general tips, not advice tailored to your account.',
    source: 'general', topic: 'budget',
    actions: [{ label: 'Compare months', to: '/compare' }], followUps: ['Estimate 200 kWh', 'Why did my bill increase?'],
  }
}

const LIMITS: { rx: RegExp; text: string; actions?: KlariAction[] }[] = [
  { rx: RX.voice, text: 'Klari is text-only. You can type a question here and I will answer in writing.' },
  { rx: RX.pay, text: 'BillKlaro doesn’t process payments or connect to any payment provider, and I can’t see payment records. To pay, use the payment options printed on your actual bill or your provider’s official channels.', actions: [{ label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.due, text: 'Your bills in BillKlaro don’t include due dates, penalties or disconnection information, so I can’t tell you any of that. Check the due date on your actual bill or contact your provider.', actions: [{ label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.complain, text: 'BillKlaro can’t file complaints or disputes. I can help you prepare a clear question to bring to your provider, along with the bill details to mention.', actions: [{ label: 'Prepare a question', to: '/questions/new' }, { label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.wrong, text: 'I can’t tell whether a bill is correct. A higher amount alone doesn’t establish an error, and I can’t verify your provider’s computation. I can explain how a charge is generally made up and help you prepare a question for your provider.', actions: [{ label: 'Prepare a question', to: '/questions/new' }, { label: 'FAQ', to: '/guide/faq' }] },
  { rx: RX.account, text: 'I only see the bill you’re viewing in BillKlaro. I don’t have access to your payment history, meter number or your provider’s records.' },
  { rx: RX.provider, text: 'BillKlaro is an independent service. It isn’t affiliated with ILPI or any electricity provider, so I can’t see anything held by your provider.', actions: [{ label: 'Official sources', to: '/guide/sources' }] },
  { rx: RX.upload, text: 'BillKlaro can’t read uploaded documents yet. Use the bills already in your account (October, July and June 2026) and ask me about any charge.', actions: [{ label: 'Open Upload', to: '/bill/upload' }] },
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

export const WELCOME = (b: Bill): KlariReply => ({
  text: b.kind === 'current'
    ? `Hi! I’m Klari, your BillKlaro billing assistant. I’ve loaded your ${b.label} bill. You can ask me about the charges, consumption, rates or calculations shown here. What would you like to know?`
    : `Hi! I’m Klari. I’ve loaded your ${b.label} bill and your June → July comparison. Ask me about a charge, the change between months, or how the total is made up.`,
  source: 'app',
  followUps: b.kind === 'current'
    ? ['Why is my generation charge ₱825?', 'How was my consumption calculated?', 'What is the system loss charge?', 'Why is my total bill ₱1,650?']
    : ['Can you explain my July bill?', 'What changed between June and July?', 'Did the rate change?', 'What is the generation charge?'],
})

export function reply(input: string, ctx: KlariCtx): KlariReply {
  const raw = input.trim()
  const t = norm(raw)
  const active = findBill(ctx.billId) ?? INCLUDED
  // A month named in the question wins over the bill selected in the app ("explain my July bill").
  const named = /\bjuly\b/.test(t) ? JULY : /\bjune\b/.test(t) ? JUNE : /\b(october|oct)\b/.test(t) ? INCLUDED : undefined
  const b = named && !(/\bjune\b/.test(t) && /\bjuly\b/.test(t)) ? named : active
  if (!t) return { text: 'Type a question about your bill and I’ll help.', source: 'app', followUps: SUGGEST_BASE }
  if (raw.length > 400) return { text: 'That’s a long message. Could you shorten it to one question, such as one charge or one month?', source: 'app', followUps: SUGGEST_BASE }

  if (RX.clear.test(t)) return { text: 'To start fresh, use the Clear button at the top of this chat. Your selected bill stays available.', source: 'app' }
  if (RX.hello.test(t) && t.split(' ').length <= 4) return { ...WELCOME(b), topic: ctx.lastTopic }
  if (RX.thanks.test(t) && t.split(' ').length <= 6) return { text: 'You’re welcome! Ask me anything else about your bill whenever you like.', source: 'app', followUps: SUGGEST_BASE }
  if (RX.bye.test(t)) return { text: 'Take care! Your selected bill and this conversation will be here when you return.', source: 'app' }
  if (RX.who.test(t)) return { text: 'I’m Klari, BillKlaro’s billing assistant. I answer using the bill you’re viewing and BillKlaro’s own guide. I’m not connected to your provider, so I can’t see payments or provider records.', source: 'app', followUps: SUGGEST_BASE }
  if (RX.can.test(t)) {
    return {
      text: 'I can explain each charge on your bill, show how consumption and the total are calculated, compare June and July, explain billing words like kWh, give general budgeting ideas, and point you to the right BillKlaro screen. I can’t take payments, contact your provider or confirm whether a bill is correct.',
      source: 'app', topic: 'app', followUps: SUGGEST_BASE,
    }
  }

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
  const vocabHit = /\b(what is|what are|whats|what does|define|meaning of|mean)\b/.test(t) ? VOCAB_KEYS.find(([rx]) => rx.test(t)) : undefined

  if (RX.nav.test(t)) {
    const nav = navReply(t)
    if (nav && !(charge && /what|why|explain/.test(t))) return nav
  }
  if (vocabHit && !charge) return vocabReply(vocabHit[1])
  if (charge) return chargeReply(charge, b)

  if (/\bestimate\b|\bbudget/.test(t) || (RX.budget.test(t) && !RX.increase.test(t))) return budgetReply(t)
  if (RX.rate.test(t) && !RX.consumption.test(t)) return rateReply()
  const wantsSummary = /\b(explain|summar\w*|tell me about|walk me through|break ?down)\b/.test(t) && /\bbill\b/.test(t) && !/\b(change\w*|why|increas\w*|higher|compar\w*|differen\w*|vs|versus)\b/.test(t)
  if (wantsSummary) return totalReply(b)
  if (RX.increase.test(t) || RX.decrease.test(t) || RX.compare.test(t)) return increaseReply(b)
  if (RX.consumption.test(t)) return consumptionReply(b)
  if (RX.total.test(t) || RX.calc.test(t)) return totalReply(b)

  const faq = faqReply(t)
  if (faq) return faq

  if (RX.more.test(t) && ctx.lastTopic) {
    if (ctx.lastTopic === 'charge' && ctx.lastCharge) return chargeReply(ctx.lastCharge, b)
    if (ctx.lastTopic === 'increase') return rateReply()
    if (ctx.lastTopic === 'consumption') return totalReply(b)
    if (ctx.lastTopic === 'total') return consumptionReply(b)
    return { text: 'Tell me which charge or month you’d like to go deeper on, and I’ll use your bill to explain it.', source: 'app', followUps: SUGGEST_BASE }
  }

  return {
    text: 'I’m not sure I can answer that from your bill or BillKlaro’s guide, and I’d rather not guess. You can ask about a charge, consumption, the June → July change, billing words, or how to use BillKlaro.',
    source: 'limit', followUps: SUGGEST_BASE,
  }
}

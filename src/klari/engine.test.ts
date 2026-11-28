import { describe, expect, it } from 'vitest'
import { reply, fix, detectLang, type KlariCtx, type KlariReply } from './engine'

const oct: KlariCtx = { billId: 'oct-2026' }
const jul: KlariCtx = { billId: 'jul-2026' }
const apr: KlariCtx = { billId: 'apr-2026' }

/** Runs a conversation the way useKlari does: each reply updates what Klari remembers. */
function chat(qs: string[], start: KlariCtx = oct): KlariReply[] {
  let ctx = start
  return qs.map((q) => {
    const r = reply(q, ctx)
    ctx = { ...ctx, lastTopic: r.topic ?? ctx.lastTopic, lastCharge: r.charge ?? ctx.lastCharge, lastSubject: r.subject ?? ctx.lastSubject, lastPair: r.pair ?? ctx.lastPair, lastOffer: r.followUps?.[0] }
    return r
  })
}

describe('default answers (unchanged style)', () => {
  it('explains generation from the bill with its real calculation', () => {
    const r = reply('Why is my generation charge ₱825?', oct)
    expect(r.source).toBe('bill')
    expect(r.text).toContain('150 kWh × ₱5.50 = ₱825.00')
    expect(r.charge).toBe('generation')
  })
  it('explains consumption from meter readings', () => {
    expect(reply('How was my consumption calculated?', oct).text).toContain('12,500 − 12,350 = 150 kWh')
  })
  it('explains the total and checks that the lines add up', () => {
    const r = reply('Why is my total bill ₱1,650?', oct)
    expect(r.text).toContain('Together they add up to ₱1,650.00')
  })
  it('explains the system loss charge', () => {
    expect(reply('What is the system loss charge?', oct).charge).toBe('loss')
  })
  it('names a month in the question', () => {
    expect(reply('Can you explain my July bill?', oct).text).toContain('₱2,080.00')
  })
})

describe('conversational answers about change', () => {
  it('answers "did my bill go up?" yes/no first, against the month before', () => {
    const r = reply('Did my bill go up?', oct)
    expect(r.text.startsWith('Yes')).toBe(true)
    expect(r.text).toContain('₱127.00')
    expect(r.text).toContain('September')
  })
  it('answers "did my consumption go up?" with the real kWh', () => {
    const r = reply('did my consumption go up?', oct)
    expect(r.text.startsWith('Yes')).toBe(true)
    expect(r.text).toContain('150 kWh')
    expect(r.text).toContain('140 kWh')
    expect(r.text).toContain('10 kWh more')
  })
  it('corrects the question when the answer is the opposite', () => {
    expect(reply('Did my bill go down?', oct).text.startsWith('No')).toBe(true)
  })
  it('handles a bill that really did go down (July → August)', () => {
    const r = reply('Did my bill go down in August?', oct)
    expect(r.text.startsWith('Yes')).toBe(true)
  })
  it('compares two named months and says when they are itemised differently', () => {
    const r = reply('How much more was July than June?', oct)
    expect(r.text).toContain('₱100.00')
  })
  it('answers about a specific charge', () => {
    const r = reply('Did my generation charge go up?', oct)
    expect(r.text.startsWith('Yes')).toBe(true)
    expect(r.text).toContain('₱62.00')
  })
  it('says which charge changed the most', () => {
    const r = reply('Which charge changed the most?', oct)
    expect(r.text).toContain('generation')
    expect(r.text).toContain('+₱62.00')
  })
  it('says what the biggest charge is', () => {
    expect(reply('What’s my biggest charge?', oct).text).toContain('generation: ₱825.00')
  })
  it('tells you honestly when there is nothing earlier to compare', () => {
    expect(reply('Did my bill go up?', apr).text).toMatch(/earliest bill/)
  })
  it('explains an increase with the main movers', () => {
    const r = reply('Why did my bill increase?', oct)
    expect(r.text).toContain('went up ₱127.00')
    expect(r.text).toMatch(/can’t show why your provider’s charges changed/)
  })
  it('explains the July jump against June when viewing July', () => {
    expect(reply('Why did my bill increase?', jul).text).toContain('₱100.00')
  })
})

describe('history, estimates and what-ifs', () => {
  it('shows the bill history with highest, lowest and average', () => {
    const r = reply('Show my bill history', oct)
    expect(r.text).toContain('Apr ₱1,873.00')
    expect(r.text).toContain('July (₱2,080.00)')
    expect(r.facts?.map((f) => f.label)).toContain('Average')
  })
  it('judges "normal" only against your own history', () => {
    expect(reply('Is my bill normal?', oct).text).toMatch(/your own bills|average of/)
  })
  it('knows the usage range', () => {
    expect(reply('What was my highest consumption?', oct).text).toContain('155 kWh')
  })
  it('answers per-kWh cost from the bill', () => {
    expect(reply('How much do I pay per kWh?', oct).text).toContain('₱11.00')
  })
  it('estimates a what-if with a range', () => {
    const r = reply('What if I cut 20 kWh?', oct)
    expect(r.text).toContain('₱110.00')
  })
  it('estimates using the real rates', () => {
    expect(reply('What if I use 120 kWh?', oct).text).toMatch(/around ₱\d/)
  })
  it('forecasts next month as a range, not a promise', () => {
    const r = reply('How much will my next bill be?', oct)
    expect(r.text).toMatch(/estimate/)
    expect(r.facts?.map((f) => f.label)).toContain('Range')
  })
  it('answers "how much was my bill 2 months ago?"', () => {
    expect(reply('How much was my bill 2 months ago?', oct).text).toContain('₱1,570.00')
  })
  it('finds a line from an amount', () => {
    expect(reply('why is 375 so high', oct).charge).toBe('distribution')
  })
  it('treats "how much did I pay last month" as a bill question, not a payment', () => {
    const r = reply('how much did I pay last month?', oct)
    expect(r.source).toBe('bill')
    expect(r.text).toContain('₱1,523.00')
  })
})

describe('memory and conversation flow', () => {
  it('follows up with "and last month?" using the same subject', () => {
    const [, b] = chat(['Did my consumption go up?', 'and in August?'])
    expect(b.text).toContain('145 kWh')
    expect(b.text.toLowerCase()).toContain('use')
  })
  it('switches subject but keeps the months: "and my bill?"', () => {
    const [, b] = chat(['Did my consumption go up?', 'what about my bill?'])
    expect(b.text).toContain('₱1,650.00')
    expect(b.text).toContain('₱1,523.00')
  })
  it('answers "yes" by taking up the last suggestion', () => {
    const [, b] = chat(['Did my bill go up?', 'yes'])
    expect(b.source).toBe('bill')
  })
  it('keeps the charge for "did this charge go up?"', () => {
    const [, b] = chat(['What is the generation charge?', 'did this charge go up?'])
    expect(b.charge).toBe('generation')
  })
  it('handles thanks, small talk and "no" kindly', () => {
    expect(reply('thanks!', oct).source).toBe('app')
    expect(reply('how are you?', oct).text).toMatch(/Doing well/)
    expect(reply('no thanks', oct).text).toMatch(/No problem/)
  })
})

describe('robustness', () => {
  it('repairs small typos', () => {
    expect(fix('did my consumtion go up')).toContain('consumption')
    expect(reply('did my consumtion go up?', oct).text.startsWith('Yes')).toBe(true)
    expect(reply('what is the tranmission charge', oct).charge).toBe('transmission')
  })
  it('understands simple Tagalog phrasing', () => {
    expect(reply('tumaas ba ang bill ko?', oct).text.startsWith('Oo')).toBe(true)
  })
  it('responds to worry with empathy and figures', () => {
    const r = reply('I’m worried my bill is too high', oct)
    expect(r.text).toMatch(/stressful/)
    expect(r.text).toContain('₱127.00')
  })
  it('asks what you mean when it only half understands', () => {
    const r = reply('august', oct)
    expect(r.text).toMatch(/August/)
    expect(r.followUps?.length).toBeGreaterThan(0)
  })
})

describe('honesty and limits', () => {
  it('refuses to judge whether a real bill is correct', () => {
    expect(reply('Am I being overcharged?', oct).source).toBe('limit')
  })
  it('does not pretend to take payments or know due dates', () => {
    expect(reply('can I pay with gcash', oct).source).toBe('limit')
    expect(reply('how can I pay my bill online?', oct).source).toBe('limit')
    expect(reply('when is it due', oct).text).toMatch(/don’t include due dates/)
  })
  it('is text-only', () => {
    expect(reply('can you talk to me with your voice', oct).text).toMatch(/text-only/)
  })
  it('stays honest outside its scope', () => {
    expect(reply('what is the capital of France', oct).source).toBe('limit')
    expect(reply('explain my water bill', oct).text).toMatch(/electricity bills only/)
  })
  it('does not leak the previous HUTline domain', () => {
    for (const q of ['water interruption', 'report a leak', 'schedule']) {
      expect(reply(q, oct).text.toLowerCase()).not.toMatch(/huttie|hutline|barangay|purok/)
    }
  })
  it('lowering the bill gives tips, not a navigation answer', () => {
    expect(reply('How can I lower my bill?', oct).topic).toBe('budget')
  })
})

describe('Bisaya and Tagalog', () => {
  it('detects the language', () => {
    expect(detectLang('misaka ba ang akong bill')).toBe('ceb')
    expect(detectLang('tumaas ba ang bill ko')).toBe('fil')
    expect(detectLang('did my bill go up')).toBe('en')
  })
  it('answers a Bisaya question in Bisaya, with the real figures', () => {
    const r = reply('Misaka ba ang akong bill?', oct)
    expect(r.text.startsWith('Oo')).toBe(true)
    expect(r.text).toContain('misaka og ₱127.00')
    expect(r.text).toContain('₱1,523.00')
  })
  it('answers a Bisaya consumption question', () => {
    const r = reply('Misaka ba ang akong konsumo?', oct)
    expect(r.text).toContain('150 kWh')
    expect(r.text).toContain('mas daghan')
  })
  it('answers a Tagalog question in Tagalog', () => {
    const r = reply('Tumaas ba ang bill ko?', oct)
    expect(r.text.startsWith('Oo')).toBe(true)
    expect(r.text).toContain('tumaas ng ₱127.00')
  })
  it('explains the increase in Bisaya', () => {
    expect(reply('Nganong misaka ang akong bill?', oct).text).toContain('Misaka og ₱127.00')
  })
  it('understands Bisaya month names', () => {
    expect(reply('Pila ang akong bill sa Hulyo?', oct).text).toContain('₱2,080.00')
  })
  it('replies kindly in Bisaya to thanks and says it does not know when it does not', () => {
    expect(reply('salamat kaayo', oct).text).toMatch(/Walay sapayan/)
    expect(reply('unsa ang resipe sa adobo', oct).source).toBe('limit')
  })
})

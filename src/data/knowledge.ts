export const VOCAB = [
  { term: 'kWh (kilowatt-hour)', def: 'A measure of electrical energy used. 1 kWh is the energy used by a 1,000-watt appliance running for one hour.' },
  { term: 'Billing period', def: 'The dates covered by the bill. Different period lengths can change the total even when daily use is similar.' },
  { term: 'Rate', def: 'An amount charged per billing unit, often per kWh. Not every charge on a bill is a simple per-kWh rate.' },
  { term: 'Consumption', def: 'Energy used over a period, commonly worked out from the difference between the previous and current meter readings.' },
  { term: 'Meter reading', def: 'The number shown on your electric meter at a given time. Consumption is the current reading minus the previous reading.' },
  { term: 'System loss', def: 'Electricity lost in the network before it reaches your home. Utilities may pass part of this cost on, subject to regulation.' },
]

export const FAQ = [
  { q: 'Does a higher bill mean an error?', a: 'No. Consumption, billing periods, rates and other items can each change a total. A higher amount alone does not establish a billing error.' },
  { q: 'Is this connected to ILPI?', a: 'No. BillKlaro is an independent service and is not affiliated with Iligan Light & Power, Inc. or any electricity provider.' },
  { q: 'Can I pay or submit a complaint?', a: 'No. BillKlaro helps you understand your bill and prepare a question. It does not process payments or file complaints, so use your provider’s official channels for those.' },
  { q: 'What should I bring when asking?', a: 'Use your actual bill, the billing period, your meter readings and a prepared question. BillKlaro can help you write that question.' },
  { q: 'Can I upload my own bill?', a: 'Not yet. BillKlaro can’t read uploaded documents, so use the bills already in your account: October 2026, July 2026 and June 2026.' },
  { q: 'Does Klari know my account?', a: 'Klari only sees the bill you are viewing in BillKlaro. It has no access to payments or your provider’s records.' },
]

export const SOURCES = {
  steps: [
    'Bring your actual bill and billing period.',
    'Note the charge or reading you want explained.',
    'Use your prepared question as a starting point.',
    'Ask for the applicable rate and calculation basis.',
  ],
  where: 'Use the contact details printed on your actual electricity bill and the official channels of your electricity provider.',
  links: [
    { label: 'ILPI: Understanding Your Bill', href: 'https://www.iliganlight.com/billing-concerns.php' },
    { label: 'Energy Regulatory Commission (ERC)', href: 'https://www.erc.gov.ph' },
  ],
  note: 'The legend printed on your bill, your provider’s official pages and regulator notices always take priority over general explanations in BillKlaro.',
}

export const CONCERNS = [
  { id: 'increase', label: 'Why did my bill increase?' },
  { id: 'consumption', label: 'How was consumption calculated?' },
  { id: 'charge', label: 'Can you explain a particular charge?' },
  { id: 'rate', label: 'Why did the rate change?' },
  { id: 'info', label: 'I need more billing information.' },
  { id: 'other', label: 'Other billing question' },
] as const
export type ConcernId = (typeof CONCERNS)[number]['id']

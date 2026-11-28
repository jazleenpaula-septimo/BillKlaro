import { useMemo, useState } from 'react'
import { HelpAside } from '../components/HelpAside'
import { Link } from 'react-router-dom'
import { FAQ, SOURCES, VOCAB } from '../data/knowledge'
import { Icon } from '../components/Icon'
import { Button, Card, Disclosure, EmptyState, LinkButton, Notice, PageHeader, useTitle } from '../components/ui'
import { ChatView } from '../klari/Chat'

const match = (q: string, ...s: string[]) => !q || s.some((x) => x.toLowerCase().includes(q.toLowerCase()))

function Search({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="search">
      <Icon name="search" size={20} />
      <label className="sr-only" htmlFor="q">{label}</label>
      <input id="q" type="search" value={value} placeholder={label} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><Icon name="x" size={20} /></button>}
    </div>
  )
}

export function GuidePage() {
  useTitle('Learning guide')
  const [q, setQ] = useState('')
  const faq = useMemo(() => FAQ.filter((f) => match(q, f.q, f.a)), [q])
  const voc = useMemo(() => VOCAB.filter((v) => match(q, v.term, v.def)), [q])
  const tiles = [
    { to: '/understand', icon: 'bolt', title: 'Understand your bill', text: 'What each charge generally means.' },
    { to: '/guide/vocabulary', icon: 'book', title: 'Billing vocabulary', text: 'kWh, rate, billing period and more.' },
    { to: '/guide/faq', icon: 'question', title: 'Common questions', text: 'Quick answers about your bill.' },
    { to: '/guide/sources', icon: 'external', title: 'Official information', text: 'Where to check and what to bring.' },
  ]
  return (
    <>
      <PageHeader icon="book" title="Learning Guide" eyebrow="A little knowledge. A lot more clarity." lead="Start with your total, then look at consumption and each charge." />
      <Search value={q} onChange={setQ} label="Search the guide" />
      {q ? (
        <div className="results" aria-live="polite">
          <p className="muted small">{faq.length + voc.length} result{faq.length + voc.length === 1 ? '' : 's'} for “{q}”</p>
          {faq.length + voc.length === 0 && <EmptyState icon="search" title="Nothing matches yet" action={<Button variant="secondary" onClick={() => setQ('')}>Clear search</Button>}>Try a shorter word, such as “rate” or “kWh”.</EmptyState>}
          {voc.length > 0 && <><h2 className="h3">Vocabulary</h2><dl className="vocab">{voc.map((v) => <div key={v.term}><dt>{v.term}</dt><dd>{v.def}</dd></div>)}</dl></>}
          {faq.length > 0 && <><h2 className="h3">Questions</h2><div className="disclosures">{faq.map((f) => <Disclosure key={f.q} title={f.q} defaultOpen>{f.a}</Disclosure>)}</div></>}
        </div>
      ) : (
        <ul className="cards2">
          {tiles.map((t) => (
            <li key={t.to}>
              <Link to={t.to} className="infocard">
                <span className="row__icon"><Icon name={t.icon} size={22} /></span>
                <b>{t.title}</b><span className="muted">{t.text}</span>
                <span className="infocard__more">Open<Icon name="right" size={16} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function FaqPage() {
  useTitle('Common questions')
  const [q, setQ] = useState('')
  const list = FAQ.filter((f) => match(q, f.q, f.a))
  return (
    <>
      <PageHeader title="Common Questions" eyebrow="Questions worth asking" back={{ to: '/guide', label: 'Learning guide' }} />
      <div className="narrow">
        <Search value={q} onChange={setQ} label="Search questions" />
        {list.length === 0 ? <EmptyState icon="search" title="No matching questions" action={<Button variant="secondary" onClick={() => setQ('')}>Clear search</Button>}>Try different words, or ask Klari.</EmptyState>
          : <div className="disclosures">{list.map((f, i) => <Disclosure key={f.q} title={f.q} defaultOpen={!!q || i === 0}>{f.a}</Disclosure>)}</div>}
        <LinkButton to="/questions/new" block icon="edit">Prepare a Question</LinkButton>
        <HelpAside questions={['Why did my bill increase?', 'What is a kWh?', 'Can I pay with GCash?']} />
      </div>
    </>
  )
}

export function VocabularyPage() {
  useTitle('Billing vocabulary')
  const [q, setQ] = useState('')
  const list = VOCAB.filter((v) => match(q, v.term, v.def))
  return (
    <>
      <PageHeader title="Billing Vocabulary" eyebrow="Billing words, made simpler" back={{ to: '/guide', label: 'Learning guide' }} />
      <div className="narrow">
        <Search value={q} onChange={setQ} label="Search words" />
        {list.length === 0 ? <EmptyState icon="search" title="No matching words" action={<Button variant="secondary" onClick={() => setQ('')}>Clear search</Button>} />
          : <dl className="vocab">{list.map((v) => <div key={v.term}><dt>{v.term}</dt><dd>{v.def}</dd></div>)}</dl>}
        <LinkButton to="/understand" variant="secondary" block>Understand your bill</LinkButton>
        <HelpAside questions={['What is a kWh?', 'What is the system loss charge?', 'Did the rate change?']} />
      </div>
    </>
  )
}

export function SourcesPage() {
  useTitle('Official information')
  return (
    <>
      <PageHeader title="Official Information" eyebrow="Prepare for a useful conversation" back={{ to: '/guide', label: 'Learning guide' }} />
      <div className="narrow">
        <ol className="steps">
          {SOURCES.steps.map((s, i) => <li key={s}><span className="steps__n num">{i + 1}</span><span>{s}</span></li>)}
        </ol>
        <Card>
          <h2 className="h3">Where to check</h2>
          <p>{SOURCES.where}</p>
          <ul className="linklist">
            {SOURCES.links.map((l) => (
              <li key={l.href}><a href={l.href} target="_blank" rel="noopener noreferrer">{l.label}<Icon name="external" size={16} /><span className="sr-only"> (opens in a new tab)</span></a></li>
            ))}
          </ul>
        </Card>
        <Notice tone="info">{SOURCES.note}</Notice>
        <LinkButton to="/questions/new" block icon="edit">Prepare a Question</LinkButton>
        <HelpAside questions={['Prepare a question for my provider', 'Why did my bill increase?']} />
      </div>
    </>
  )
}

export function AskPage() {
  useTitle('Ask Klari')
  return (
    <div className="askpage">
      <h1 className="sr-only">Ask Klari</h1>
      <div className="askpage__chat"><ChatView variant="page" /></div>
      <aside className="askpage__side" aria-label="About Klari">
        <Card>
          <h2 className="h3">What Klari can do</h2>
          <ul className="ticks ticks--yes">
            <li>Explain each charge on your bill</li>
            <li>Show how consumption and the total are calculated</li>
            <li>Tell you if your bill, use or any charge went up or down</li>
            <li>Explain billing words like kWh and rate</li>
            <li>Point you to the right BillKlaro screen</li>
          </ul>
        </Card>
        <Card>
          <h2 className="h3">What Klari can’t do</h2>
          <ul className="ticks ticks--no">
            <li>See your payments or provider records</li>
            <li>Confirm whether a bill is correct</li>
            <li>Take payments or file complaints</li>
            <li>Talk or listen. Klari is text-only</li>
          </ul>
        </Card>
        <p className="muted small">Answers come from your bill and BillKlaro’s guide. Each answer is labelled with where it came from.</p>
      </aside>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { HelpAside } from '../components/HelpAside'
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom'
import { BILLS, CHARGES, RATE_REFERENCE, bill as findBill, compare, mon } from '../data/bills'
import { CompareBars, DeltaPill } from '../components/Charts'
import { Icon } from '../components/Icon'
import { Button, Card, LinkButton, Notice, PageHeader, Segmented, SelectField, Skeleton, useCountUp, useFakeLoad, useTitle } from '../components/ui'
import { kwh, peso, pesoDelta, pct, rate4 } from '../lib/format'
import { useAskKlari } from '../klari/hooks'

function Tabs() {
  return (
    <nav className="tabs tabs--links" aria-label="Comparison type">
      <NavLink to="/compare" end>Months</NavLink>
      <NavLink to="/compare/rate-reference">Rate reference</NavLink>
    </nav>
  )
}

type SortKey = 'order' | 'change' | 'percent'

export function ComparePage() {
  useTitle('Compare months')
  const ask = useAskKlari()
  const nav = useNavigate()
  const { loading, reload } = useFakeLoad(350)
  const [params] = useSearchParams()
  const pick = (k: string, d: string) => (findBill(params.get(k) ?? '') ? (params.get(k) as string) : d)
  // Defaults to the latest month against the one before it; links from Klari can preselect any two.
  const [fromId, setFromId] = useState(pick('from', BILLS[1].id))
  const [toId, setToId] = useState(pick('to', BILLS[0].id))
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [sort, setSort] = useState<SortKey>('order')
  const from = findBill(fromId)!, to = findBill(toId)!
  const same = fromId === toId
  const c = useMemo(() => compare(from, to), [from, to])
  const delta = useCountUp(Math.abs(c.delta), 600)

  const rows = [...c.rows].sort((a, b) => (sort === 'change' ? Math.abs(b.delta) - Math.abs(a.delta) : sort === 'percent' ? Math.abs(b.pct) - Math.abs(a.pct) : 0))
  const up = c.delta > 0

  return (
    <>
      <PageHeader icon="chart" title="Compare Months" eyebrow="Two months. A clearer picture." />
      <Tabs />
      <div className="pickers">
        <SelectField label="From" value={fromId} onChange={(e) => { setFromId(e.target.value); reload() }}>
          {BILLS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </SelectField>
        <button type="button" className="swapbtn" aria-label="Swap months" onClick={() => { setFromId(toId); setToId(fromId) }}><Icon name="swap" size={20} /></button>
        <SelectField label="To" value={toId} onChange={(e) => { setToId(e.target.value); reload() }}>
          {BILLS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </SelectField>
      </div>
      {c.grouped && !same && <p className="muted small">These two bills are itemised differently, so their charges are compared by group.</p>}

      {same ? (
        <Notice tone="warn" role="alert">Choose two different months to compare.</Notice>
      ) : loading ? (
        <div className="compare__top"><Skeleton h={110} r={16} /><Skeleton h={110} r={16} /><Skeleton h={110} r={16} /></div>
      ) : (
        <>
          <div className="compare__top">
            <Card><p className="muted">{from.label}</p><p className="monthfig num">{peso(from.total)}</p><p className="muted num">{kwh(from.kwh)}</p></Card>
            <Card tone="mint"><p className="muted">{to.label}</p><p className="monthfig num">{peso(to.total)}</p><p className="muted num">{kwh(to.kwh)}</p></Card>
            <Card tone={up ? 'rose' : 'mint'} className="deltacard">
              <p className={`deltacard__n num ${up ? 'up' : 'down'}`}><Icon name={up ? 'arrowUp' : 'arrowDown'} size={26} />{up ? '+' : '−'}{peso(delta)} <small>({pct(c.deltaPct)})</small></p>
              <p className="deltacard__text"><b>{to.label.split(' ')[0]} is {c.delta === 0 ? 'the same as' : up ? 'higher than' : 'lower than'} {from.label.split(' ')[0]}</b><span className="num">{c.kwhDelta >= 0 ? '+' : '−'}{Math.abs(c.kwhDelta)} kWh used</span></p>
            </Card>
          </div>

          <div className="btnrow">
            <Button icon="question" onClick={() => ask(`What changed between ${from.label.split(' ')[0]} and ${to.label.split(' ')[0]}?`)}>Ask Klari About This Change</Button>
            <LinkButton to={`/compare/what-changed?from=${from.id}&to=${to.id}`} variant="secondary" icon="info">What changed?</LinkButton>
            <LinkButton to={`/questions/new?concern=increase&from=${from.id}&to=${to.id}`} variant="secondary" icon="edit">Prepare a question</LinkButton>
          </div>

          <section className="section" aria-labelledby="comp">
            <div className="section__head">
              <h2 id="comp">Component comparison</h2>
              <div className="controls controls--seg">
                <Segmented<'chart' | 'table'> label="View" value={view} onChange={setView} options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} />
              </div>
            </div>
            <div className="compview" data-view={view}>
              <Card className="compview__chart"><CompareBars c={c} /></Card>
              <div className="compview__table">
                <div className="controls controls--end">
                  <SelectField label="Sort by" hideLabel value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="sortsel">
                    <option value="order">Sort: bill order</option><option value="change">Sort: largest change (₱)</option><option value="percent">Sort: largest change (%)</option>
                  </SelectField>
                </div>
                <div className="tablewrap">
                  <table className="table">
                    <caption className="sr-only">Charge amounts for {from.label} and {to.label}</caption>
                    <thead><tr><th scope="col">Charge</th><th scope="col" className="r">{from.label}</th><th scope="col" className="r">{to.label}</th><th scope="col" className="r">Change</th></tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id} onClick={() => nav(`/understand/${r.id}`)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/understand/${r.id}`) }}>
                          <th scope="row"><Link to={`/understand/${r.id}`}>{CHARGES[r.id].short}</Link></th>
                          <td className="r num">{peso(r.from)}</td><td className="r num">{peso(r.to)}</td>
                          <td className={`r num ${r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : ''}`}>{pesoDelta(r.delta)} <small>{pct(r.pct)}</small></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {/* Phones: the same rows as cards, because a four-column table does not fit. */}
                <ul className="cardrows">
                  {rows.map((r) => (
                    <li key={r.id}><Link to={`/understand/${r.id}`} className="cardrow">
                      <b>{CHARGES[r.id].short}</b>
                      <span className="num muted">{peso(r.from)} → {peso(r.to)}</span>
                      <span className={`num ${r.delta > 0 ? 'up' : 'down'}`}>{pesoDelta(r.delta)} · {pct(r.pct)}</span>
                    </Link></li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
          <p className="muted small">A higher amount does not by itself establish a billing error.</p>
        </>
      )}
    </>
  )
}

export function WhatChangedPage() {
  useTitle('What changed?')
  const ask = useAskKlari()
  const [params] = useSearchParams()
  const c = compare(findBill(params.get('from') ?? '') ?? BILLS[1], findBill(params.get('to') ?? '') ?? BILLS[0])
  const up = c.delta > 0
  const moved = c.rows.filter((r) => r.delta !== 0)
  const items = [
    { icon: 'chart', title: `Consumption: ${c.kwhDelta >= 0 ? '+' : '−'}${Math.abs(c.kwhDelta)} kWh`, text: `The comparison shows ${c.from.kwh} kWh in ${mon(c.from)} and ${c.to.kwh} kWh in ${mon(c.to)}.` },
    { icon: 'layers', title: moved.length === c.rows.length ? `All ${c.rows.length} charges changed` : `${moved.length} of ${c.rows.length} charges changed`, text: moved.map((r) => `${CHARGES[r.id].short.toLowerCase()} ${pesoDelta(r.delta).replace('.00', '')}`).join('; ').replace(/^./, (x) => x.toUpperCase()) + '.' + (c.grouped ? ' These bills are itemised differently, so charges are grouped.' : '') },
    { icon: 'info', title: 'What this does not tell us', text: 'These figures alone cannot show why your provider’s charges changed or whether a charge is correct.' },
  ]
  return (
    <>
      <PageHeader title="What Changed?" eyebrow={c.delta === 0 ? 'Your bill is the same.' : up ? 'Your bill is higher.' : 'Your bill is lower.'} lead="The comparison shows changes in consumption and selected charges." back={{ to: `/compare?from=${c.from.id}&to=${c.to.id}`, label: 'Compare months' }} />
      <div className="narrow">
        <Card tone={up ? 'rose' : 'mint'} className="changecard">
          <p className={`changecard__n num ${up ? 'up' : 'down'}`}>{pesoDelta(c.delta)} / {pct(c.deltaPct)}</p>
          <p className="num">{mon(c.from)} {peso(c.from.total)} → {mon(c.to)} {peso(c.to.total)}</p>
        </Card>
        <ul className="iconrows">
          {items.map((i) => (
            <li key={i.title}><Card className="iconrow"><span className="badgeicon"><Icon name={i.icon} size={24} /></span><div><h2 className="h3">{i.title}</h2><p>{i.text}</p></div></Card></li>
          ))}
        </ul>
        <div className="btnrow">
          <LinkButton to={`/questions/new?concern=increase&from=${c.from.id}&to=${c.to.id}`} icon="edit">Prepare a Question</LinkButton>
          <Button variant="secondary" icon="question" onClick={() => ask(`What changed between ${mon(c.from)} and ${mon(c.to)}?`)}>Ask Klari</Button>
          <LinkButton to={`/compare?from=${c.from.id}&to=${c.to.id}`} variant="secondary">Back to comparison</LinkButton>
        </div>
        <HelpAside questions={['Which charge changed the most?', 'Did my consumption go up?']} />
      </div>
    </>
  )
}

export function RateReferencePage() {
  useTitle('Rate reference')
  const ask = useAskKlari()
  const { june, july } = RATE_REFERENCE
  const d = +(july.total - june.total).toFixed(2)
  return (
    <>
      <PageHeader icon="chart" title="Rate reference comparison" eyebrow="See what’s changed between billing periods." />
      <Tabs />
      <div className="compare__top">
        {[june, july].map((m, i) => (
          <Card key={m.label} tone={i ? 'mint' : 'plain'}><p className="muted">{m.label}</p><p className="monthfig num">{peso(m.total)}</p><p className="muted num">{rate4(m.rate)} • {kwh(m.kwh)}</p></Card>
        ))}
        <Card tone="rose" className="deltacard">
          <p className="deltacard__n num up"><Icon name="arrowUp" size={26} />{pesoDelta(d)} <small>({pct((d / june.total) * 100)})</small></p>
          <p>Consumption is unchanged at 150 kWh.</p>
        </Card>
      </div>
      <div className="btnrow">
        <Button icon="question" onClick={() => ask('Did the rate change?')}>Ask Klari About This Change</Button>
        <LinkButton to="/questions/new?concern=rate" variant="secondary" icon="edit">Prepare a question</LinkButton>
      </div>
      <Notice tone="info">Rate information: supplied June–July residential reference figures. These estimates are separate from the October bill’s component rates. <DeltaPill value={d} text={`${rate4(july.rate - june.rate).replace('₱', '+₱')} rate change`} /></Notice>
    </>
  )
}

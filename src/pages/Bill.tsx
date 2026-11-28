import { useRef, useState, type DragEvent } from 'react'
import { HelpAside } from '../components/HelpAside'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { BILLS, CHARGES, earlierBill, laterBill, lineAmount, mon, type ChargeId } from '../data/bills'
import { Donut } from '../components/Charts'
import { Icon } from '../components/Icon'
import { Badge, Button, Card, EmptyState, IconButton, SelectField, LinkButton, Notice, PageHeader, Segmented, useCountUp, useTitle } from '../components/ui'
import { kwh, peso, pesoDelta } from '../lib/format'
import { useAskKlari, useBillFromQuery } from '../klari/hooks'
import { useApp } from '../state/AppState'

type SortKey = 'bill' | 'high' | 'name'

export function BillPage() {
  useTitle('My Bill')
  const bill = useBillFromQuery()
  const { setBillId } = useApp()
  const ask = useAskKlari()
  const [sort, setSort] = useState<SortKey>('bill')
  const [calc, setCalc] = useState(() => window.location.hash === '#calculation')
  const total = useCountUp(bill.total, 650)

  const lines = [...bill.lines].sort((a, b) =>
    sort === 'high' ? b.amount - a.amount : sort === 'name' ? CHARGES[a.id].label.localeCompare(CHARGES[b.id].label) : 0)
  const sum = bill.lines.reduce((a, l) => a + l.amount, 0)

  return (
    <>
      <PageHeader
        icon="bill" title="Bill Details" eyebrow={bill.kind === 'current' ? 'Current bill' : 'Earlier bill'}
        actions={<LinkButton to="/bill/upload" variant="secondary" icon="upload" size="sm">Upload Bill</LinkButton>}
      />
      <section className="monthpick" aria-label="Choose a bill">
        <div className="monthnav">
          <IconButton icon="left" label={earlierBill(bill) ? `Earlier month: ${earlierBill(bill).label}` : 'No earlier bill'} disabled={!earlierBill(bill)} onClick={() => { setBillId(earlierBill(bill).id) }} />
          <SelectField label="Month" hideLabel value={bill.id} onChange={(e) => { setBillId(e.target.value) }}>
            {BILLS.map((b) => <option key={b.id} value={b.id}>{b.label}{b.kind === 'current' ? ' (current)' : ''}</option>)}
          </SelectField>
          <IconButton icon="right" label={laterBill(bill) ? `Later month: ${laterBill(bill).label}` : 'No later bill'} disabled={!laterBill(bill)} onClick={() => { setBillId(laterBill(bill).id) }} />
        </div>
        <div className="monthstrip" role="group" aria-label="Total by month. Select a bar to open that month.">
          {[...BILLS].reverse().map((b) => (
            <button key={b.id} type="button" aria-pressed={b.id === bill.id} aria-label={`${b.label}: ${peso(b.total)}${b.kind === 'current' ? ' (current bill)' : ''}`} title={`${b.label} · ${peso(b.total)}${b.kind === 'current' ? ' · current bill' : ''}`}
              onClick={() => { setBillId(b.id) }}>
              <i style={{ ['--h' as string]: `${Math.max(14, Math.round((b.total / Math.max(...BILLS.map((x) => x.total))) * 56))}px` }} />
              <span>{mon(b).slice(0, 3)}</span>
              <em className="monthstrip__now" aria-hidden="true" style={{ visibility: b.kind === 'current' ? 'visible' : 'hidden' }} />
            </button>
          ))}
        </div>
      </section>

      <div className="split swap" key={bill.id}>
        <div className="split__main">
          <Card tone="mint" className="idcard">
            <div className="idcard__row">
              <h2>{bill.label}</h2>
              <Badge tone={bill.kind === 'current' ? 'solid' : 'neutral'}>{bill.kind === 'current' ? 'Current bill' : 'Earlier bill'}</Badge>
            </div>
            <p>{bill.account ?? 'Residential Customer •••• 0001'}</p>
          </Card>
          <div className="bigfigure">
            <p className="bigfigure__n num">{peso(total)}</p>
            <p className="muted">Total amount • <span className="num">{kwh(bill.kwh)}</span></p>
          </div>

          {bill.readings ? (
            <Card className="readings" id="calculation">
              <dl className="readings__list">
                <div><dt>Previous reading</dt><dd className="num">{kwh(bill.readings.previous)}</dd></div>
                <div><dt>Current reading</dt><dd className="num">{kwh(bill.readings.current)}</dd></div>
              </dl>
              <Button variant="secondary" block aria-expanded={calc} aria-controls="calc-panel" onClick={() => setCalc((c) => !c)}>
                How Was This Calculated?
              </Button>
              <div id="calc-panel" className={`expand${calc ? ' is-open' : ''}`} inert={!calc}>
                <div>
                <div className="calc">
                  <p><b>Consumption</b></p>
                  <p className="num">{bill.readings.current.toLocaleString('en-PH')} − {bill.readings.previous.toLocaleString('en-PH')} = <b>{kwh(bill.kwh)}</b></p>
                  {bill.generationRate && <><p><b>Generation</b></p><p className="num">{bill.kwh} kWh × ₱{bill.generationRate.toFixed(2)} = <b>{peso(lineAmount(bill, 'generation') ?? 0)}</b></p></>}
                  <p><b>Total</b></p>
                  <p className="num">{bill.lines.map((l) => peso(l.amount)).join(' + ')} = <b>{peso(sum)}</b></p>
                </div>
                </div>
              </div>
            </Card>
          ) : (
            <Notice>This bill doesn’t list meter readings. Open your October 2026 bill to see how consumption is worked out.</Notice>
          )}
          <Button block icon="question" onClick={() => ask(`Can you explain my ${bill.label} bill?`)}>Ask Klari</Button>
        </div>

        <div className="split__side">
          <Card className="chartcard">
            <h2>Where your bill goes</h2>
            <Donut bill={bill} size={188} />
          </Card>
        </div>
      </div>

      <section className="section" aria-labelledby="breakdown">
        <div className="section__head">
          <h2 id="breakdown">Billing breakdown</h2>
          <Segmented<SortKey> label="Sort charges" value={sort} onChange={setSort} options={[{ value: 'bill', label: 'Bill order' }, { value: 'high', label: 'Highest' }, { value: 'name', label: 'A–Z' }]} />
        </div>
        <ul className="rows">
          {lines.map((l) => (
            <li key={l.id}>
              <Link to={`/bill/charge/${l.id}?b=${bill.id}`} className="row">
                <span className="row__icon"><Icon name={CHARGES[l.id].icon} size={22} /></span>
                <span className="row__main">
                  <b>{CHARGES[l.id].label}</b>
                  <span className="row__bar" aria-hidden="true"><i style={{ width: `${(l.amount / bill.total) * 100}%` }} /></span>
                </span>
                <span className="row__amt num">{peso(l.amount)}<small className="muted">{((l.amount / bill.total) * 100).toFixed(0)}%</small></span>
                <Icon name="right" size={20} className="row__chev" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

export function ChargePage() {
  const { id } = useParams()
  const info = CHARGES[id as ChargeId]
  const bill = useBillFromQuery()
  const ask = useAskKlari()
  const nav = useNavigate()
  useTitle(info?.label ?? 'Charge')
  if (!info) return <Navigate to="/understand" replace />

  const amt = lineAmount(bill, info.id)
  const order = bill.lines.map((l) => l.id)
  const idx = order.indexOf(info.id)
  const prevBill = earlierBill(bill)
  const prevAmt = prevBill ? lineAmount(prevBill, info.id) : undefined
  const showTrend = amt !== undefined && prevAmt !== undefined && !!prevBill
  return (
    <>
      <PageHeader title={info.label} eyebrow="Understand this charge" back={{ to: amt === undefined ? '/understand' : `/bill?b=${bill.id}`, label: amt === undefined ? 'Understand your bill' : 'Bill details' }} />
      <div className="split">
        <div className="split__main">
          <Card tone="mint" className="chargehero">
            <span className="chargehero__icon"><Icon name={info.icon} size={30} /></span>
            <div>
              {amt !== undefined ? (
                <>
                  <p className="chargehero__amt num">{peso(amt)}</p>
                  <p className="muted">{bill.label} • {((amt / bill.total) * 100).toFixed(0)}% of the total</p>
                </>
              ) : (
                <p className="muted">Not itemised on the {bill.label} bill.</p>
              )}
            </div>
          </Card>
          <section className="prose">
            <h2>What it generally means</h2>
            <p>{info.meaning}</p>
            {amt !== undefined && info.id === 'generation' && bill.generationRate && (
              <p>On this bill: <span className="num">{bill.kwh} kWh × ₱{bill.generationRate.toFixed(2)} = {peso(amt)}</span>.</p>
            )}
            {amt !== undefined && info.id === 'generation' && !bill.generationRate && (
              <p>Average: <span className="num">{peso(amt)} ÷ {bill.kwh} kWh ≈ ₱{(amt / bill.kwh).toFixed(2)}/kWh</span>. This is an average across the whole charge, not a published rate.</p>
            )}
            {showTrend && (
              <p>{mon(prevBill!)}: <span className="num">{peso(prevAmt!)}</span> → {mon(bill)}: <span className="num">{peso(amt!)}</span>. Change: <b className={`num ${amt! > prevAmt! ? 'up' : 'down'}`}>{pesoDelta(amt! - prevAmt!)}</b>.</p>
            )}
          </section>
          <Notice tone="info"><b>Keep in mind.</b> {info.keep}</Notice>
          <div className="btnrow">
            <Button icon="question" onClick={() => ask(`What is the ${info.short.toLowerCase()} charge?`)}>Ask Klari about this charge</Button>
            <LinkButton to={`/bill?b=${bill.id}`} variant="secondary">Back to the bill</LinkButton>
          </div>
        </div>
        <div className="split__side">
          <Card>
            <h2 className="h3">Other charges</h2>
            <ul className="mini">
              {(idx >= 0 ? order : Object.keys(CHARGES)).filter((x) => x !== info.id).slice(0, 7).map((x) => (
                <li key={x}><button type="button" onClick={() => nav(`/bill/charge/${x}?b=${bill.id}`)}><Icon name={CHARGES[x as ChargeId].icon} size={20} />{CHARGES[x as ChargeId].label}<Icon name="right" size={16} /></button></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  )
}

export function UnderstandPage() {
  useTitle('Understand your bill')
  const ask = useAskKlari()
  return (
    <>
      <PageHeader title="Understand Your Bill" eyebrow="Every charge has a story." lead="Select a component to learn what it generally represents."
        back={{ to: '/guide', label: 'Learning guide' }}
        actions={<Button variant="secondary" icon="question" size="sm" onClick={() => ask('What is the total bill made of?')}>Ask Klari</Button>} />
      <ul className="cards3">
        {(Object.values(CHARGES)).map((c) => (
          <li key={c.id}>
            <Link to={`/understand/${c.id}`} className="infocard">
              <span className="row__icon"><Icon name={c.icon} size={22} /></span>
              <b>{c.label}</b>
              <span className="muted">{c.meaning}</span>
              <span className="infocard__more">Learn more<Icon name="right" size={16} /></span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted small">General descriptions only. Real bills label and group charges differently.</p>
    </>
  )
}

type UpState = { s: 'idle' } | { s: 'error'; msg: string } | { s: 'busy'; name: string } | { s: 'unavailable'; name: string }
const OK = ['application/pdf', 'image/jpeg', 'image/png']

export function UploadPage() {
  useTitle('Upload bill')
  const [st, setSt] = useState<UpState>({ s: 'idle' })
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { setBillId } = useApp()
  const nav = useNavigate()

  const take = (file?: File) => {
    if (!file) return
    if (!OK.includes(file.type)) return setSt({ s: 'error', msg: 'That file type isn’t supported. Choose a PDF, JPG or PNG.' })
    if (file.size > 5 * 1024 * 1024) return setSt({ s: 'error', msg: 'That file is larger than 5 MB. Choose a smaller file.' })
    // The file is deliberately never read or sent anywhere: document reading is not supported yet.
    setSt({ s: 'busy', name: file.name })
    window.setTimeout(() => setSt({ s: 'unavailable', name: file.name }), 1400)
  }
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]) }

  if (st.s === 'unavailable') {
    return (
      <>
        <PageHeader title="Upload Bill" eyebrow="Choose an included bill" back={{ to: '/bill', label: 'My Bill' }} />
        <Card className="resultcard">
          <EmptyState icon="info" title="We can’t read uploaded bills yet"
            action={<div className="btnrow btnrow--center"><Button onClick={() => { setBillId('oct-2026'); nav('/bill') }}>Open my October 2026 bill</Button><Button variant="secondary" onClick={() => setSt({ s: 'idle' })}>Choose another file</Button></div>}>
            “{st.name}” was not uploaded or stored. For now, use the bills already in your account and ask Klari about any charge.
          </EmptyState>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Upload Bill" eyebrow="Understand your electricity bill" lead="Add your electricity bill and ask Klari about the charges, consumption, rates, and calculations." back={{ to: '/bill', label: 'My Bill' }} />
      <div className="narrow">
        <div
          className={`drop${drag ? ' is-drag' : ''}${st.s === 'busy' ? ' is-busy' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
        >
          <span className="drop__icon">{st.s === 'busy' ? <span className="spinner spinner--lg" aria-hidden="true" /> : <Icon name="upload" size={30} />}</span>
          <h2 className="h3">{st.s === 'busy' ? `Checking ${st.name}…` : 'Upload your electricity bill'}</h2>
          <p className="muted">PDF, JPG or PNG · up to 5 MB</p>
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="sr-only" id="file" onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
          <Button variant="secondary" disabled={st.s === 'busy'} onClick={() => input.current?.click()}>Choose a file</Button>
          <p className="muted small">or drag and drop it here</p>
        </div>
        {st.s === 'error' && <Notice tone="error" role="alert">{st.msg}</Notice>}
        <Notice tone="info" icon="shield">Keep account details private when sharing a bill. Your file stays on your device and isn’t uploaded.</Notice>
        <div className="divider"><span>or</span></div>
        <Button variant="secondary" block icon="bill" onClick={() => { setBillId('oct-2026'); nav('/bill') }}>Use my October 2026 bill</Button>
        <HelpAside questions={['How do I upload a bill?', 'Can you explain my October bill?']} />
      </div>
    </>
  )
}

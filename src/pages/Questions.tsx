import { useMemo, useState } from 'react'
import { HelpAside } from '../components/HelpAside'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BILLS, CHARGES, RATE_REFERENCE, bill as findBill, lineAmount, type ChargeId } from '../data/bills'
import { CONCERNS, type ConcernId } from '../data/knowledge'
import { Icon } from '../components/Icon'
import { Badge, Button, Card, EmptyState, LinkButton, Modal, Notice, PageHeader, Pagination, SelectField, TextArea, useTitle } from '../components/ui'
import { kwh, peso, rate4 } from '../lib/format'
import { useApp } from '../state/AppState'

interface Draft { concern: ConcernId; from: string; to: string; billId: string; charge: ChargeId; extra: string }

export function buildQuestion(d: Draft): string {
  const a = findBill(d.from) ?? BILLS[1], b = findBill(d.to) ?? BILLS[0], bill = findBill(d.billId) ?? BILLS[0]
  const extra = d.extra.trim() ? ` ${d.extra.trim()}` : ''
  switch (d.concern) {
    case 'increase':
      return `Can you help explain why my bill ${b.total >= a.total ? 'increased' : 'changed'} from ${peso(a.total)} in ${a.label.split(' ')[0]} to ${peso(b.total)} in ${b.label.split(' ')[0]}? I would like to understand the changes in consumption from ${a.kwh} to ${b.kwh} kWh and in the billing charges.${extra}`
    case 'consumption':
      return bill.readings
        ? `How was the ${kwh(bill.kwh)} of consumption on my ${bill.label} bill calculated from the meter readings of ${kwh(bill.readings.previous)} and ${kwh(bill.readings.current)}?${extra}`
        : `How was the ${kwh(bill.kwh)} of consumption on my ${bill.label} bill determined? Could you share the meter readings and billing period used?${extra}`
    case 'charge': {
      const amt = lineAmount(bill, d.charge)
      return `Can you explain how the ${CHARGES[d.charge].label.toLowerCase()}${amt !== undefined ? ` of ${peso(amt)}` : ''} on my ${bill.label} bill was calculated, and which rate or basis applies?${extra}`
    }
    case 'rate':
      return `Why did the rate change from ${rate4(RATE_REFERENCE.june.rate)} in June to ${rate4(RATE_REFERENCE.july.rate)} in July for the same ${RATE_REFERENCE.july.kwh} kWh, and which charges does that rate include?${extra}`
    case 'info':
      return `Could you share the billing information I need to understand my charges, including the applicable rates, the billing period and the calculation basis?${extra}`
    default:
      return extra.trim()
  }
}

async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    try {
      const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'
      document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok
    } catch { return false }
  }
}

function useCopy() {
  const { toast } = useApp()
  return async (t: string) => {
    const ok = await copy(t)
    toast(ok ? 'Question copied' : 'Couldn’t copy. Select the text and copy it manually.', ok ? 'success' : 'error')
  }
}

const STEPS = ['Concern', 'Details', 'Review']

export function PrepareQuestionPage() {
  useTitle('Prepare a question')
  const [params] = useSearchParams()
  const nav = useNavigate()
  const { saveQuestion, toast, bill } = useApp()
  const pre = CONCERNS.find((c) => c.id === params.get('concern'))?.id
  const [step, setStep] = useState(pre ? 2 : 1)
  const [d, setD] = useState<Draft>({ concern: pre ?? 'increase', from: findBill(params.get('from') ?? '')?.id ?? BILLS[1].id, to: findBill(params.get('to') ?? '')?.id ?? BILLS[0].id, billId: bill.id, charge: 'generation', extra: '' })
  const [chosen, setChosen] = useState<boolean>(!!pre)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const picked = findBill(d.billId) ?? BILLS[0]

  const built = useMemo(() => buildQuestion(d), [d])
  const next = () => {
    setErr('')
    if (step === 1 && !chosen) return setErr('Choose the concern that best fits, or continue without a selection.')
    if (step === 2) {
      if (d.concern === 'increase' && d.from === d.to) return setErr('Choose two different months.')
      if (d.concern === 'other' && d.extra.trim().length < 10) return setErr('Write your question in a sentence or two (at least 10 characters).')
      setText(built); setEditing(false)
    }
    setStep((s) => s + 1)
  }
  const final = text
  const copyText = useCopy()
  const concernLabel = CONCERNS.find((c) => c.id === d.concern)?.label ?? 'Other billing question'

  return (
    <>
      <PageHeader title="Prepare a Question" eyebrow={`${step} of 3 · ${STEPS[step - 1]}`} back={{ to: '/questions', label: 'Prepared questions' }} />
      <ol className="stepper" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i + 1 === step ? 'is-now' : i + 1 < step ? 'is-done' : ''} aria-current={i + 1 === step ? 'step' : undefined}>
            <span className="stepper__dot num">{i + 1 < step ? <Icon name="check" size={16} /> : i + 1}</span><span>{s}</span>
          </li>
        ))}
      </ol>
      <div className="narrow">
        {step === 1 && (
          <fieldset className="choices">
            <legend><h2>What would you like to ask?</h2><span className="muted">Choose the concern that best fits.</span></legend>
            {CONCERNS.map((c) => (
              <label key={c.id} className={`choice${chosen && d.concern === c.id ? ' is-on' : ''}`}>
                <input type="radio" name="concern" checked={chosen && d.concern === c.id} onChange={() => { setChosen(true); setD((s) => ({ ...s, concern: c.id })) }} />
                <span className="choice__dot" aria-hidden="true" /><span>{c.label}</span>
              </label>
            ))}
            {err && <Notice tone="error" role="alert">{err}</Notice>}
          </fieldset>
        )}

        {step === 2 && (
          <div className="form">
            <h2>{concernLabel}</h2>
            {d.concern === 'increase' && (
              <div className="form__grid">
                <SelectField label="From" value={d.from} onChange={(e) => setD({ ...d, from: e.target.value })}>{BILLS.map((x) => <option key={x.id} value={x.id}>{x.label}{x.kind === 'current' ? ' (current)' : ''}</option>)}</SelectField>
                <SelectField label="To" value={d.to} onChange={(e) => setD({ ...d, to: e.target.value })}>{BILLS.map((x) => <option key={x.id} value={x.id}>{x.label}{x.kind === 'current' ? ' (current)' : ''}</option>)}</SelectField>
              </div>
            )}
            {(d.concern === 'consumption' || d.concern === 'charge') && (
              <div className="form__grid">
                <SelectField label="Bill" value={d.billId} onChange={(e) => { const nb = findBill(e.target.value)!; setD({ ...d, billId: nb.id, charge: nb.lines.some((l) => l.id === d.charge) ? d.charge : nb.lines[0].id }) }}>
                  {BILLS.map((b) => <option key={b.id} value={b.id}>{b.label}{b.kind === 'current' ? ' (current)' : ''}</option>)}
                </SelectField>
                {d.concern === 'charge' && (
                  <SelectField label="Charge" value={d.charge} onChange={(e) => setD({ ...d, charge: e.target.value as ChargeId })}>
                    {picked.lines.map((l) => <option key={l.id} value={l.id}>{CHARGES[l.id].label} · {peso(l.amount)}</option>)}
                  </SelectField>
                )}
              </div>
            )}
            {d.concern === 'rate' && <Notice tone="info">This uses the June → July residential reference rates: {rate4(RATE_REFERENCE.june.rate)} → {rate4(RATE_REFERENCE.july.rate)}.</Notice>}
            <TextArea
              label={d.concern === 'other' ? 'Your question' : 'Anything to add?'} optional={d.concern !== 'other'} rows={4} maxLength={240}
              value={d.extra} onChange={(e) => setD({ ...d, extra: e.target.value })} error={err && d.concern === 'other' ? err : undefined}
              hint={`${240 - d.extra.length} characters left`} placeholder={d.concern === 'other' ? 'Describe what you would like explained' : 'For example, the billing period on your actual bill'}
            />
            {err && d.concern !== 'other' && <Notice tone="error" role="alert">{err}</Notice>}
          </div>
        )}

        {step === 3 && (
          <div className="form">
            <h2>Review your suggested question</h2>
            <Card className="qcard">
              {editing ? <TextArea label="Edit your question" rows={6} value={text} onChange={(e) => setText(e.target.value)} /> : <p>{final}</p>}
            </Card>
            <p className="muted small">Nothing is sent to an electricity provider. Saved questions stay on this device.</p>
            <div className="btnrow">
              <Button variant="secondary" icon={editing ? 'check' : 'edit'} onClick={() => setEditing((e) => !e)}>{editing ? 'Done editing' : 'Edit Question'}</Button>
              <Button icon="bookmark" disabled={!final.trim()} onClick={() => { saveQuestion({ text: final.trim(), concern: concernLabel }); toast('Question saved'); nav('/questions') }}>Save Question</Button>
              <Button variant="secondary" icon="copy" disabled={!final.trim()} onClick={() => copyText(final)}>Copy Question</Button>
            </div>
            <LinkButton to="/compare" variant="ghost" icon="chart">Return to comparison</LinkButton>
          </div>
        )}

        <div className="wizardnav">
          {step > 1
            ? <Button variant="secondary" icon="left" onClick={() => { setErr(''); setStep((s) => s - 1) }}>Back</Button>
            : <Button variant="ghost" onClick={() => { setChosen(true); setD((s) => ({ ...s, concern: 'other' })); setErr(''); setStep(2) }}>Continue without a selection</Button>}
          {step < 3 && <Button onClick={next}>{step === 1 ? 'Continue' : 'Review question'}</Button>}
        </div>
        <HelpAside questions={['Why did my bill increase?', 'What is the generation charge?']} />
      </div>
    </>
  )
}

const PAGE = 4
export function SavedQuestionsPage() {
  useTitle('Prepared questions')
  const { saved, removeQuestion, toast } = useApp()
  const copyText = useCopy()
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<string | null>(null)
  const [del, setDel] = useState<string | null>(null)
  const pages = Math.max(1, Math.ceil(saved.length / PAGE))
  const cur = Math.min(page, pages)
  const items = saved.slice((cur - 1) * PAGE, cur * PAGE)
  const openQ = saved.find((s) => s.id === open)

  return (
    <>
      <PageHeader icon="list" title="Prepared Questions" eyebrow="Your prepared question" lead="Keep your prepared questions together for your next conversation."
        actions={<LinkButton to="/questions/new" icon="plus" size="sm">Prepare Another</LinkButton>} />
      {saved.length === 0 ? (
        <Card><EmptyState icon="list" title="No prepared questions yet" action={<LinkButton to="/questions/new">Prepare a question</LinkButton>}>Write a clear question about your bill, then save it here to take to your provider.</EmptyState></Card>
      ) : (
        <>
          <ul className="qlist">
            {items.map((s) => (
              <li key={s.id}>
                <Card className="qitem">
                  <div className="qitem__meta"><Badge>{s.concern}</Badge><time className="muted small">{new Date(s.at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</time></div>
                  <p className="qitem__text">{s.text}</p>
                  <div className="btnrow">
                    <Button size="sm" onClick={() => setOpen(s.id)}>Open Question</Button>
                    <Button size="sm" variant="secondary" icon="copy" onClick={() => copyText(s.text)}>Copy</Button>
                    <Button size="sm" variant="ghost" icon="trash" onClick={() => setDel(s.id)} aria-label="Delete question">Delete</Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <Pagination page={cur} pages={pages} onChange={setPage} />
        </>
      )}
      <Modal open={!!openQ} onClose={() => setOpen(null)} title="Your prepared question"
        actions={<><Button block icon="copy" onClick={() => copyText(openQ?.text ?? '')}>Copy Question</Button><Button block variant="secondary" onClick={() => setOpen(null)}>Close</Button></>}>
        <p>{openQ?.text}</p>
      </Modal>
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete this question?"
        actions={<><Button block variant="danger" onClick={() => { if (del) removeQuestion(del); setDel(null); toast('Question deleted', 'info') }}>Delete</Button><Button block variant="secondary" onClick={() => setDel(null)}>Keep it</Button></>}>
        <p>This removes it from this device. It can’t be undone.</p>
      </Modal>
    </>
  )
}

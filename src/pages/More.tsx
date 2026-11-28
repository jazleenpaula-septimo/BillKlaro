import { useEffect, useState, type FormEvent } from 'react'
import { HelpAside } from '../components/HelpAside'
import { Link, isRouteErrorResponse, useNavigate, useRouteError } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { Badge, Button, Card, EmptyState, IconButton, LinkButton, Modal, Notice, PageHeader, Segmented, TextField, useTitle } from '../components/ui'
import { useKlari } from '../klari/useKlari'
import { load, save } from '../lib/storage'
import { useApp } from '../state/AppState'

type Size = '100' | '112.5' | '125'
const applySize = (s: Size) => { document.documentElement.style.fontSize = `${s}%` }
export const restoreTextSize = () => applySize(load<Size>('bk.size', '100'))

function GRow({ to, icon, title, text, onClick, danger }: { to?: string; icon: string; title: string; text?: string; onClick?: () => void; danger?: boolean }) {
  const inner = (
    <>
      <span className="row__icon"><Icon name={icon} size={22} /></span>
      <span className="row__main"><b>{title}</b>{text && <span className="muted">{text}</span>}</span>
      <Icon name="right" size={20} className="row__chev" />
    </>
  )
  const cls = `grow${danger ? ' grow--danger' : ''}`
  return to ? <Link to={to} className={cls}>{inner}</Link> : <button type="button" className={cls} onClick={onClick}>{inner}</button>
}

export function MorePage() {
  useTitle('More')
  const { user, signIn, setConfirmSignOut, saved, toast, online } = useApp()
  const { clear } = useKlari()
  const [edit, setEdit] = useState(false)
  const [size, setSize] = useState<Size>(() => load<Size>('bk.size', '100'))
  const [wipe, setWipe] = useState(false)
  const guest = !user || user.first === 'Guest'
  const fullName = guest ? 'Guest' : `${user!.first} ${user!.last}`.trim()

  const [f, setF] = useState({ first: user?.first ?? '', last: user?.last ?? '', mobile: user?.mobile ?? '' })
  const [err, setErr] = useState('')
  const saveProfile = (e: FormEvent) => {
    e.preventDefault()
    if (!f.first.trim()) return setErr('Enter your first name.')
    signIn({ ...(user ?? { email: '' }), first: f.first.trim(), last: f.last.trim(), mobile: f.mobile.trim() } as NonNullable<typeof user>)
    setEdit(false); setErr(''); toast('Profile updated')
  }

  return (
    <>
      <PageHeader icon="sliders" title="More" eyebrow="Help, preferences & information" />
      <div className="settings">
        <div className="settings__col">
          <Card className="profile">
            <span className="avatar avatar--lg" aria-hidden="true">{user?.first?.[0]?.toUpperCase() ?? 'G'}</span>
            <div className="profile__main">
              <h2>{fullName}</h2>
              <p className="muted" title={user?.email || undefined}>{user?.email || 'Guest session'}</p>
              <Badge tone="neutral">Residential customer</Badge>
            </div>
            {!guest && <IconButton icon="edit" label="Edit profile" onClick={() => setEdit(true)} />}
          </Card>

          <section aria-labelledby="help">
            <h2 id="help" className="h3 sectiontitle">Help</h2>
            <div className="group">
              <GRow to="/ask" icon="question" title="Ask Klari" text="Questions about your bill" />
              <GRow to="/guide" icon="book" title="Learning guide" text="Charges, vocabulary and sources" />
              <GRow to="/guide/faq" icon="info" title="Common questions" text="Quick answers" />
              <GRow to="/questions" icon="list" title="Prepared questions" text={saved.length ? `${saved.length} saved` : 'None saved yet'} />
            </div>
          </section>

          <section aria-labelledby="about">
            <h2 id="about" className="h3 sectiontitle">About</h2>
            <div className="group">
              <GRow to="/more/intro" icon="sparkle" title="How BillKlaro works" text="Understand. Compare. Clarify." />
              <GRow to="/more/offline" icon="wifiOff" title="Working offline" text={online ? 'You’re online' : 'You’re offline right now'} />
            </div>
          </section>
        </div>

        <div className="settings__col">
          <section aria-labelledby="prefs">
            <h2 id="prefs" className="h3 sectiontitle">Preferences</h2>
            <div className="group">
              <div className="prefrow">
                <div className="prefrow__text"><b>Text size</b><span>Applies across BillKlaro</span></div>
                <Segmented<Size> label="Text size" value={size} onChange={(s) => { setSize(s); save('bk.size', s); applySize(s) }}
                  options={[{ value: '100', label: 'Default' }, { value: '112.5', label: 'Large' }, { value: '125', label: 'Larger' }]} />
              </div>
              <div className="prefrow">
                <div className="prefrow__text"><b>Motion</b><span>Follows your device’s “reduce motion” setting</span></div>
                <Badge>Automatic</Badge>
              </div>
            </div>
          </section>

          <section aria-labelledby="data">
            <h2 id="data" className="h3 sectiontitle">Your data on this device</h2>
            <div className="group">
              <GRow icon="trash" title="Clear Klari history" text="Remove the conversation from this device" onClick={() => { clear(); toast('Klari conversation cleared') }} />
              <GRow icon="refresh" title="Reset everything" text="Delete your profile, saved questions and preferences" onClick={() => setWipe(true)} danger />
            </div>
          </section>

          <Card className="aboutcard">
            <p><b>BillKlaro with Klari</b></p>
            <p className="muted small">An independent service for residential electricity customers in Iligan City. Not affiliated with ILPI or any electricity provider.</p>
          </Card>
          <Button variant="danger" block icon="logout" onClick={() => setConfirmSignOut(true)}>Sign out</Button>
        </div>
      </div>

      <Modal open={edit} onClose={() => setEdit(false)} title="Edit profile">
        <form className="form" onSubmit={saveProfile} noValidate>
          <TextField label="First name" value={f.first} error={err} onChange={(e) => setF({ ...f, first: e.target.value })} />
          <TextField label="Last name" value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} />
          <TextField label="Mobile number" type="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} />
          <div className="modal__actions"><Button type="submit" block>Save changes</Button><Button type="button" variant="secondary" block onClick={() => setEdit(false)}>Cancel</Button></div>
        </form>
      </Modal>
      <Modal open={wipe} onClose={() => setWipe(false)} title="Reset everything?"
        actions={<><Button variant="danger" block onClick={() => { Object.keys(localStorage).filter((k) => k.startsWith('bk.')).forEach((k) => localStorage.removeItem(k)); window.location.assign('/') }}>Reset and restart</Button><Button variant="secondary" block onClick={() => setWipe(false)}>Cancel</Button></>}>
        <p>This deletes your profile, saved questions, Klari conversation and preferences from this device, then restarts BillKlaro.</p>
      </Modal>
    </>
  )
}

export function IntroPage() {
  useTitle('How BillKlaro works')
  const nav = useNavigate()
  const steps = [
    { n: '01', icon: 'bolt', to: '/understand', t: 'Learn each charge', d: 'Tap any part of your bill for a plain-language explanation.', cta: 'See the charges' },
    { n: '02', icon: 'chart', to: '/compare', t: 'See the difference', d: 'Compare any two months: totals, consumption and itemised charges.', cta: 'Compare months' },
    { n: '03', icon: 'edit', to: '/questions/new', t: 'Prepare your question', d: 'Review and edit a clear question before asking your service provider.', cta: 'Prepare a question' },
  ]
  const done = () => save('bk.intro', true)
  return (
    <>
      <PageHeader icon="sparkle" title="A little clarity goes a long way" eyebrow="Understand. Compare. Clarify." lead="Three steps to make sense of your electricity bill. Start anywhere." />
      <ol className="onboard">
        {steps.map((s) => (
          <li key={s.n}>
            <Link to={s.to} className="step" onClick={done}>
              <span className="step__top"><span className="step__icon"><Icon name={s.icon} size={24} /></span><span className="step__n num">{s.n}</span></span>
              <h2 className="step__t">{s.t}</h2>
              <p className="step__d">{s.d}</p>
              <span className="step__cta">{s.cta}<Icon name="right" size={16} /></span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="onboard__foot">
        <Notice tone="info" icon="shield">BillKlaro explains your bill. It doesn’t process payments or contact your provider, so use your provider’s official channels for those.</Notice>
        <Button onClick={() => { done(); nav('/') }}>Start exploring</Button>
      </div>
    </>
  )
}

export function OfflinePage() {
  useTitle('Working offline')
  const { online } = useApp()
  const [, tick] = useState(0)
  useEffect(() => { const t = window.setInterval(() => tick((n) => n + 1), 2000); return () => window.clearInterval(t) }, [])
  return (
    <>
      <PageHeader title="Working offline" eyebrow="No connection needed" back={{ to: '/more', label: 'More' }} />
      <div className="narrow">
        <Card><EmptyState icon="wifiOff" title={online ? 'You’re online' : 'You’re offline'}>
          BillKlaro keeps your bills, Klari and your saved questions on this device, so they keep working without a connection. Only links to external websites, such as official sources, need the internet.
        </EmptyState></Card>
        <Button block variant="secondary" icon="refresh" onClick={() => window.location.reload()}>Check again</Button>
        <HelpAside questions={['What can you do?', 'How do I compare months?']} />
      </div>
    </>
  )
}

export function NotFoundPage() {
  useTitle('Page not found')
  return (
    <>
      <PageHeader title="We can’t find that page" />
      <Card><EmptyState icon="search" title="This page doesn’t exist" action={<div className="btnrow btnrow--center"><LinkButton to="/">Back to Home</LinkButton><LinkButton to="/guide" variant="secondary">Learning guide</LinkButton></div>}>The link may be out of date. Try one of these instead.</EmptyState></Card>
    </>
  )
}

export function ErrorPage() {
  const err = useRouteError()
  useTitle('Something went wrong')
  const msg = isRouteErrorResponse(err) ? `${err.status} ${err.statusText}` : 'An unexpected error occurred.'
  return (
    <div className="auth__main" role="alert">
      <Card className="auth__card">
        <EmptyState icon="alert" title="Something went wrong" action={<div className="btnrow btnrow--center"><Button onClick={() => window.location.reload()} icon="refresh">Try again</Button><LinkButton to="/" variant="secondary">Back to Home</LinkButton></div>}>
          {msg} Your saved questions are safe on this device.
        </EmptyState>
      </Card>
    </div>
  )
}

import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Logo, Mark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { Button, Checkbox, LinkButton, Modal, Notice, TextField, useTitle } from '../components/ui'
import { TERMS, TERMS_UPDATED } from '../data/terms'
import { useApp } from '../state/AppState'
import { load, save } from '../lib/storage'
import type { User } from '../state/AppState'

type Profile = User

const landing = () => (load('bk.intro', false) ? '/' : '/more/intro')
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MOBILE = /^(\+?63|0)9\d{9}$/

function AuthFrame({ children, back }: { children: React.ReactNode; back?: string }) {
  return (
    <div className="auth">
      <aside className="auth__brand" aria-hidden="true">
        <Logo size={40} withKlari />
        <h2>Understand your electricity bill.</h2>
        <ul>
          <li><Icon name="book" size={22} /><span><b>Understand your bill</b>See what each charge means.</span></li>
          <li><Icon name="chart" size={22} /><span><b>Compare billing periods</b>Understand what changed.</span></li>
          <li><Icon name="question" size={22} /><span><b>Meet Klari</b>Ask about charges, consumption and calculations.</span></li>
        </ul>
        <p>For residential electricity customers in Iligan City.</p>
      </aside>
      <main className="auth__main" id="main">
        <div className="auth__card">
          {back && <Link to={back} className="auth__back"><Icon name="left" size={18} />Back</Link>}
          <div className="auth__mobilelogo"><Logo size={34} withKlari /></div>
          {children}
        </div>
      </main>
    </div>
  )
}

export function Landing() {
  useTitle('Welcome')
  const { user, signIn } = useApp()
  if (user) return <Navigate to={landing()} replace />
  return (
    <AuthFrame>
      <p className="eyebrow">BillKlaro with Klari</p>
      <h1 className="auth__h1">Understand your electricity bill.</h1>
      <p className="lead">Clear explanations, useful comparisons, and a billing assistant that helps you ask better questions.</p>
      <div className="stack">
        <LinkButton to="/sign-in" block>Sign in</LinkButton>
        <LinkButton to="/sign-up" variant="secondary" block>Create an account</LinkButton>
        <Button variant="ghost" block onClick={() => signIn({ first: 'Guest', last: '', email: '' })}>Continue as guest</Button>
      </div>
      <ul className="featurelist">
        <li><Icon name="book" size={24} /><div><b>Understand your bill</b><span>See what each charge means.</span></div></li>
        <li><Icon name="chart" size={24} /><div><b>Compare billing periods</b><span>Understand what changed.</span></div></li>
        <li><Icon name="question" size={24} /><div><b>Meet Klari</b><span>Ask about charges, consumption, and calculations.</span></div></li>
      </ul>
      <p className="muted small">For residential electricity customers in Iligan City.</p>
    </AuthFrame>
  )
}

export function SignIn() {
  useTitle('Sign in')
  const { signIn, user, toast } = useApp()
  const profile = load<Profile | null>('bk.signup', null)
  const [email, setEmail] = useState(profile?.email ?? '')
  const [pw, setPw] = useState('')
  const [errs, setErrs] = useState<{ email?: string; pw?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={landing()} replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errs = {}
    if (!email.trim() && !pw) next.form = 'Enter your email address and password.'
    else {
      if (!email.trim()) next.email = 'Enter your email address.'
      else if (!EMAIL.test(email.trim())) next.email = 'Enter a valid email address, like name@example.com.'
      if (!pw) next.pw = 'Enter your password.'
    }
    setErrs(next)
    if (Object.keys(next).length) return
    setBusy(true)
    window.setTimeout(() => {
      const known = profile && profile.email.toLowerCase() === email.trim().toLowerCase() ? profile : null
      const token = email.split('@')[0].split(/[._-]+/)[0]
      const first = known?.first ?? (token.charAt(0).toUpperCase() + token.slice(1))
      signIn({ ...(known ?? { last: '' }), first, email: email.trim() })
      toast(`Welcome back, ${first}`)
    }, 700)
  }

  return (
    <AuthFrame back="/welcome">
      <h1 className="auth__h1">Welcome back</h1>
      <p className="lead">Sign in to continue to BillKlaro.</p>
      <form className="form" onSubmit={submit} noValidate>
        {errs.form && <Notice tone="error" role="alert">{errs.form}</Notice>}
        <TextField label="Email address" type="email" autoComplete="email" inputMode="email" value={email} error={errs.email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Password" type="password" autoComplete="current-password" value={pw} error={errs.pw} onChange={(e) => setPw(e.target.value)} />
        <Button type="submit" block loading={busy}>Sign in</Button>
      </form>
      <p className="center muted">New here? <Link to="/sign-up">Create an account</Link></p>
    </AuthFrame>
  )
}

export function SignUp() {
  useTitle('Create account')
  const { user } = useApp()
  const nav = useNavigate()
  const [f, setF] = useState({ first: '', middle: '', last: '', email: '', mobile: '', pw: '', pw2: '' })
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState('')
  const [busy, setBusy] = useState(false)
  const [agree, setAgree] = useState(false)
  const [termsOpen, setTermsOpen] = useState(false)
  if (user) return <Navigate to={landing()} replace />
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n: Record<string, string> = {}
    if (!f.first.trim()) n.first = 'Enter your first name.'
    if (!f.last.trim()) n.last = 'Enter your last name.'
    if (!f.email.trim()) n.email = 'Enter your email address.'
    else if (!EMAIL.test(f.email.trim())) n.email = 'Enter a valid email address, like name@example.com.'
    if (!f.mobile.trim()) n.mobile = 'Enter your mobile number.'
    else if (!MOBILE.test(f.mobile.replace(/[\s-]/g, ''))) n.mobile = 'Use a Philippine mobile number, like 0917 123 4567.'
    if (!f.pw) n.pw = 'Create a password.'
    else if (f.pw.length < 8) n.pw = 'Use at least 8 characters for your password.'
    if (!f.pw2) n.pw2 = 'Confirm your password.'
    const mismatch = f.pw && f.pw2 && f.pw !== f.pw2
    if (mismatch) n.pw2 = 'Passwords don’t match.'
    if (!agree) n.terms = 'Please accept the Terms & Conditions to continue.'
    setErrs(n)
    const missing = ['first', 'last', 'email', 'mobile', 'pw', 'pw2'].some((k) => !f[k as keyof typeof f])
    setBanner(missing ? 'Complete all fields before continuing.' : mismatch ? 'Your passwords don’t match. Please enter them again.' : '')
    if (Object.keys(n).length) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    setBusy(true)
    window.setTimeout(() => { save('bk.signup', { first: f.first.trim(), middle: f.middle.trim(), last: f.last.trim(), email: f.email.trim(), mobile: f.mobile.trim() } satisfies Profile); nav('/sign-up/done', { replace: true }) }, 800)
  }

  return (
    <AuthFrame back="/welcome">
      <h1 className="auth__h1">Create your account</h1>
      <p className="lead">Get started with BillKlaro and Klari.</p>
      <form className="form" onSubmit={submit} noValidate>
        {banner && <Notice tone="error" role="alert">{banner}</Notice>}
        <div className="form__grid">
          <TextField label="First name" autoComplete="given-name" value={f.first} error={errs.first} onChange={set('first')} />
          <TextField label="Middle name" optional autoComplete="additional-name" value={f.middle} onChange={set('middle')} />
          <TextField label="Last name" autoComplete="family-name" value={f.last} error={errs.last} onChange={set('last')} />
          <TextField label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" value={f.mobile} error={errs.mobile} onChange={set('mobile')} />
        </div>
        <TextField label="Email address" type="email" autoComplete="email" inputMode="email" value={f.email} error={errs.email} onChange={set('email')} />
        <div className="form__grid">
          <TextField label="Password" type="password" autoComplete="new-password" value={f.pw} error={errs.pw} hint="Use at least 8 characters for your password." onChange={set('pw')} />
          <TextField label="Confirm password" type="password" autoComplete="new-password" value={f.pw2} error={errs.pw2} onChange={set('pw2')} />
        </div>
        <Checkbox checked={agree} onChange={(v) => { setAgree(v); if (v) setErrs((e) => ({ ...e, terms: '' })) }} error={errs.terms}>
          I agree to the{' '}
          <button type="button" className="textlink" onClick={(e) => { e.preventDefault(); setTermsOpen(true) }}>Terms &amp; Conditions</button>.
        </Checkbox>
        <Button type="submit" block loading={busy}>Sign up</Button>
      </form>
      <Modal
        open={termsOpen} onClose={() => setTermsOpen(false)} title="Terms & Conditions" size="lg"
        actions={<>
          <Button block onClick={() => { setAgree(true); setErrs((e) => ({ ...e, terms: '' })); setTermsOpen(false) }}>I agree</Button>
          <Button variant="secondary" block onClick={() => setTermsOpen(false)}>Close</Button>
        </>}
      >
        <p className="terms__meta">Last updated {TERMS_UPDATED}</p>
        <div className="terms" tabIndex={0} aria-label="Terms and conditions text" ref={(el) => { if (el) el.scrollTop = 0 }}>
          {TERMS.map((t, i) => (
            <section key={t.title}>
              <h3><span className="num">{i + 1}.</span> {t.title}</h3>
              <p>{t.text}</p>
            </section>
          ))}
        </div>
      </Modal>
      <p className="center muted">Already have an account? <Link to="/sign-in">Sign in</Link></p>
    </AuthFrame>
  )
}

export function SignUpDone() {
  useTitle('Welcome')
  return (
    <AuthFrame>
      <div className="done">
        <span className="done__icon"><Mark size={56} /></span>
        <h1 className="auth__h1">Welcome to BillKlaro</h1>
        <p className="lead">Continue to sign in and explore your bills with Klari.</p>
        <LinkButton to="/sign-in" block icon="check">Continue to sign in</LinkButton>
      </div>
    </AuthFrame>
  )
}

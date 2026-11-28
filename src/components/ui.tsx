import {
  forwardRef, useCallback, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { useApp } from '../state/AppState'

/* ───────── Buttons ───────── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; block?: boolean; loading?: boolean; icon?: string; size?: 'md' | 'sm'
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'primary', block, loading, icon, size = 'md', className = '', children, disabled, ...rest }, ref,
) {
  return (
    <button
      ref={ref} {...rest} disabled={disabled || loading} aria-busy={loading || undefined}
      className={`btn btn--${variant} btn--${size}${block ? ' btn--block' : ''}${loading ? ' is-loading' : ''} ${className}`}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={20} /> : null}
      <span>{children}</span>
    </button>
  )
})

export function LinkButton({ variant = 'primary', block, icon, size = 'md', className = '', children, ...rest }: LinkProps & { variant?: Variant; block?: boolean; icon?: string; size?: 'md' | 'sm' }) {
  return (
    <Link {...rest} className={`btn btn--${variant} btn--${size}${block ? ' btn--block' : ''} ${className}`}>
      {icon ? <Icon name={icon} size={20} /> : null}
      <span>{children}</span>
    </Link>
  )
}

export function IconButton({ icon, label, className = '', ...rest }: { icon: string; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={`iconbtn ${className}`} aria-label={label} title={label}>
      <Icon name={icon} size={22} />
    </button>
  )
}

/* ───────── Surfaces ───────── */
export function Card({ tone = 'plain', className = '', children, ...rest }: { tone?: 'plain' | 'mint' | 'rose' | 'amber'; className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`card card--${tone} ${className}`}>{children}</div>
}

export function PageHeader({ title, lead, eyebrow, actions, back, icon }: { title: string; lead?: ReactNode; eyebrow?: string; actions?: ReactNode; back?: { to: string; label: string }; icon?: string }) {
  return (
    <header className="pagehead">
      <div className="pagehead__row">
        <div className="pagehead__id">
          {back ? (
            <Link className="pagehead__backbtn" to={back.to} aria-label={`Back to ${back.label}`} title={`Back to ${back.label}`}><Icon name="left" size={22} /></Link>
          ) : icon ? (
            <span className="pagehead__icon" aria-hidden="true"><Icon name={icon} size={24} /></span>
          ) : null}
          <div className="pagehead__text">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1>{title}</h1>
          </div>
        </div>
        {actions && <div className="pagehead__actions">{actions}</div>}
      </div>
      {lead && <p className="lead">{lead}</p>}
    </header>
  )
}

export function Badge({ tone = 'mint', children }: { tone?: 'mint' | 'rose' | 'neutral' | 'amber' | 'solid'; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>
}

export function Notice({ tone = 'info', icon, children, role }: { tone?: 'info' | 'warn' | 'error' | 'success'; icon?: string; children: ReactNode; role?: 'alert' | 'status' }) {
  const ic = icon ?? { info: 'info', warn: 'alert', error: 'alert', success: 'checkCircle' }[tone]
  return <div className={`notice notice--${tone}`} role={role}><Icon name={ic} size={20} /><div>{children}</div></div>
}

export function EmptyState({ icon, title, children, action }: { icon: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty__icon"><Icon name={icon} size={28} /></span>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  )
}

export function Skeleton({ h = 20, w = '100%', r = 8 }: { h?: number; w?: number | string; r?: number }) {
  return <span className="skeleton" style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />
}

/* ───────── Forms ───────── */
interface FieldShell { label: string; hint?: string; error?: string; optional?: boolean }
export const TextField = forwardRef<HTMLInputElement, FieldShell & InputHTMLAttributes<HTMLInputElement>>(function TextField(
  { label, hint, error, optional, id, type = 'text', ...rest }, ref,
) {
  const auto = useId()
  const fid = id ?? auto
  const [show, setShow] = useState(false)
  const isPw = type === 'password'
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={fid}>{label}{optional && <span className="field__opt"> (optional)</span>}</label>
      <div className="field__box">
        <input
          ref={ref} id={fid} type={isPw && show ? 'text' : type}
          aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-e` : hint ? `${fid}-h` : undefined} {...rest}
        />
        {isPw && (
          <button type="button" className="field__toggle" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
            <Icon name={show ? 'eyeOff' : 'eye'} size={20} />
          </button>
        )}
      </div>
      {error ? <p id={`${fid}-e`} className="field__error" role="alert"><Icon name="alert" size={16} />{error}</p>
        : hint ? <p id={`${fid}-h`} className="field__hint">{hint}</p> : null}
    </div>
  )
})

export const TextArea = forwardRef<HTMLTextAreaElement, FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(
  { label, hint, error, optional, id, ...rest }, ref,
) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={fid}>{label}{optional && <span className="field__opt"> (optional)</span>}</label>
      <div className="field__box"><textarea ref={ref} id={fid} aria-invalid={!!error || undefined} {...rest} /></div>
      {error ? <p className="field__error" role="alert"><Icon name="alert" size={16} />{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  )
})

export function Checkbox({ checked, onChange, error, children, id }: { checked: boolean; onChange: (v: boolean) => void; error?: string; children: ReactNode; id?: string }) {
  const auto = useId()
  const fid = id ?? auto
  return (
    <div className={`check${error ? ' has-error' : ''}`}>
      <label className="check__row" htmlFor={fid}>
        <input id={fid} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={!!error || undefined} aria-describedby={error ? `${fid}-e` : undefined} />
        <span className="check__box" aria-hidden="true"><Icon name="check" size={16} /></span>
        <span className="check__text">{children}</span>
      </label>
      {error && <p id={`${fid}-e`} className="field__error" role="alert"><Icon name="alert" size={16} />{error}</p>}
    </div>
  )
}

export function SelectField({ label, children, className = '', hideLabel, ...rest }: { label: string; hideLabel?: boolean } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>{label}</label>
      <div className="field__box field__box--select">
        <select id={id} {...rest}>{children}</select>
        <Icon name="down" size={20} className="field__chev" />
      </div>
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  const onKey = (e: React.KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value)
    if (e.key === 'ArrowRight') onChange(options[(i + 1) % options.length].value)
    if (e.key === 'ArrowLeft') onChange(options[(i - 1 + options.length) % options.length].value)
  }
  return (
    <div className="segmented" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1}
          className={value === o.value ? 'is-on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

/* ───────── Disclosure / Tooltip / Pagination ───────── */
export function Disclosure({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className={`disclosure${open ? ' is-open' : ''}`}>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          <span>{title}</span><Icon name="down" size={20} />
        </button>
      </h3>
      <div id={id} className="disclosure__panel" role="region"><div><p>{children}</p></div></div>
    </div>
  )
}

export function Tip({ text, children }: { text: string; children: ReactNode }) {
  const id = useId()
  return (
    <span className="tip">
      <span aria-describedby={id}>{children}</span>
      <span role="tooltip" id={id} className="tip__bubble">{text}</span>
    </span>
  )
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null
  return (
    <nav className="pager" aria-label="Pagination">
      <Button variant="secondary" size="sm" icon="left" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
      <span className="pager__label num" aria-live="polite">Page {page} of {pages}</span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </nav>
  )
}

/* ───────── Modal (centered dialog on large screens, bottom sheet on mobile) ───────── */
export function Modal({ open, onClose, title, children, actions, size = 'md' }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; actions?: ReactNode; size?: 'md' | 'lg' }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (open) { setMounted(true); const r = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(r) }
    setShown(false)
    const t = window.setTimeout(() => setMounted(false), 220)
    return () => window.clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const root = ref.current
    const focusables = () => Array.from(root?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? []).filter((el) => !el.hasAttribute('disabled'))
    focusables()[0]?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'Tab') {
        const f = focusables()
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.() }
  }, [open, onClose])

  if (!mounted) return null
  return createPortal(
    <div className={`modal${shown ? ' is-shown' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} className={`modal__panel${size === 'lg' ? ' modal__panel--lg' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <span className="modal__grab" aria-hidden="true" />
        <h2 id={titleId}>{title}</h2>
        {children && <div className="modal__body">{children}</div>}
        {actions && <div className="modal__actions">{actions}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ───────── Toasts ───────── */
export function Toaster() {
  const { toasts, dismissToast } = useApp()
  return createPortal(
    <div className="toaster" role="region" aria-label="Notifications">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast--${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
          <Icon name={t.kind === 'success' ? 'checkCircle' : t.kind === 'error' ? 'alert' : 'info'} size={20} />
          <span>{t.text}</span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss notification"><Icon name="x" size={20} /></button>
        </div>
      ))}
    </div>,
    document.body,
  )
}

/* ───────── Hooks ───────── */
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Counts a number up once on mount. Honors prefers-reduced-motion. */
export function useCountUp(target: number, ms = 700) {
  const [v, setV] = useState(() => (reduced() ? target : 0))
  useEffect(() => {
    if (reduced()) { setV(target); return }
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms)
      setV(target * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

/** Simulates the brief load a real data source would have, so skeletons are exercised. */
export function useFakeLoad(ms = 450) {
  const [loading, setLoading] = useState(!reduced())
  useEffect(() => {
    if (!loading) return
    const t = window.setTimeout(() => setLoading(false), ms)
    return () => window.clearTimeout(t)
  }, [loading, ms])
  const reload = useCallback(() => setLoading(true), [])
  return { loading, reload }
}

export function useTitle(title: string) {
  useEffect(() => { document.title = `${title} · BillKlaro` }, [title])
}

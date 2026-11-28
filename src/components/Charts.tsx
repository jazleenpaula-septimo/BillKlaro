import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CHARGES, type Bill, type Comparison } from '../data/bills'
import { peso, pesoDelta } from '../lib/format'
import { Icon } from './Icon'

/** Shades of the brand green, dark → light, so segments stay distinguishable without extra hues. */
const SHADES = ['#064e3b', '#15803d', '#2f9e5a', '#5fbf84', '#8bd5a6', '#b7e8c8', '#d6f2e0']

/** Share-of-bill donut with an interactive legend. Hover/focus a row to highlight its arc. */
export function Donut({ bill, size = 200 }: { bill: Bill; size?: number }) {
  const [hot, setHot] = useState<string | null>(null)
  const r = 70, c = 2 * Math.PI * r
  let offset = 0
  const hotLine = bill.lines.find((l) => l.id === hot)
  return (
    <div className="donut">
      <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`${bill.label} bill made up of ${bill.lines.map((l) => `${CHARGES[l.id].short} ${peso(l.amount)}`).join(', ')}`}>
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--border)" strokeWidth="26" />
        <g transform="rotate(-90 100 100)">
          {bill.lines.map((l, i) => {
            const len = (l.amount / bill.total) * c
            const el = (
              <circle
                key={l.id} cx="100" cy="100" r={r} fill="none" stroke={SHADES[i % SHADES.length]} strokeWidth={hot === l.id ? 32 : 26}
                strokeDasharray={`${Math.max(len - 1.5, 0)} ${c}`} strokeDashoffset={-offset}
                style={{ transition: 'stroke-width var(--t-base) var(--ease), opacity var(--t-base)', opacity: hot && hot !== l.id ? 0.35 : 1 }}
                onMouseEnter={() => setHot(l.id)} onMouseLeave={() => setHot(null)}
              />
            )
            offset += len
            return el
          })}
        </g>
        <text x="100" y="94" textAnchor="middle" className="donut__big num">{hotLine ? peso(hotLine.amount) : peso(bill.total)}</text>
        <text x="100" y="116" textAnchor="middle" className="donut__small">{hotLine ? CHARGES[hotLine.id].short : 'Total'}</text>
      </svg>
      <ul className="donut__legend">
        {bill.lines.map((l, i) => (
          <li key={l.id}>
            <button
              type="button" className={hot === l.id ? 'is-hot' : ''}
              onMouseEnter={() => setHot(l.id)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(l.id)} onBlur={() => setHot(null)}
            >
              <span className="swatch" style={{ background: SHADES[i % SHADES.length] }} />
              <span className="donut__name">{CHARGES[l.id].short}</span>
              <span className="num donut__amt">{peso(l.amount)}</span>
              <span className="num muted donut__pct">{((l.amount / bill.total) * 100).toFixed(0)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One-line share-of-bill bar. Legend items open the charge; hovering one highlights its segment. */
export function StackBar({ bill }: { bill: Bill }) {
  const [hot, setHot] = useState<string | null>(null)
  return (
    <div className="sbar" data-hot={hot ?? undefined}>
      <div className="sbar__track" aria-hidden="true">
        {bill.lines.map((l, i) => (
          <span key={l.id} className={`sbar__seg${hot === l.id ? ' is-hot' : ''}`} style={{ flexGrow: l.amount, background: SHADES[i % SHADES.length], ['--i' as string]: i }} />
        ))}
      </div>
      <ul className="sbar__legend" aria-label={`${bill.label} charges`}>
        {bill.lines.map((l, i) => (
          <li key={l.id}>
            <Link
              to={`/bill/charge/${l.id}?b=${bill.id}`} className={hot === l.id ? 'is-hot' : ''}
              onMouseEnter={() => setHot(l.id)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(l.id)} onBlur={() => setHot(null)}
            >
              <span className="swatch" style={{ background: SHADES[i % SHADES.length] }} />
              <span className="sbar__name">{CHARGES[l.id].short}</span>
              <span className="sbar__amt num">{peso(l.amount)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Paired horizontal bars per charge: earlier month vs later month. */
export function CompareBars({ c }: { c: Comparison }) {
  const max = Math.max(...c.rows.flatMap((r) => [r.from, r.to]))
  return (
    <div className="cbars" role="list" aria-label={`Charge amounts, ${c.from.label} versus ${c.to.label}`}>
      <div className="cbars__key" aria-hidden="true">
        <span><i className="swatch swatch--a" />{c.from.label}</span><span><i className="swatch swatch--b" />{c.to.label}</span>
      </div>
      {c.rows.map((r, i) => (
        <div key={r.id} className="cbars__row" role="listitem" style={{ ['--i' as string]: i }}>
          <div className="cbars__label">
            <span>{CHARGES[r.id].short}</span>
            <span className={`num ${r.delta > 0 ? 'up' : r.delta < 0 ? 'down' : 'muted'}`}>{pesoDelta(r.delta)}</span>
          </div>
          <div className="cbars__track" title={`${c.from.label}: ${peso(r.from)} · ${c.to.label}: ${peso(r.to)}`}>
            <span className="cbars__bar cbars__bar--a" style={{ ['--w' as string]: `${(r.from / max) * 100}%` }}><b className="num">{peso(r.from)}</b></span>
            <span className="cbars__bar cbars__bar--b" style={{ ['--w' as string]: `${(r.to / max) * 100}%` }}><b className="num">{peso(r.to)}</b></span>
          </div>
        </div>
      ))}
    </div>
  )
}

export function DeltaPill({ value, text }: { value: number; text: string }) {
  const up = value > 0
  return (
    <span className={`delta ${up ? 'delta--up' : value < 0 ? 'delta--down' : ''}`}>
      <Icon name={up ? 'arrowUp' : 'arrowDown'} size={16} />{text}
    </span>
  )
}

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BILLS, CHARGES } from '../data/bills'
import { CONCERNS } from '../data/knowledge'
import { KlariMark } from '../components/Brand'
import { Icon } from '../components/Icon'
import { Button, IconButton, Modal } from '../components/ui'
import { clock, kwh, peso } from '../lib/format'
import { load, remove, save } from '../lib/storage'
import { useApp } from '../state/AppState'
import { SOURCE_LABEL, type KlariAction } from './engine'
import { useKlari, type Msg } from './useKlari'

const MAX = 400
const TOPICS = [
  'Did my bill go up?', 'Did my consumption go up?', 'Which charge changed the most?', 'What’s my biggest charge?', 'Show my bill history',
  'How can I lower my bill?', 'What is the generation charge?', 'How was my consumption calculated?', 'What is a kWh?', 'Estimate 200 kWh',
]

export function BillContext({ compact }: { compact?: boolean }) {
  const { bill, setBillId } = useApp()
  return (
    <div className={`kctx${compact ? ' kctx--compact' : ''}`}>
      <div>
        <p className="kctx__meta">{bill.kind === 'current' ? 'Current bill' : 'Earlier bill'} ·<span className="num">{kwh(bill.kwh)}</span></p>
        <p className="kctx__title">{bill.label} <span className="num">{peso(bill.total)}</span></p>
      </div>
      <label className="sr-only" htmlFor="kctx-bill">Bill Klari is looking at</label>
      <div className="kctx__select">
        <select id="kctx-bill" value={bill.id} onChange={(e) => setBillId(e.target.value)}>
          {BILLS.map((b) => <option key={b.id} value={b.id}>{b.label}{b.kind === 'current' ? ' (current)' : ''}</option>)}
        </select>
        <Icon name="down" size={20} />
      </div>
    </div>
  )
}

function Bubble({ m, last, onAction, onAsk, onRetry }: { m: Msg; last: boolean; onAction: (a: KlariAction) => void; onAsk: (q: string) => void; onRetry: (id: string) => void }) {
  const r = m.reply
  if (m.role === 'user') {
    return (
      <div className="msg msg--user" data-mid={m.id}>
        <div className="msg__bubble">{m.text}</div>
        <time className="msg__time">{clock(m.at)}</time>
      </div>
    )
  }
  if (m.failed) {
    return (
      <div className="msg msg--klari" data-mid={m.id}>
        <div className="msg__bubble msg__bubble--error" role="alert">
          <Icon name="alert" size={20} /><span>{m.text}</span>
          <Button variant="secondary" size="sm" icon="refresh" onClick={() => onRetry(m.id)}>Try again</Button>
        </div>
      </div>
    )
  }
  const hasText = !!m.text
  return (
    <div className="msg msg--klari" data-mid={m.id}>
      {hasText ? (
        <div className="msg__bubble">
          <p>{m.text}</p>
          {r?.facts && (
            <dl className="facts">{r.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd className="num">{f.value}</dd></div>)}</dl>
          )}
          {r?.actions && r.actions.length > 0 && (
            <div className="msg__actions">
              {r.actions.map((a) => (
                <button key={a.label} type="button" className="chip chip--action" onClick={() => onAction(a)}>
                  {a.label}<Icon name="right" size={16} />
                </button>
              ))}
            </div>
          )}
          {r && <p className={`msg__src msg__src--${r.source}`}><Icon name={r.source === 'bill' ? 'bill' : r.source === 'limit' ? 'info' : r.source === 'app' ? 'sparkle' : 'book'} size={14} />{SOURCE_LABEL[r.source]}</p>}
        </div>
      ) : (
        <div className="msg__note">{m.text || 'Bill updated'}</div>
      )}
      {hasText && <time className="msg__time">Klari · {clock(m.at)}</time>}
      {last && r?.followUps && (
        <div className="chips" aria-label="Suggested questions">
          {r.followUps.map((q) => <button key={q} type="button" className="chip" onClick={() => onAsk(q)}>{q}</button>)}
        </div>
      )}
    </div>
  )
}

export function ChatView({ variant, onNavigate }: { variant: 'page' | 'panel'; onNavigate?: () => void }) {
  const { messages, typing, send, retry, clear } = useKlari()
  const { bill, toast } = useApp()
  const nav = useNavigate()
  const [text, setText] = useState('')
  const [topics, setTopics] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  // A new Klari answer scrolls into view from its first line, so you read it from the start. While you are sending
  // or Klari is typing, the log follows the bottom so the typing dots stay visible.
  useLayoutEffect(() => {
    const el = log.current
    if (!el) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    const last = messages[messages.length - 1]
    if (!typing && last?.role === 'klari') {
      const node = el.querySelector<HTMLElement>(`[data-mid="${last.id}"]`)
      if (node) {
        const top = node.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12
        el.scrollTo({ top: Math.max(top, 0), behavior })
        return
      }
    }
    el.scrollTo({ top: el.scrollHeight, behavior })
  }, [messages.length, typing])

  useEffect(() => { input.current?.focus({ preventScroll: true }) }, [variant])

  useLayoutEffect(() => {
    const t = input.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = `${Math.min(t.scrollHeight, 132)}px`
  }, [text])

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (!text.trim() || typing) return
    send(text.slice(0, MAX))
    setText('')
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
  }
  const doAction = (a: KlariAction) => {
    if (a.to) { nav(a.to); onNavigate?.() }
    else if (a.ask) send(a.ask)
  }
  const near = text.length > MAX - 60

  return (
    <section className={`chat chat--${variant}`} aria-label="Chat with Klari">
      <header className="chat__head">
        <div className="chat__who">
          <h2 className="klaricard__title">Klari<KlariMark size={20} /></h2>
          <p>Your billing assistant</p>
        </div>
        <Button variant="ghost" size="sm" icon="trash" onClick={() => setConfirm(true)}>Clear</Button>
      </header>
      <BillContext compact={variant === 'panel'} />
      <div className="chat__log" ref={log} role="log" aria-live="polite" aria-relevant="additions" tabIndex={0} aria-label="Conversation">
        {messages.map((m, i) => (
          <Bubble key={m.id} m={m} last={i === messages.length - 1 && !typing} onAction={doAction} onAsk={send} onRetry={retry} />
        ))}
        {typing && (
          <div className="msg msg--klari" aria-label="Klari is typing">
            <div className="msg__bubble typing"><i /><i /><i /></div>
          </div>
        )}
      </div>
      <form className="composer" onSubmit={submit}>
        <button type="button" className="composer__topics" onClick={() => setTopics(true)}>
          <Icon name="list" size={20} />Choose a question…
        </button>
        <div className="composer__row">
          <label className="sr-only" htmlFor={`msg-${variant}`}>Message Klari</label>
          <textarea
            id={`msg-${variant}`} ref={input} rows={1} value={text} maxLength={MAX} placeholder={`Ask about your ${bill.label} bill`}
            onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
          />
          <button type="submit" className="composer__send" disabled={!text.trim() || typing} aria-label="Send message"><Icon name="send" size={20} /></button>
        </div>
        <p className={`composer__meta${near ? ' is-near' : ''}`}>
          {near ? <span className="num">{MAX - text.length} characters left</span> : <span>Klari explains your bill. It can’t take payments or contact your provider.</span>}
        </p>
      </form>

      <Modal
        open={topics} onClose={() => setTopics(false)} title="What would you like to ask?"
        actions={<Button variant="secondary" block onClick={() => setTopics(false)}>Close</Button>}
      >
        <ul className="topiclist">
          {TOPICS.map((q) => (
            <li key={q}><button type="button" onClick={() => { setTopics(false); send(q) }}>{q}<Icon name="right" size={20} /></button></li>
          ))}
          <li className="topiclist__sep">Charges on {bill.label}</li>
          {bill.lines.map((l) => (
            <li key={l.id}><button type="button" onClick={() => { setTopics(false); send(`What is the ${CHARGES[l.id].short.toLowerCase()} charge?`) }}>{CHARGES[l.id].label}<span className="num muted">{peso(l.amount)}</span></button></li>
          ))}
        </ul>
        <p className="muted small">Prefer to write a longer question for your provider? <Link to="/questions/new" onClick={() => { setTopics(false); onNavigate?.() }}>Prepare a question</Link> ({CONCERNS.length} common concerns).</p>
      </Modal>

      <Modal
        open={confirm} onClose={() => setConfirm(false)} title="Clear this conversation?"
        actions={<>
          <Button variant="danger" block onClick={() => { clear(); setConfirm(false); toast('Conversation cleared') }}>Clear chat</Button>
          <Button variant="secondary" block onClick={() => setConfirm(false)}>Keep conversation</Button>
        </>}
      >
        <p>Start again with a fresh conversation? Your selected {bill.label} bill will stay available.</p>
      </Modal>
    </section>
  )
}

const DOCK_KEY = 'bk.dock'
const EDGE = 16
const TOP_LIMIT = 72
/** On phones the button must stay above the bottom tab bar. */
const bottomReserve = () => (window.matchMedia('(max-width: 699px)').matches ? 84 : EDGE / 2)
interface Pos { x: number; y: number }
/** Saved placement: which side, and how far down (0–1 of the window height). Never a raw x, so any window size stays valid. */
interface Anchor { side: 'left' | 'right'; y: number }

/** Reads the saved placement, converting the older pixel format ({x, y}) if it is found. */
function loadAnchor(): Anchor | null {
  const raw = load<Record<string, unknown> | null>(DOCK_KEY, null)
  if (!raw) return null
  if (raw.side === 'left' || raw.side === 'right') return { side: raw.side, y: Math.min(Math.max(Number(raw.y) || 0.5, 0), 1) }
  if (typeof raw.x === 'number' && typeof raw.y === 'number') {
    return { side: raw.x + 28 < document.documentElement.clientWidth / 2 ? 'left' : 'right', y: Math.min(Math.max(raw.y / window.innerHeight, 0), 1) }
  }
  return null
}

/**
 * Floating launcher + panel. It starts bottom-right, lifted clear of host badges so it is visible straight away.
 * Drag it up or down and to either side: on release it snaps to the nearest side edge (left or right only) and that
 * choice is remembered, so it stays on an edge when the window is resized or switches between phone and desktop.
 * Keyboard: hold Shift and use the arrow keys. The panel opens toward the side and direction that have room.
 */
export function KlariDock() {
  const { klariOpen, setKlariOpen } = useApp()
  const loc = useLocation()
  const btn = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<Anchor | null>(loadAnchor)
  const [free, setFree] = useState<Pos | null>(null) // pixel position, only while dragging or snapping
  const [view, setView] = useState(() => ({ w: document.documentElement.clientWidth, h: window.innerHeight }))
  const [dragging, setDragging] = useState(false)
  const [settling, setSettling] = useState(false)
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null)
  const justDragged = useRef(false)
  const freeRef = useRef(free)
  freeRef.current = free
  const anchorRef = useRef(anchor)
  anchorRef.current = anchor
  const onAsk = loc.pathname.startsWith('/ask')

  const size = () => { const r = btn.current?.getBoundingClientRect(); return { w: r?.width || 56, h: r?.height || 56 } }
  const clampY = (y: number, vh = window.innerHeight) => Math.min(Math.max(y, TOP_LIMIT), Math.max(vh - size().h - bottomReserve(), TOP_LIMIT))
  const clamp = (p: Pos): Pos => {
    const { w } = size()
    const vw = document.documentElement.clientWidth
    return { x: Math.min(Math.max(p.x, EDGE / 2), Math.max(vw - w - EDGE / 2, EDGE / 2)), y: clampY(p.y) }
  }
  const origin = (): Pos => { const r = btn.current!.getBoundingClientRect(); return { x: r.left, y: r.top } }
  const edgeX = (side: 'left' | 'right') => (side === 'left' ? EDGE : document.documentElement.clientWidth - size().w - EDGE)
  const commit = (a: Anchor | null) => { setAnchor(a); if (a) save(DOCK_KEY, a); else remove(DOCK_KEY) }

  useEffect(() => {
    const fit = () => setView({ w: document.documentElement.clientWidth, h: window.innerHeight })
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useEffect(() => { setKlariOpen(false) }, [loc.pathname, setKlariOpen])
  useEffect(() => {
    if (!klariOpen) return
    const k = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setKlariOpen(false); btn.current?.focus() } }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [klariOpen, setKlariOpen])

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    const o = origin()
    drag.current = { sx: e.clientX, sy: e.clientY, ox: o.x, oy: o.y, moved: false }
    btn.current?.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 6) return
      d.moved = true
      setDragging(true)
      setSettling(false)
    }
    setFree(clamp({ x: d.ox + dx, y: d.oy + dy }))
  }
  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    try { btn.current?.releasePointerCapture(e.pointerId) } catch { /* already released */ }
    if (!d.moved) return
    setDragging(false)
    justDragged.current = true
    window.setTimeout(() => { justDragged.current = false }, 0)
    const f = freeRef.current
    if (!f) return
    // Snap to the nearest side edge, then hand the position over to the saved (side + height) form.
    const side: 'left' | 'right' = f.x + size().w / 2 < document.documentElement.clientWidth / 2 ? 'left' : 'right'
    const y = clampY(f.y)
    setSettling(true)
    setFree({ x: edgeX(side), y })
    window.setTimeout(() => {
      commit({ side, y: y / window.innerHeight })
      setFree(null)
      setSettling(false)
    }, 400)
  }
  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!e.shiftKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const cur: Anchor = anchorRef.current ?? { side: 'right', y: clampY(origin().y) / window.innerHeight }
    const y = clampY(cur.y * window.innerHeight + (e.key === 'ArrowUp' ? -24 : e.key === 'ArrowDown' ? 24 : 0))
    commit({ side: e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : cur.side, y: y / window.innerHeight })
  }
  const reset = () => { commit(null); btn.current?.focus() }

  // Where the button is right now, and which way the panel should open.
  const side: 'left' | 'right' = free ? (free.x + 28 < view.w / 2 ? 'left' : 'right') : anchor?.side ?? 'right'
  const topPx = free ? free.y : anchor ? clampY(anchor.y * view.h, view.h) : null
  const vert: 'up' | 'down' = topPx === null || topPx + 28 > view.h / 2 ? 'up' : 'down'
  const room = topPx === null ? view.h - 174 : vert === 'up' ? topPx - 20 : view.h - topPx - 56 - 20
  const place: CSSProperties = free
    ? { left: free.x, top: free.y, right: 'auto', bottom: 'auto' }
    : anchor
      ? { top: topPx ?? undefined, bottom: 'auto', ...(side === 'left' ? { left: EDGE, right: 'auto' } : { right: EDGE, left: 'auto' }) }
      : {}
  const style = { ...place, ['--dock-room' as string]: `${Math.max(room, 240)}px` } as CSSProperties

  if (onAsk) return null
  return (
    <div className={`dock dock--${side} dock--${vert}${dragging ? ' is-dragging' : ''}${settling ? ' is-settling' : ''}`} style={style}>
      <div className={`dock__scrim${klariOpen ? ' is-on' : ''}`} onClick={() => setKlariOpen(false)} aria-hidden="true" />
      <div className={`dock__panel${klariOpen ? ' is-open' : ''}`} role="dialog" aria-label="Klari chat" aria-hidden={!klariOpen} inert={!klariOpen}>
        <span className="dock__grab" aria-hidden="true" />
        <div className="dock__bar">
          <span className="dock__title">Ask Klari<KlariMark tone="inverse" size={28} /></span>
          {anchor && <IconButton icon="refresh" label="Reset button position" onClick={reset} />}
          <Link className="dock__expand" to="/ask" onClick={() => setKlariOpen(false)}>Open full page<Icon name="external" size={14} /></Link>
          <IconButton icon="x" label="Close chat" onClick={() => { setKlariOpen(false); btn.current?.focus() }} />
        </div>
        {klariOpen && <ChatView variant="panel" onNavigate={() => setKlariOpen(false)} />}
      </div>
      <span id="dock-hint" className="sr-only">Drag to move this button up, down or to the other side, or hold Shift and use the arrow keys.</span>
      <div className="dock__fabwrap">
        <button
          ref={btn} type="button" className={`dock__fab${klariOpen ? ' is-open' : ''}`} aria-expanded={klariOpen} aria-describedby="dock-hint"
          aria-label={klariOpen ? 'Close Klari chat' : 'Open Klari chat'} title="Ask Klari · drag to move"
          onClick={() => { if (!justDragged.current) setKlariOpen(!klariOpen) }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKeyDown}
        >
          {klariOpen ? <Icon name="x" size={24} /> : <KlariMark tone="inverse" size={30} />}
          <span className="dock__label">Ask Klari</span>
        </button>
      </div>
    </div>
  )
}

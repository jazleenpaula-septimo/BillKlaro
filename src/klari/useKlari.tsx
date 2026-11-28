import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { INCLUDED } from '../data/bills'
import { load, remove, save } from '../lib/storage'
import { useApp } from '../state/AppState'
import { WELCOME, reply as answer, type KlariReply, type SubjectKind, type Topic } from './engine'
import type { ChargeId } from '../data/bills'

export interface Msg {
  id: string
  role: 'user' | 'klari'
  text: string
  at: number
  reply?: KlariReply
  /** The user's text that failed to produce an answer, so Retry can resend it. */
  failed?: string
}

interface KlariValue {
  messages: Msg[]
  typing: boolean
  send: (text: string) => void
  retry: (id: string) => void
  clear: () => void
  mem: Mem
}

const KEY = 'bk.klari.v2'
interface Mem { topic?: Topic; charge?: ChargeId; subject?: SubjectKind; pair?: [string, string]; offer?: string }
const Ctx = createContext<KlariValue | null>(null)
export const useKlari = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useKlari outside KlariProvider')
  return v
}

const uid = () => crypto.randomUUID()

/**
 * Conversation state for Klari. The reply logic lives in ./engine and is independent of the UI;
 * this provider only manages history, typing feedback, retry and persistence.
 */
export function KlariProvider({ children }: { children: ReactNode }) {
  const { bill, setBillId } = useApp()
  const [messages, setMessages] = useState<Msg[]>(() => load<Msg[]>(KEY, []))
  const [typing, setTyping] = useState(false)
  const [mem, setMem] = useState<Mem>({})
  const timer = useRef<number>(0)
  const billRef = useRef(bill)
  billRef.current = bill

  useEffect(() => { save(KEY, messages.slice(-60)) }, [messages])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Greet once, and note when the bill under discussion changes so the thread stays honest about its context.
  const lastBill = useRef<string | null>(messages.length ? bill.id : null)
  useEffect(() => {
    if (lastBill.current === bill.id) return
    const first = lastBill.current === null
    lastBill.current = bill.id
    const w = WELCOME(bill)
    setMessages((m) => [
      ...m,
      first
        ? { id: uid(), role: 'klari', text: w.text, at: Date.now(), reply: w }
        : { id: uid(), role: 'klari', text: `Now looking at your ${bill.label} bill (${bill.kwh} kWh).`, at: Date.now(), reply: { text: '', source: 'app', followUps: w.followUps } },
    ])
  }, [bill])

  const run = useCallback((text: string, replaceId?: string) => {
    setTyping(true)
    window.clearTimeout(timer.current)
    // A short, human-paced delay so the typing indicator is perceptible; it does not depend on any network call.
    timer.current = window.setTimeout(() => {
      try {
        const ctx = { billId: billRef.current.id, lastTopic: mem.topic, lastCharge: mem.charge, lastSubject: mem.subject, lastPair: mem.pair, lastOffer: mem.offer }
        const r = answer(text, ctx)
        setMem({ topic: r.topic ?? mem.topic, charge: r.charge ?? mem.charge, subject: r.subject ?? mem.subject, pair: r.pair ?? mem.pair, offer: r.followUps?.[0] })
        const msg: Msg = { id: uid(), role: 'klari', text: r.text, at: Date.now(), reply: r }
        setMessages((m) => [...m.filter((x) => x.id !== replaceId), msg])
      } catch {
        const msg: Msg = { id: uid(), role: 'klari', text: 'Something went wrong while preparing that answer.', at: Date.now(), failed: text }
        setMessages((m) => [...m.filter((x) => x.id !== replaceId), msg])
      } finally {
        setTyping(false)
      }
    }, 450 + Math.min(text.length * 6, 500))
  }, [mem])

  const send = useCallback((text: string) => {
    const t = text.trim()
    if (!t || typing) return
    if (t.startsWith('__switch:')) { setBillId(t.slice(9)); return }
    setMessages((m) => [...m, { id: uid(), role: 'user', text: t, at: Date.now() }])
    run(t)
  }, [run, typing, setBillId])

  const retry = useCallback((id: string) => {
    const f = messages.find((m) => m.id === id)?.failed
    if (f) run(f, id)
  }, [messages, run])

  const clear = useCallback(() => {
    window.clearTimeout(timer.current)
    setTyping(false); setMem({}); remove(KEY)
    const w = WELCOME(billRef.current ?? INCLUDED)
    setMessages([{ id: uid(), role: 'klari', text: w.text, at: Date.now(), reply: w }])
  }, [])

  const value = useMemo(() => ({ messages, typing, send, retry, clear, mem }), [messages, typing, send, retry, clear, mem])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

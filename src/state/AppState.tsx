import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { INCLUDED, bill, type Bill } from '../data/bills'
import { load, remove, save } from '../lib/storage'

/** Profile kept in this browser only. No password is ever stored. */
export interface User { first: string; middle?: string; last: string; email: string; mobile?: string }
export interface SavedQuestion { id: string; text: string; concern: string; at: number }
export type ToastKind = 'success' | 'error' | 'info'
export interface Toast { id: number; kind: ToastKind; text: string }

interface AppValue {
  user: User | null
  signIn: (u: User) => void
  signOut: () => void
  bill: Bill
  setBillId: (id: string) => void
  saved: SavedQuestion[]
  saveQuestion: (q: Omit<SavedQuestion, 'id' | 'at'>) => void
  removeQuestion: (id: string) => void
  toasts: Toast[]
  toast: (text: string, kind?: ToastKind) => void
  dismissToast: (id: number) => void
  klariOpen: boolean
  setKlariOpen: (v: boolean) => void
  confirmSignOut: boolean
  setConfirmSignOut: (v: boolean) => void
  online: boolean
}

const Ctx = createContext<AppValue | null>(null)
export const useApp = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside AppProvider')
  return v
}

const K = { user: 'bk.user', bill: 'bk.bill', saved: 'bk.saved' }

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => load<User | null>(K.user, null))
  const [billId, setBillIdState] = useState<string>(() => load(K.bill, INCLUDED.id))
  const [saved, setSaved] = useState<SavedQuestion[]>(() => load<SavedQuestion[]>(K.saved, []))
  const [toasts, setToasts] = useState<Toast[]>([])
  const [klariOpen, setKlariOpen] = useState(false)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  const signIn = useCallback((u: User) => { setUser(u); save(K.user, u) }, [])
  const signOut = useCallback(() => { setUser(null); remove(K.user); setKlariOpen(false) }, [])
  const setBillId = useCallback((id: string) => { if (bill(id)) { setBillIdState(id); save(K.bill, id) } }, [])

  const saveQuestion = useCallback((q: Omit<SavedQuestion, 'id' | 'at'>) => {
    setSaved((prev) => {
      const next = [{ ...q, id: crypto.randomUUID(), at: Date.now() }, ...prev]
      save(K.saved, next)
      return next
    })
  }, [])
  const removeQuestion = useCallback((id: string) => {
    setSaved((prev) => { const next = prev.filter((s) => s.id !== id); save(K.saved, next); return next })
  }, [])

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const toast = useCallback((text: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, kind, text }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 3800)
  }, [])

  const value = useMemo<AppValue>(
    () => ({
      user, signIn, signOut, bill: bill(billId) ?? INCLUDED, setBillId, saved, saveQuestion, removeQuestion,
      toasts, toast, dismissToast, klariOpen, setKlariOpen, confirmSignOut, setConfirmSignOut, online,
    }),
    [user, signIn, signOut, billId, setBillId, saved, saveQuestion, removeQuestion, toasts, toast, dismissToast, klariOpen, confirmSignOut, online],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

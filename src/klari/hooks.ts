import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useBreakpoint } from '../components/Shell'
import { bill as findBill } from '../data/bills'
import { useApp } from '../state/AppState'
import { useKlari } from './useKlari'

/** Opens Klari in the right place for the current layout (dock on tablet/desktop, full page on phones) and optionally asks. */
export function useAskKlari() {
  const { send } = useKlari()
  const nav = useNavigate()
  const bp = useBreakpoint()
  const { setKlariOpen } = useApp()
  return (q?: string) => {
    if (bp === 'mobile') nav('/ask')
    else setKlariOpen(true)
    if (q) window.setTimeout(() => send(q), 120)
  }
}

/** Honors ?b=<billId> links (from Klari answers) by selecting that bill. */
export function useBillFromQuery() {
  const [params] = useSearchParams()
  const { bill, setBillId } = useApp()
  const q = params.get('b')
  // Runs when the link's bill changes only. Depending on the selected bill here would undo the user's own month choice.
  useEffect(() => { if (q && findBill(q)) setBillId(q) }, [q, setBillId])
  return bill
}

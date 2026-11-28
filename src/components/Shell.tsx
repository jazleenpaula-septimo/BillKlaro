import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom'
import { Icon } from './Icon'
import { Logo } from './Brand'
import { Button, Modal, Toaster } from './ui'
import { KlariDock } from '../klari/Chat'
import { useApp } from '../state/AppState'
import { load, save } from '../lib/storage'

export type Breakpoint = 'mobile' | 'tablet' | 'desktop'
const MQ_TABLET = '(min-width: 700px)'
const MQ_DESKTOP = '(min-width: 960px)'

/** Layout is chosen from real width thresholds (not device names): phone < 700, tablet 700–959, desktop ≥ 960. */
export function useBreakpoint(): Breakpoint {
  const sub = (cb: () => void) => {
    const a = window.matchMedia(MQ_TABLET), b = window.matchMedia(MQ_DESKTOP)
    a.addEventListener('change', cb); b.addEventListener('change', cb)
    return () => { a.removeEventListener('change', cb); b.removeEventListener('change', cb) }
  }
  const get = () => (window.matchMedia(MQ_DESKTOP).matches ? 'desktop' : window.matchMedia(MQ_TABLET).matches ? 'tablet' : 'mobile')
  return useSyncExternalStore(sub, get, () => 'desktop' as Breakpoint)
}

const MAIN = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/bill', label: 'My Bill', icon: 'bill' },
  { to: '/compare', label: 'Compare', icon: 'chart' },
  { to: '/ask', label: 'Ask Klari', icon: 'question' },
]
const LEARN = [
  { to: '/guide', label: 'Learning guide', icon: 'book' },
  { to: '/questions', label: 'Prepared questions', icon: 'list' },
]
const MORE = { to: '/more', label: 'More', icon: 'sliders' }

function NavItem({ item, collapsed, onClick }: { item: { to: string; label: string; icon: string; end?: boolean }; collapsed: boolean; onClick?: () => void }) {
  return (
    <NavLink to={item.to} end={item.end} className={({ isActive }) => `navitem${isActive ? ' is-active' : ''}`} onClick={onClick} title={collapsed ? item.label : undefined}>
      <Icon name={item.icon} size={22} />
      <span className="navitem__label">{item.label}</span>
    </NavLink>
  )
}

function Sidebar({ bp, collapsed, drawer, closeDrawer, toggle }: { bp: Breakpoint; collapsed: boolean; drawer: boolean; closeDrawer: () => void; toggle: () => void }) {
  const { user, saved, setConfirmSignOut } = useApp()
  const isCollapsed = bp === 'tablet' ? !drawer : collapsed
  return (
    <>
      {bp === 'tablet' && <div className={`scrim${drawer ? ' is-on' : ''}`} onClick={closeDrawer} aria-hidden="true" />}
      <aside className={`side${isCollapsed ? ' is-collapsed' : ''}${drawer ? ' is-drawer' : ''}`} aria-label="Primary">
        <div className="side__top">
          <button type="button" className="side__toggle" onClick={toggle} aria-label={isCollapsed ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!isCollapsed}>
            <Icon name="menu" size={22} />
          </button>
          <Link to="/" className="side__logo" aria-label="BillKlaro home"><Logo size={32} /></Link>
        </div>
        <nav className="side__nav" aria-label="Main">
          <p className="side__group">Your bill</p>
          {MAIN.map((i) => <NavItem key={i.to} item={i} collapsed={isCollapsed} onClick={closeDrawer} />)}
          <p className="side__group">Learn &amp; prepare</p>
          {LEARN.map((i) => (
            <div key={i.to} className="navitem__wrap">
              <NavItem item={i} collapsed={isCollapsed} onClick={closeDrawer} />
              {i.to === '/questions' && saved.length > 0 && <span className="navbadge num" aria-label={`${saved.length} saved`}>{saved.length}</span>}
            </div>
          ))}
        </nav>
        <div className="side__bottom">
          <NavItem item={MORE} collapsed={isCollapsed} onClick={closeDrawer} />
          <div className="side__user">
            <span className="avatar" aria-hidden="true">{user?.first?.[0]?.toUpperCase() ?? 'G'}</span>
            <span className="side__uname"><b>{user ? user.first : 'Guest'}</b><small>Residential customer</small></span>
            <button type="button" className="iconbtn side__out" onClick={() => setConfirmSignOut(true)} aria-label="Sign out" title="Sign out"><Icon name="logout" size={20} /></button>
          </div>
        </div>
      </aside>
    </>
  )
}

interface Note { id: string; title: string; body: string; to?: string }
function Bell() {
  const { saved } = useApp()
  const [open, setOpen] = useState(false)
  const [read, setRead] = useState<string[]>(() => load<string[]>('bk.notes.read', []))
  const ref = useRef<HTMLDivElement>(null)
  const notes: Note[] = [
    { id: 'oct', title: 'Your October 2026 bill is ready', body: 'Open it to see each charge and ask Klari about any of them.', to: '/bill' },
    { id: 'jul', title: 'Your July bill was higher than June', body: 'Compare the two months to see which charges changed.', to: '/compare' },
    ...(saved.length ? [{ id: `q${saved.length}`, title: `${saved.length} prepared question${saved.length > 1 ? 's' : ''} saved`, body: 'Open them before you contact your provider.', to: '/questions' }] : []),
  ]
  const unread = notes.filter((n) => !read.includes(n.id)).length

  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open])

  const markAll = () => { const ids = notes.map((n) => n.id); setRead(ids); save('bk.notes.read', ids) }
  return (
    <div className="bell" ref={ref}>
      <button type="button" className="iconbtn" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" size={22} />{unread > 0 && <span className="bell__dot" aria-hidden="true" />}
      </button>
      <div className={`popover${open ? ' is-open' : ''}`} role="region" aria-label="Notifications" inert={!open}>
        <div className="popover__head"><b>Notifications</b><button type="button" className="linkbtn" onClick={markAll} disabled={!unread}>Mark all read</button></div>
        <ul>
          {notes.map((n) => (
            <li key={n.id} className={read.includes(n.id) ? '' : 'is-unread'}>
              <Link to={n.to ?? '/'} onClick={() => { setOpen(false); const ids = [...new Set([...read, n.id])]; setRead(ids); save('bk.notes.read', ids) }}>
                <b>{n.title}</b><span>{n.body}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function TopBar({ bp }: { bp: Breakpoint }) {
  const { user, online } = useApp()
  return (
    <header className="topbar">
      {bp === 'mobile' ? (
        <Link to="/" className="topbar__logo" aria-label="BillKlaro home"><Logo size={26} withKlari /></Link>
      ) : (
        <p className="topbar__crumb"><Icon name="bolt" size={16} />Residential account •••• 0001 · Iligan City</p>
      )}
      <div className="topbar__right">
        {!online && <span className="offline-pill"><Icon name="wifiOff" size={16} />Offline</span>}
        <Bell />
        {bp !== 'mobile' && <Link to="/more" className="topbar__user" aria-label="Your profile and settings"><span className="avatar">{user?.first?.[0]?.toUpperCase() ?? 'G'}</span></Link>}
      </div>
    </header>
  )
}

const TABS = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/bill', label: 'My Bill', icon: 'bill' },
  { to: '/compare', label: 'Compare', icon: 'chart' },
  { to: '/ask', label: 'Ask Klari', icon: 'question' },
  { to: '/more', label: 'More', icon: 'sliders' },
]
function BottomNav() {
  return (
    <nav className="bottomnav" aria-label="Main">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab${isActive ? ' is-active' : ''}`}>
          <Icon name={t.icon} size={22} /><span>{t.label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function Shell() {
  const bp = useBreakpoint()
  const loc = useLocation()
  const nav = useNavigate()
  const main = useRef<HTMLElement>(null)
  const { signOut, confirmSignOut, setConfirmSignOut, toast, online } = useApp()
  const [collapsed, setCollapsed] = useState(() => load('bk.side.collapsed', false))
  const [drawer, setDrawer] = useState(false)

  useEffect(() => { setDrawer(false) }, [loc.pathname, bp])
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    main.current?.focus({ preventScroll: true })
  }, [loc.pathname])

  const toggle = () => {
    if (bp === 'tablet') setDrawer((d) => !d)
    else setCollapsed((c) => { save('bk.side.collapsed', !c); return !c })
  }

  return (
    <div className={`app app--${bp}${collapsed && bp === 'desktop' ? ' app--collapsed' : ''}`}>
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>Skip to content</a>
      {bp !== 'mobile' && <Sidebar bp={bp} collapsed={collapsed} drawer={drawer} closeDrawer={() => setDrawer(false)} toggle={toggle} />}
      <div className="app__main">
        <TopBar bp={bp} />
        {!online && (
          <div className="offlinebar" role="status"><Icon name="wifiOff" size={20} />You’re offline. Your bills, Klari and saved questions are still available; only external links need a connection.</div>
        )}
        <main id="main" ref={main} tabIndex={-1} className="main">
          <div className="page" key={loc.pathname}><Outlet /></div>
        </main>
        {bp === 'mobile' && <BottomNav />}
      </div>
      {bp !== 'mobile' && <KlariDock />}
      <Toaster />
      <Modal
        open={confirmSignOut} onClose={() => setConfirmSignOut(false)} title="Sign out?"
        actions={<>
          <Button variant="danger" block onClick={() => { signOut(); setConfirmSignOut(false); toast('Signed out', 'info'); nav('/welcome') }}>Sign out</Button>
          <Button variant="secondary" block onClick={() => setConfirmSignOut(false)}>Stay signed in</Button>
        </>}
      >
        <p>You can sign in again whenever you need help understanding your bill. Your saved questions stay on this device.</p>
      </Modal>
    </div>
  )
}

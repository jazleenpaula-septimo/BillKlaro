import { Link } from 'react-router-dom'
import { KlariMark } from '../components/Brand'
import { BILLS, CHARGES, compare, mon } from '../data/bills'
import { StackBar, DeltaPill } from '../components/Charts'
import { Icon } from '../components/Icon'
import { Badge, Card, LinkButton, Skeleton, useCountUp, useFakeLoad, useTitle } from '../components/ui'
import { greeting, kwh, peso, pesoDelta, pct } from '../lib/format'
import { useApp } from '../state/AppState'
import { useAskKlari } from '../klari/hooks'

const ACTIONS = [
  { to: '/bill/upload', icon: 'bill', title: 'Upload Bill', text: 'Add a bill or use an included bill.' },
  { to: '/compare', icon: 'chart', title: 'Compare Months', text: 'See changes between billing periods.' },
  { to: '/ask', icon: 'question', title: 'Meet Klari', text: 'Get clear answers about your bill.', hot: true },
  { to: '/guide', icon: 'book', title: 'Learning Guide', text: 'Understand charges, rates, and kWh.' },
]

function Figure({ value }: { value: number }) {
  const v = useCountUp(value)
  return <span className="num">{peso(v)}</span>
}

export default function Home() {
  useTitle('Home')
  const { user, bill, saved } = useApp()
  const ask = useAskKlari()
  const { loading } = useFakeLoad()
  const c = compare(BILLS[1], BILLS[0])
  const top = [...bill.lines].sort((a, b) => b.amount - a.amount)[0]
  const name = user?.first && user.first !== 'Guest' ? `, ${user.first}` : ''

  return (
    <div className="home">
      <header className="pagehead">
        <h1>{greeting()}{name}!</h1>
        <p className="lead">Understand, estimate, and manage your electricity bill with practical guidance.</p>
      </header>

      <div className="home__grid">
        <section className="home__hero" aria-label="Your bill">
          {loading ? (
            <Card tone="mint" className="herocard"><Skeleton h={18} w={160} /><Skeleton h={48} w={240} /><Skeleton h={16} w={200} /><Skeleton h={14} r={7} /></Card>
          ) : (
            <Card tone="mint" className="herocard">
              <div className="herocard__top">
                <div className="herocard__main">
                  <p className="herocard__label">Your bill · {bill.label}</p>
                  <p className="herocard__figure"><Figure value={bill.total} /></p>
                  <p className="herocard__sub"><span className="num">{kwh(bill.kwh)}</span> · {bill.account?.split(' ••')[0] ?? 'Residential Customer'}</p>
                </div>
                <LinkButton to="/bill" className="herocard__cta" icon="bill">View Bill Details</LinkButton>
              </div>
              <StackBar bill={bill} />
            </Card>
          )}
        </section>

        <aside className="home__side" aria-label="Highlights">
          <Link to="/compare" className="stat">
            <span className="stat__head"><Icon name="chart" size={20} />{mon(c.from)} → {mon(c.to)}</span>
            <span className="stat__fig num">{pesoDelta(c.delta)}</span>
            <DeltaPill value={c.delta} text={pct(c.deltaPct)} />
            <span className="stat__more">Compare months<Icon name="right" size={18} /></span>
          </Link>
          <div className="stat stat--static">
            <span className="stat__head"><Icon name={CHARGES[top.id].icon} size={20} />Largest charge</span>
            <span className="stat__fig num">{peso(top.amount)}</span>
            <span className="muted">{CHARGES[top.id].short} · {((top.amount / bill.total) * 100).toFixed(0)}% of {bill.label}</span>
          </div>
          <Card className="klaricard">
            <div className="klaricard__head"><KlariMark size={36} /><div><b>Ask Klari</b><span className="muted">Try a question</span></div></div>
            <div className="chips">
              {['Why is my generation charge ₱825?', 'How was my consumption calculated?', 'Did my bill go up?'].map((q) => (
                <button key={q} type="button" className="chip" onClick={() => ask(q)}>{q}</button>
              ))}
            </div>
          </Card>
        </aside>

        <section className="home__actions" aria-labelledby="todo">
          <h2 id="todo">What would you like to do?</h2>
          <ul className="actions">
            {ACTIONS.map((a) => (
              <li key={a.to}>
                <Link to={a.to} className={`action${a.hot ? ' action--hot' : ''}`}>
                  <span className="action__icon"><Icon name={a.icon} size={24} /></span>
                  <span className="action__text"><b>{a.title}</b><span>{a.text}</span></span>
                  <Icon name="right" size={22} className="action__chev" />
                </Link>
              </li>
            ))}
          </ul>
          {saved.length > 0 && (
            <Link to="/questions" className="inline-link"><Badge>{saved.length}</Badge> prepared question{saved.length > 1 ? 's' : ''} saved<Icon name="right" size={16} /></Link>
          )}
        </section>
      </div>
    </div>
  )
}

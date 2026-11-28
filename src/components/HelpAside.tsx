import { KlariMark } from './Brand'
import { LinkButton } from './ui'
import { useAskKlari } from '../klari/hooks'

/** Contextual help beside narrow pages. CSS only shows it when the page is wide enough to have room (see pages.css). */
export function HelpAside({ questions }: { questions: string[] }) {
  const ask = useAskKlari()
  return (
    <aside className="helpaside" aria-label="Need a hand?">
      <div className="card card--plain">
        <div className="klaricard__head">
          <KlariMark size={40} />
          <div><b>Need a hand?</b><span className="muted">Ask Klari about your bill</span></div>
        </div>
        <div className="chips">
          {questions.map((q) => <button key={q} type="button" className="chip" onClick={() => ask(q)}>{q}</button>)}
        </div>
        <LinkButton to="/questions/new" variant="secondary" size="sm" icon="edit" block>Prepare a question</LinkButton>
      </div>
    </aside>
  )
}

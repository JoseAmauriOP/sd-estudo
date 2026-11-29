import Link from '../components/Link'
import { useEffect, useState } from 'react'
import { myAttempts, myReviews } from '../lib/api'
import { questions, topics } from '../lib/bank'
import { daysUntilExam, today } from '../lib/srs'
import { carregarProgresso, deckDoDia, doneIn } from '../lib/aprender'

const SCORE = { acertei: 1, parcial: 0.5, errei: 0 }

export default function Home({ user, go }) {
  const [attempts, setAttempts] = useState(null)
  const [reviews, setReviews] = useState([])
  const [prog, setProg] = useState({ done: {}, q: {} })
  const [error, setError] = useState('')

  useEffect(() => {
    // Sem o progresso do Aprender (ex.: banco ainda sem a migração), o resto do Início segue funcionando
    Promise.all([myAttempts(), myReviews(), carregarProgresso().catch(() => ({ done: {}, q: {} }))])
      .then(([a, r, p]) => { setAttempts(a); setReviews(r); setProg(p) })
      .catch(e => setError(e.message))
  }, [user])

  if (error) return <p className="error">Não consegui carregar teus dados: {error}</p>
  if (!attempts) return <p className="muted">Carregando…</p>

  const latest = {}
  for (const a of attempts) if (a.self_rating) latest[a.question_id] = a.self_rating
  const due = reviews.filter(r => r.due_date <= today()).length
  const seen = Object.keys(latest).length
  const fresh = questions.length - seen
  const d = daysUntilExam()
  const hoje = deckDoDia(today())

  return (
    <div className="home">
      <div className="saudacao">
        <h1>E aí, {user.name.split(' ')[0]}!</h1>
        <p className="muted">{d > 1 ? `Faltam ${d} dias pra P2. Um pouquinho todo dia rende mais que virar a noite na véspera.` : d === 1 ? 'A P2 é amanhã! Hoje é dia de revisar o que tu mais erra e descansar.' : d === 0 ? 'Hoje é dia de prova. Boa sorte!' : 'A P2 já passou.'}</p>
      </div>
      {attempts.length === 0 && (
        <p className="warn-box">Primeira vez por aqui? Dá uma olhada em <Link to='guia' go={go}>Como usar</Link>: leva 2 minutos.</p>
      )}
      {d > 0 && <Hoje deck={hoje} prog={prog} due={due} fresh={fresh} go={go} />}

      {attempts.length === 0
        ? <p className="muted small vazio-nums">Teus números (revisões, questões treinadas e domínio por tópico) aparecem aqui depois da tua primeira questão.</p>
        : (
          <div className="stats">
            <div className="stat"><b>{d > 0 ? d : d === 0 ? 'Hoje!' : '—'}</b><span>{d > 0 ? 'dias pra P2' : 'P2'}</span></div>
            <div className="stat"><b>{due}</b><span>revisões pra hoje</span></div>
            <div className="stat"><b>{seen}/{questions.length}</b><span>questões que tu já treinou</span></div>
            <div className="stat"><b>{attempts.length}</b><span>respostas que tu escreveu</span></div>
          </div>
        )}

      {attempts.length > 0 && <div className="card">
        <h2>Como tu tá em cada tópico</h2>
        <p className="muted small">Média da tua última avaliação em cada questão. As que tu ainda não fez contam como zero.</p>
        {topics.map(t => {
          const qs = questions.filter(q => q.topic === t.id)
          const val = qs.reduce((s, q) => s + (SCORE[latest[q.id]] ?? 0), 0) / qs.length
          const done = qs.filter(q => latest[q.id]).length
          return (
            <div key={t.id} className="bar-row">
              <span className="bar-label">{t.title}</span>
              <div className="bar"><div style={{ width: `${Math.round(val * 100)}%` }} /></div>
              <span className="bar-val">{Math.round(val * 100)}% · {done}/{qs.length}</span>
            </div>
          )
        })}
      </div>}
    </div>
  )
}

// Uma ação principal pro dia, segundo o roteiro; o resto vira link secundário
function Hoje({ deck, prog, due, fresh, go }) {
  const n = deck ? doneIn(prog, deck.id) : 0
  return (
    <div className="card hoje">
      <h2>{deck ? `Hoje: ${deck.title}` : 'Hoje: revisão geral'}</h2>
      <p className="muted">{deck
        ? `${n} de ${deck.blocks} blocos entendidos. Primeiro entende, depois treina escrevendo.`
        : 'O roteiro acabou: refaz o que tu errou e escreve de cabeça, como na prova.'}</p>
      <div className="row">
        {deck
          ? <button className="primary" onClick={() => go('aprender', deck.id)}>{n === 0 ? 'Começar pelo bloco 1' : n < deck.blocks ? 'Continuar de onde parei' : 'Revisar este deck'}</button>
          : <button className="primary" onClick={() => go('praticar')}>Ir pras revisões</button>}
      </div>
      <p className="small hoje-depois">
        Depois: {due > 0 ? <Link to='praticar' go={go}>{due} {due === 1 ? 'revisão' : 'revisões'} de hoje</Link> : <Link to='praticar' go={go}>questões novas (ainda tem {fresh})</Link>}
        <span aria-hidden="true"> · </span><Link to='grupo' go={go}>corrigir colegas</Link>
      </p>
    </div>
  )
}

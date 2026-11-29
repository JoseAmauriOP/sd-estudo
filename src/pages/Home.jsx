import Link from '../components/Link'
import { useEffect, useState } from 'react'
import { myAttempts, myReviews } from '../lib/api'
import { questions, topics } from '../lib/bank'
import { daysUntilExam, today } from '../lib/srs'
import { deckDoDia, doneIn, readProgress } from '../lib/aprender'

const SCORE = { acertei: 1, parcial: 0.5, errei: 0 }

export default function Home({ user, go }) {
  const [attempts, setAttempts] = useState(null)
  const [reviews, setReviews] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([myAttempts(), myReviews()])
      .then(([a, r]) => { setAttempts(a); setReviews(r) })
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
      <div className="stats">
        <div className="stat"><b>{d > 0 ? d : d === 0 ? 'Hoje!' : '—'}</b><span>{d > 0 ? 'dias pra P2' : 'P2'}</span></div>
        <div className="stat"><b>{due}</b><span>revisões pra hoje</span></div>
        <div className="stat"><b>{seen}/{questions.length}</b><span>questões que tu já treinou</span></div>
        <div className="stat"><b>{attempts.length}</b><span>respostas que tu escreveu</span></div>
      </div>

      {d > 0 && (
        <div className="card hoje">
          <h2>Hoje no roteiro</h2>
          {hoje
            ? <p><b>{hoje.title}</b> · {doneIn(readProgress(), hoje.id)}/{hoje.blocks} blocos entendidos. <Link to='aprender' go={go}>Continuar na aba Aprender</Link></p>
            : <p>Revisão geral: refaz as <Link to='praticar' go={go}>revisões</Link> e as checagens que tu errou na aba <Link to='aprender' go={go}>Aprender</Link>.</p>}
        </div>
      )}

      <div className="card destaque">
        <h2>O que fazer agora</h2>
        <ol className="plan">
          <li><b>Entender:</b> segue o próximo bloco do roteiro na aba <Link to='aprender' go={go}>Aprender</Link>, slide por slide.</li>
          <li><b>Treinar:</b> {due > 0 ? <>começa pelas <Link to='praticar' go={go}>{due} revisões de hoje</Link></> : <>pega umas <Link to='praticar' go={go}>questões novas</Link> (ainda tem {fresh})</>}, respondendo de cabeça, sem olhar nada.</li>
          <li><b>Junto com a galera:</b> corrige a resposta dos colegas e explica um tópico pra eles na aba <Link to='grupo' go={go}>Grupo</Link>.</li>
        </ol>
      </div>

      <div className="card">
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
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { myAttempts, myReviews } from '../lib/api'
import { questions, topics } from '../lib/bank'
import { daysUntilExam, today } from '../lib/srs'

const SCORE = { acertei: 1, parcial: 0.5, errei: 0 }

export default function Home({ user, go }) {
  const [attempts, setAttempts] = useState(null)
  const [reviews, setReviews] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([myAttempts(user), myReviews(user)])
      .then(([a, r]) => { setAttempts(a); setReviews(r) })
      .catch(e => setError(e.message))
  }, [user])

  if (error) return <p className="error">Erro ao carregar: {error}</p>
  if (!attempts) return <p className="muted">Carregando…</p>

  const latest = {}
  for (const a of attempts) if (a.self_rating) latest[a.question_id] = a.self_rating
  const due = reviews.filter(r => r.due_date <= today()).length
  const seen = Object.keys(latest).length
  const fresh = questions.length - seen
  const d = daysUntilExam()

  return (
    <div className="home">
      <div className="stats">
        <div className="stat"><b>{d > 0 ? d : d === 0 ? 'Hoje!' : '—'}</b><span>{d > 0 ? 'dias até a P2' : 'P2'}</span></div>
        <div className="stat"><b>{due}</b><span>revisões para hoje</span></div>
        <div className="stat"><b>{seen}/{questions.length}</b><span>questões já praticadas</span></div>
        <div className="stat"><b>{attempts.length}</b><span>respostas escritas</span></div>
      </div>

      <div className="card">
        <h2>O que fazer agora</h2>
        <ol className="plan">
          <li><b>Entender:</b> leia um tópico na aba <a onClick={() => go('estudar')}>Estudar</a> (ou nos slides) sem pressa.</li>
          <li><b>Praticar:</b> {due > 0 ? <>faça suas <a onClick={() => go('praticar')}>{due} revisões de hoje</a> primeiro</> : <>pratique <a onClick={() => go('praticar')}>questões novas</a> ({fresh} restantes)</>}, respondendo de memória.</li>
          <li><b>Em grupo:</b> corrija as respostas dos colegas e explique um tópico na aba <a onClick={() => go('grupo')}>Grupo</a>.</li>
        </ol>
      </div>

      <div className="card">
        <h2>Domínio por tópico</h2>
        <p className="muted small">Média da sua última avaliação em cada questão (questões não praticadas contam como zero).</p>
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

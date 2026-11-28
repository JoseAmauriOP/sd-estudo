import { useEffect, useState } from 'react'
import CrossReview from './CrossReview'
import Feynman from './Feynman'
import Mock from './Mock'
import { groupAttempts, groupMembers, peerReviewsFor } from '../lib/api'
import { qById, topicTitle, topics } from '../lib/bank'
import { isShared } from '../lib/db'

const TABS = [
  ['cruzada', 'Correção cruzada'],
  ['lacunas', 'Painel de lacunas'],
  ['feynman', 'Explicar (Feynman)'],
  ['simulado', 'Simulado'],
]

export default function Group({ user }) {
  const [tab, setTab] = useState('cruzada')
  return (
    <div>
      <div className="card">
        <h2>Grupo <span className="chip">{user.group_code}</span></h2>
        {!isShared && <p className="warn-box">Modo local: sem banco compartilhado, você só verá seus próprios dados.</p>}
        <div className="topic-tabs">
          {TABS.map(([id, label]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>)}
        </div>
      </div>
      {tab === 'cruzada' && <CrossReview user={user} />}
      {tab === 'lacunas' && <Gaps user={user} />}
      {tab === 'feynman' && <Feynman user={user} />}
      {tab === 'simulado' && <Mock user={user} />}
    </div>
  )
}

const SCORE = { acertei: 1, parcial: 0.5, errei: 0 }

function Gaps({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    (async () => {
      try {
        const [ga, members] = await Promise.all([groupAttempts(user), groupMembers(user)])
        const prs = await peerReviewsFor(ga.map(a => a.id))
        setData({ ga, members, prs })
      } catch (e) { setError(e.message) }
    })()
  }, [user])
  if (error) return <p className="error">Erro: {error}</p>
  if (!data) return <p className="muted">Carregando…</p>

  // Cada avaliação (autoavaliação avaliada + correções de colegas) é uma amostra por ponto da rubrica
  const stats = {}
  const add = (qid, hits) => {
    const q = qById[qid]; if (!q) return
    q.rubric.forEach((_, i) => {
      const k = qid + '#' + i
      stats[k] ??= { qid, i, n: 0, hit: 0 }
      stats[k].n++
      if ((hits || []).includes(i)) stats[k].hit++
    })
  }
  for (const a of data.ga) if (a.self_rating) add(a.question_id, a.rubric_hits)
  for (const p of data.prs) {
    const a = data.ga.find(x => x.id === p.attempt_id)
    if (a) add(a.question_id, p.rubric_hits)
  }
  const gaps = Object.values(stats).map(s => ({ ...s, miss: 1 - s.hit / s.n })).filter(s => s.miss > 0)
    .sort((a, b) => b.miss - a.miss || b.n - a.n).slice(0, 12)

  // Domínio por membro × tópico (última avaliação de cada questão, só atividades em grupo)
  const latest = {}
  for (const a of data.ga) if (a.self_rating) (latest[a.user_id] ??= {})[a.question_id] = a.self_rating
  const cell = (uid, tid) => {
    const vals = Object.entries(latest[uid] || {}).filter(([qid]) => qById[qid]?.topic === tid).map(([, r]) => SCORE[r])
    return vals.length ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100) : null
  }

  return (
    <div>
      <div className="card">
        <h3>Pontos da rubrica que o grupo mais erra</h3>
        <p className="muted small">Baseado nas autoavaliações e correções cruzadas das atividades em grupo e simulados. Use esta lista para escolher o tema da próxima sessão juntos.</p>
        {gaps.length === 0 && <p className="muted">Ainda não há dados suficientes.</p>}
        <ol className="gaps">
          {gaps.map(g => (
            <li key={g.qid + g.i}>
              <b>{Math.round(g.miss * 100)}% erram</b> ({g.n} aval.) — {qById[g.qid].rubric[g.i]}
              <div className="muted small">{topicTitle(qById[g.qid].topic)} · {qById[g.qid].prompt.slice(0, 90)}…</div>
            </li>
          ))}
        </ol>
      </div>
      <div className="card">
        <h3>Domínio por pessoa e tópico (%)</h3>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Tópico</th>{data.members.map(m => <th key={m.id}>{m.name}</th>)}</tr></thead>
            <tbody>
              {topics.map(t => (
                <tr key={t.id}>
                  <td>{t.title}</td>
                  {data.members.map(m => { const v = cell(m.id, t.id); return <td key={m.id} className={v == null ? 'muted' : v >= 70 ? 'ok' : v >= 40 ? 'mid' : 'low'}>{v ?? '—'}</td> })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">Quem domina um tópico pode explicá-lo na aba Feynman para quem está com dificuldade.</p>
      </div>
    </div>
  )
}

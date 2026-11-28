import { useEffect, useState } from 'react'
import QuestionCycle from '../components/QuestionCycle'
import Rubric from '../components/Rubric'
import { addPeerReview, groupAttempts, groupMembers, myAttempts, peerReviewsFor } from '../lib/api'
import { qById } from '../lib/bank'

export default function CrossReview({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [reviewing, setReviewing] = useState(null)
  const [answering, setAnswering] = useState(null)

  async function load() {
    try {
      const [ga, members, mine] = await Promise.all([groupAttempts(user), groupMembers(user), myAttempts(user)])
      const prs = await peerReviewsFor(ga.map(a => a.id))
      setData({ ga, members, mine, prs })
    } catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [user])

  if (error) return <p className="error">Erro: {error}</p>
  if (!data) return <p className="muted">Carregando…</p>

  const nameOf = id => data.members.find(m => m.id === id)?.name || '?'
  const answeredQs = new Set(data.mine.map(a => a.question_id))
  const reviewedByMe = new Set(data.prs.filter(p => p.reviewer_id === user.id).map(p => p.attempt_id))
  const others = data.ga.filter(a => a.user_id !== user.id && qById[a.question_id])
  const toReview = others.filter(a => answeredQs.has(a.question_id) && !reviewedByMe.has(a.id))
  const lockedQs = [...new Set(others.filter(a => !answeredQs.has(a.question_id)).map(a => a.question_id))]
  const myShared = data.ga.filter(a => a.user_id === user.id)

  if (answering) {
    return (
      <>
        <button className="link" onClick={() => setAnswering(null)}>← voltar</button>
        <QuestionCycle question={qById[answering]} user={user} mode="grupo" onDone={() => { setAnswering(null); load() }} />
      </>
    )
  }
  if (reviewing) {
    return <ReviewForm attempt={reviewing} author={nameOf(reviewing.user_id)} user={user} onDone={() => { setReviewing(null); load() }} onCancel={() => setReviewing(null)} />
  }

  return (
    <div>
      <div className="card">
        <h3>Para você corrigir ({toReview.length})</h3>
        <p className="muted small">Corrigir a resposta de um colega pela rubrica treina você a reconhecer o que torna uma resposta completa — exatamente o que o professor faz.</p>
        {toReview.length === 0 && <p className="muted">Nada pendente.</p>}
        {toReview.map(a => (
          <div key={a.id} className="list-item">
            <div><b>{nameOf(a.user_id)}</b> · {qById[a.question_id].prompt.slice(0, 110)}…</div>
            <button className="secondary" onClick={() => setReviewing(a)}>Corrigir</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Bloqueadas — responda primeiro ({lockedQs.length})</h3>
        <p className="muted small">Colegas responderam estas questões. Você só vê a resposta deles depois de escrever a sua (correção às cegas).</p>
        {lockedQs.map(qid => (
          <div key={qid} className="list-item">
            <div>🔒 {qById[qid].prompt.slice(0, 120)}…</div>
            <button className="secondary" onClick={() => setAnswering(qid)}>Responder</button>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Correções que você recebeu</h3>
        {myShared.length === 0 && <p className="muted">Pratique no modo 👥 Grupo ou faça um simulado para seus colegas corrigirem.</p>}
        {myShared.map(a => {
          const rs = data.prs.filter(p => p.attempt_id === a.id)
          const q = qById[a.question_id]
          if (!q) return null
          return (
            <details key={a.id} className="list-block">
              <summary>{q.prompt.slice(0, 100)}… — <b>{rs.length}</b> correção(ões)</summary>
              <p className="pre small">{a.answer}</p>
              <p className="small">Sua autoavaliação: {(a.rubric_hits || []).length}/{q.rubric.length} pontos</p>
              {rs.map(r => (
                <div key={r.id} className="peer">
                  <b>{nameOf(r.reviewer_id)}</b>: {(r.rubric_hits || []).length}/{q.rubric.length} pontos
                  <Rubric items={q.rubric} hits={r.rubric_hits || []} readOnly />
                  {r.comment && <p className="pre">💬 {r.comment}</p>}
                </div>
              ))}
            </details>
          )
        })}
      </div>
    </div>
  )
}

function ReviewForm({ attempt, author, user, onDone, onCancel }) {
  const q = qById[attempt.question_id]
  const [hits, setHits] = useState([])
  const [comment, setComment] = useState('')
  const [showModel, setShowModel] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const toggle = i => setHits(h => (h.includes(i) ? h.filter(x => x !== i) : [...h, i]))

  async function save() {
    setSaving(true)
    try { await addPeerReview(user, attempt.id, hits, comment); onDone() } catch (e) { setError(e.message); setSaving(false) }
  }

  return (
    <div className="card">
      <button className="link" onClick={onCancel}>← voltar</button>
      <h2 className="prompt">{q.prompt}</h2>
      <h3>Resposta de {author}</h3>
      <p className="pre answer-box">{attempt.answer}</p>
      <h3>Quais pontos da rubrica a resposta cobre corretamente?</h3>
      <Rubric items={q.rubric} hits={hits} onToggle={toggle} />
      <button className="link" onClick={() => setShowModel(s => !s)}>{showModel ? 'Esconder' : 'Ver'} resposta-modelo</button>
      {showModel && <div className="model pre">{q.model_answer}</div>}
      <label>Comentário (o que faltou, o que está impreciso, uma pergunta para o colega)
        <textarea rows={4} value={comment} onChange={e => setComment(e.target.value)} />
      </label>
      <button className="primary" disabled={saving} onClick={save}>Enviar correção</button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

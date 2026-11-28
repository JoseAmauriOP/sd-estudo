import { useEffect, useState } from 'react'
import {
  addExplanation, addExplanationQuestion, answerExplanationQuestion,
  groupMembers, listExplanationQuestions, listExplanations,
} from '../lib/api'
import { topics } from '../lib/bank'

export default function Feynman({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [topic, setTopic] = useState(topics[0].id)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)

  async function load() {
    try {
      const [exps, members] = await Promise.all([listExplanations(user), groupMembers(user)])
      const qs = await listExplanationQuestions(exps.map(e => e.id))
      setData({ exps, members, qs })
    } catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [user])

  if (error) return <p className="error">Erro: {error}</p>
  if (!data) return <p className="muted">Carregando…</p>
  const nameOf = id => data.members.find(m => m.id === id)?.name || '?'
  const exps = data.exps.filter(e => e.topic_id === topic)

  async function publish() {
    setSaving(true)
    try { await addExplanation(user, topic, draft); setDraft(''); await load() } catch (e) { setError(e.message) }
    setSaving(false)
  }

  return (
    <div>
      <div className="card">
        <h3>Explique para o grupo (técnica de Feynman)</h3>
        <p className="muted small">Escolha um tópico e explique como se fosse para um colega que faltou à aula: defina cada termo, use um exemplo concreto e diga onde o mecanismo falha. Quem lê deixa pelo menos 2 perguntas; quem explicou responde. Onde você travar é exatamente o que precisa estudar.</p>
        <div className="topic-tabs">
          {topics.map(t => {
            const n = data.exps.filter(e => e.topic_id === t.id).length
            return <button key={t.id} className={t.id === topic ? 'on' : ''} onClick={() => setTopic(t.id)}>{t.title}{n ? ` (${n})` : ''}</button>
          })}
        </div>
      </div>

      {exps.map(e => (
        <Explanation key={e.id} exp={e} author={nameOf(e.user_id)} user={user} qs={data.qs.filter(q => q.explanation_id === e.id)} nameOf={nameOf} reload={load} />
      ))}

      <div className="card">
        <h3>Escrever minha explicação deste tópico</h3>
        <textarea rows={8} value={draft} onChange={e => setDraft(e.target.value)} placeholder="Explique com suas palavras…" />
        <button className="primary" disabled={draft.trim().length < 80 || saving} onClick={publish}>Publicar para o grupo</button>
        <span className="muted small"> mínimo de 80 caracteres</span>
      </div>
    </div>
  )
}

function Explanation({ exp, author, user, qs, nameOf, reload }) {
  const [q, setQ] = useState('')
  const [answers, setAnswers] = useState({})
  const mine = exp.user_id === user.id

  async function ask() { await addExplanationQuestion(user, exp.id, q); setQ(''); reload() }
  async function answer(id) { await answerExplanationQuestion(id, answers[id]); reload() }

  return (
    <div className="card">
      <div className="muted small">Explicação de <b>{author}</b> · {new Date(exp.created_at).toLocaleString('pt-BR')}</div>
      <p className="pre">{exp.content}</p>
      <h4>Perguntas ({qs.length})</h4>
      {qs.map(x => (
        <div key={x.id} className="peer">
          <b>{nameOf(x.user_id)}:</b> {x.question}
          {x.answer ? <p className="pre">↳ <b>{author}:</b> {x.answer}</p> : mine ? (
            <div className="row">
              <input value={answers[x.id] || ''} onChange={e => setAnswers(a => ({ ...a, [x.id]: e.target.value }))} placeholder="Sua resposta" />
              <button className="secondary" disabled={!answers[x.id]} onClick={() => answer(x.id)}>Responder</button>
            </div>
          ) : <p className="muted small">aguardando resposta de {author}</p>}
        </div>
      ))}
      {!mine && (
        <div className="row">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Pergunte um 'por quê' ou 'e se…' que a explicação não respondeu" />
          <button className="secondary" disabled={q.trim().length < 10} onClick={ask}>Perguntar</button>
        </div>
      )}
    </div>
  )
}

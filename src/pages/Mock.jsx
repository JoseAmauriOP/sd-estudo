import { useEffect, useState } from 'react'
import Rubric from '../components/Rubric'
import Timer from '../components/Timer'
import { createMock, listMocks, myAttempts, rateSimuladoAttempt, saveAttempt } from '../lib/api'
import { qById, questions, shuffle, topics } from '../lib/bank'

export default function Mock({ user }) {
  const [mocks, setMocks] = useState(null)
  const [mine, setMine] = useState([])
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)
  const [form, setForm] = useState({ title: 'Simulado', n: 4, minutes: 60, topic: 'all' })

  async function load() {
    try {
      const [m, a] = await Promise.all([listMocks(user), myAttempts(user)])
      setMocks(m.reverse()); setMine(a)
    } catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [user])

  if (error) return <p className="error">Não consegui carregar: {error}</p>
  if (!mocks) return <p className="muted">Carregando…</p>
  if (open) return <TakeMock mock={open} user={user} done={mine.filter(a => a.mock_exam_id === open.id)} onBack={() => { setOpen(null); load() }} />

  async function create() {
    const pool = questions.filter(q => form.topic === 'all' || q.topic === form.topic)
    const ids = shuffle(pool).slice(0, form.n).map(q => q.id)
    try { await createMock(user, form.title, ids, form.minutes); load() } catch (e) { setError(e.message) }
  }

  return (
    <div>
      <div className="card">
        <h3>Criar um simulado pro grupo</h3>
        <p className="muted small">Combinem um horário e façam todo mundo junto, sem consulta. No fim, cada um corrige a própria prova e as respostas vão pra galera corrigir também.</p>
        <div className="grid-form">
          <label>Título<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label>Nº de questões<input type="number" min={1} max={10} value={form.n} onChange={e => setForm({ ...form, n: +e.target.value })} /></label>
          <label>Duração (min)<input type="number" min={10} max={180} value={form.minutes} onChange={e => setForm({ ...form, minutes: +e.target.value })} /></label>
          <label>Tópico
            <select value={form.topic} onChange={e => setForm({ ...form, topic: e.target.value })}>
              <option value="all">O semestre todo</option>
              {topics.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </label>
        </div>
        <button className="primary" onClick={create}>Criar</button>
      </div>
      <div className="card">
        <h3>Simulados do grupo</h3>
        {mocks.length === 0 && <p className="vazio">Nenhum simulado ainda. Cria o primeiro!</p>}
        {mocks.map(m => {
          const did = mine.some(a => a.mock_exam_id === m.id)
          return (
            <div key={m.id} className="list-item">
              <div><b>{m.title}</b> · {m.question_ids.length} questões · {m.duration_min} min · {new Date(m.created_at).toLocaleDateString('pt-BR')}</div>
              <button className={did ? 'secondary' : 'primary'} onClick={() => setOpen(m)}>{did ? 'Ver / corrigir' : 'Fazer'}</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TakeMock({ mock, user, done, onBack }) {
  const [started, setStarted] = useState(null)
  const [answers, setAnswers] = useState({})
  const [saved, setSaved] = useState(done)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const qs = mock.question_ids.map(id => qById[id]).filter(Boolean)

  async function submit() {
    setSaving(true)
    try {
      const secs = Math.floor((Date.now() - started) / 1000)
      const out = []
      for (const q of qs) {
        out.push(await saveAttempt(user, {
          question_id: q.id, answer: answers[q.id]?.trim() || '(em branco)', rubric_hits: [], self_rating: null,
          mode: 'simulado', mock_exam_id: mock.id, seconds_spent: secs,
        }))
      }
      setSaved(out)
    } catch (e) { setError(e.message) }
    setSaving(false)
  }

  if (saved.length) {
    return (
      <div>
        <button className="link" onClick={onBack}>← voltar</button>
        <div className="card"><h2>{mock.title} — correção</h2><p className="muted small">Agora sim: compara cada resposta com o que não podia faltar e te avalia. A galera também vai poder corrigir.</p></div>
        {saved.map(a => <RateItem key={a.id} attempt={a} user={user} />)}
      </div>
    )
  }

  if (!started) {
    return (
      <div className="card">
        <button className="link" onClick={onBack}>← voltar</button>
        <h2>{mock.title}</h2>
        <p>{qs.length} questões · {mock.duration_min} minutos · sem consulta, hein.</p>
        <button className="primary" onClick={() => setStarted(Date.now())}>Começar agora</button>
      </div>
    )
  }

  return (
    <div>
      <div className="card sticky"><b>{mock.title}</b> <Timer start={started} limit={mock.duration_min * 60} /></div>
      {qs.map((q, i) => (
        <div key={q.id} className="card">
          <h3>Questão {i + 1}</h3>
          <p className="prompt">{q.prompt}</p>
          <textarea rows={8} value={answers[q.id] || ''} onChange={e => setAnswers(a => ({ ...a, [q.id]: e.target.value }))} />
        </div>
      ))}
      <button className="primary" disabled={saving} onClick={submit}>{saving ? 'Entregando…' : 'Entregar a prova'}</button>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function RateItem({ attempt, user }) {
  const q = qById[attempt.question_id]
  const [hits, setHits] = useState(attempt.rubric_hits || [])
  const [rating, setRating] = useState(attempt.self_rating)
  const toggle = i => setHits(h => (h.includes(i) ? h.filter(x => x !== i) : [...h, i]))
  async function rate(r) { await rateSimuladoAttempt(user, attempt, r, hits); setRating(r) }
  return (
    <div className="card">
      <p className="prompt">{q.prompt}</p>
      <p className="pre answer-box">{attempt.answer}</p>
      <Rubric items={q.rubric} hits={hits} onToggle={rating ? null : toggle} readOnly={!!rating} />
      <details><summary>Ver a resposta-modelo</summary><div className="model pre">{q.model_answer}</div></details>
      {rating ? <p>Tu marcou: <b>{rating}</b></p> : (
        <div className="row rate">
          <button className="bad" onClick={() => rate('errei')}>Errei</button>
          <button className="mid" onClick={() => rate('parcial')}>Parcial</button>
          <button className="good" onClick={() => rate('acertei')}>Acertei</button>
        </div>
      )}
    </div>
  )
}

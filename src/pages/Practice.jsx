import { useEffect, useState } from 'react'
import QuestionCycle from '../components/QuestionCycle'
import { myAttempts, myReviews } from '../lib/api'
import { qById, questions, shuffle, topics } from '../lib/bank'
import { today } from '../lib/srs'

export default function Practice({ user }) {
  const [mode, setMode] = useState(() => localStorage.getItem('sdestudo_mode') || 'solo')
  const [reviews, setReviews] = useState(null)
  const [seen, setSeen] = useState(new Set())
  const [queue, setQueue] = useState(null)
  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState([])
  const [topic, setTopic] = useState('all')
  const [error, setError] = useState('')

  useEffect(() => { localStorage.setItem('sdestudo_mode', mode) }, [mode])

  function load() {
    Promise.all([myReviews(user), myAttempts(user)])
      .then(([r, a]) => { setReviews(r); setSeen(new Set(a.map(x => x.question_id))) })
      .catch(e => setError(e.message))
  }
  useEffect(load, [user])

  if (error) return <p className="error">Não consegui carregar: {error}</p>
  if (!reviews) return <p className="muted">Carregando…</p>

  const due = reviews.filter(r => r.due_date <= today()).sort((a, b) => (a.due_date > b.due_date ? 1 : -1))
  const inTopic = q => topic === 'all' || q.topic === topic
  const fresh = questions.filter(q => !seen.has(q.id) && inTopic(q))

  function startQueue(ids) {
    setQueue(ids); setIdx(0); setResults([])
  }

  if (queue && idx < queue.length) {
    const q = qById[queue[idx]]
    return (
      <QuestionCycle
        key={q.id + idx}
        question={q}
        user={user}
        mode={mode}
        position={`${idx + 1} de ${queue.length}`}
        onDone={rating => { setResults(r => [...r, rating]); setIdx(i => i + 1) }}
      />
    )
  }

  if (queue && idx >= queue.length) {
    const count = k => results.filter(r => r === k).length
    return (
      <div className="card">
        <h2>{count('acertei') >= results.length * 0.7 ? 'Massa, mandou bem!' : 'Sessão concluída!'}</h2>
        <p>Foram {results.length} {results.length === 1 ? 'questão' : 'questões'}. Certas: <b>{count('acertei')}</b> · Parciais: <b>{count('parcial')}</b> · Erradas: <b>{count('errei')}</b></p>
        <p className="muted">As que tu errou voltam amanhã. Dá uma pausa de uns minutos antes da próxima: o intervalo ajuda a fixar.</p>
        <button className="primary" onClick={() => { setQueue(null); load() }}>Voltar</button>
      </div>
    )
  }

  return (
    <div className="practice">
      <div className="card">
        <h2>Vai treinar como?</h2>
        <div className="toggle">
          <button className={mode === 'solo' ? 'on' : ''} onClick={() => setMode('solo')}>👤 Solo</button>
          <button className={mode === 'grupo' ? 'on' : ''} onClick={() => setMode('grupo')}>👥 Grupo</button>
        </div>
        <p className="muted small">
          {mode === 'solo'
            ? 'Solo: tuas respostas ficam só pra ti.'
            : 'Grupo: tuas respostas vão pra Correção cruzada. Os colegas só veem depois de responder a mesma questão.'}
        </p>
      </div>

      <div className="card">
        <h2>Revisões de hoje</h2>
        {due.length ? (
          <>
            <p>Tem {due.length} {due.length === 1 ? 'questão' : 'questões'} esperando por ti hoje.</p>
            <button className="primary" onClick={() => startQueue(due.map(r => r.question_id).filter(id => qById[id]))}>Bora revisar</button>
          </>
        ) : <p className="muted">Nenhuma revisão pra hoje. Tá em dia!</p>}
      </div>

      <div className="card">
        <h2>Questões novas</h2>
        <label>Qual tópico?
          <select value={topic} onChange={e => setTopic(e.target.value)}>
            <option value="all">Todos, misturados</option>
            {topics.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
        <p className="muted small">Ainda tem {fresh.length} {fresh.length === 1 ? 'questão' : 'questões'} que tu não fez{topic !== 'all' ? ' neste tópico' : ''}. Misturar tópicos dá mais trabalho, mas fixa bem melhor.</p>
        <div className="row">
          <button className="primary" disabled={!fresh.length} onClick={() => startQueue(shuffle(fresh).slice(0, 5).map(q => q.id))}>Sessão de 5</button>
          <button className="secondary" disabled={!fresh.length} onClick={() => startQueue(shuffle(fresh).slice(0, 1).map(q => q.id))}>Só uma</button>
        </div>
      </div>
    </div>
  )
}

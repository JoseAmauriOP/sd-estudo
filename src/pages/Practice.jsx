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

  if (error) return <p className="error">Erro ao carregar: {error}</p>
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
        <h2>Sessão concluída 🎯</h2>
        <p>{results.length} questões: {count('acertei')} acertos, {count('parcial')} parciais, {count('errei')} erros.</p>
        <p className="muted">As que você errou voltam amanhã. Descanse alguns minutos antes da próxima sessão — o intervalo ajuda a fixar.</p>
        <button className="primary" onClick={() => { setQueue(null); load() }}>Voltar</button>
      </div>
    )
  }

  return (
    <div className="practice">
      <div className="card">
        <h2>Modo</h2>
        <div className="toggle">
          <button className={mode === 'solo' ? 'on' : ''} onClick={() => setMode('solo')}>👤 Solo</button>
          <button className={mode === 'grupo' ? 'on' : ''} onClick={() => setMode('grupo')}>👥 Grupo</button>
        </div>
        <p className="muted small">
          {mode === 'solo'
            ? 'Solo: suas respostas ficam só para você.'
            : 'Grupo: suas respostas ficam visíveis aos colegas na Correção cruzada (eles só veem depois de responder a mesma questão).'}
        </p>
      </div>

      <div className="card">
        <h2>Revisões de hoje</h2>
        {due.length ? (
          <>
            <p>{due.length} questões agendadas pela repetição espaçada.</p>
            <button className="primary" onClick={() => startQueue(due.map(r => r.question_id).filter(id => qById[id]))}>Começar revisões</button>
          </>
        ) : <p className="muted">Nenhuma revisão pendente hoje. 👍</p>}
      </div>

      <div className="card">
        <h2>Questões novas</h2>
        <label>Tópico
          <select value={topic} onChange={e => setTopic(e.target.value)}>
            <option value="all">Todos (misturados)</option>
            {topics.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
        <p className="muted small">{fresh.length} questões ainda não praticadas {topic !== 'all' && 'neste tópico'}. Misturar tópicos (intercalação) dá mais trabalho, mas fixa melhor.</p>
        <div className="row">
          <button className="primary" disabled={!fresh.length} onClick={() => startQueue(shuffle(fresh).slice(0, 5).map(q => q.id))}>Sessão de 5</button>
          <button className="secondary" disabled={!fresh.length} onClick={() => startQueue(shuffle(fresh).slice(0, 1).map(q => q.id))}>Só 1 questão</button>
        </div>
      </div>
    </div>
  )
}

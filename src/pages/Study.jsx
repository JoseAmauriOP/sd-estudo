import { useState } from 'react'
import { questions, refText, topics } from '../lib/bank'

// Leitura e compreensão, sem quiz: primeiro entender, depois praticar de memória.
export default function Study() {
  const [topic, setTopic] = useState(topics[0].id)
  const qs = questions.filter(q => q.topic === topic)
  return (
    <div className="study">
      <div className="card">
        <h2>Estudar com calma</h2>
        <p className="muted small">Aqui não tem pergunta nem cronômetro. Lê, tenta explicar em voz alta com tuas palavras e confere nos slides. Quando sentir que pegou o assunto, vai treinar de cabeça na aba Praticar.</p>
        <div className="topic-tabs">
          {topics.map(t => (
            <button key={t.id} className={t.id === topic ? 'on' : ''} onClick={() => setTopic(t.id)}>{t.title}</button>
          ))}
        </div>
      </div>
      {qs.map(q => (
        <details key={q.id} className="card study-item">
          <summary><b>{q.prompt}</b>{q.source === 'bibliografia' && <span className="chip amarelo">livro</span>}</summary>
          <div className="model pre">{q.model_answer}</div>
          {q.ref && <p className="muted small">{refText(q)}</p>}
          <h4>O que não pode faltar na resposta</h4>
          <ul>{q.rubric.map((r, i) => <li key={i}>{r}</li>)}</ul>
          <h4>Pra pensar</h4>
          <p className="followup">{q.elaboration}</p>
        </details>
      ))}
    </div>
  )
}

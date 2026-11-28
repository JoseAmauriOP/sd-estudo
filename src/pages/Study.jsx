import { useState } from 'react'
import { questions, topics } from '../lib/bank'

// Leitura e compreensão, sem quiz: primeiro entender, depois praticar de memória.
export default function Study() {
  const [topic, setTopic] = useState(topics[0].id)
  const qs = questions.filter(q => q.topic === topic)
  return (
    <div className="study">
      <div className="card">
        <h2>Estudar (leitura)</h2>
        <p className="muted small">Aqui não há pergunta nem cronômetro. Leia, tente explicar em voz alta cada resposta-modelo com suas palavras e confira nos slides. Quando sentir que entendeu, vá praticar de memória.</p>
        <div className="topic-tabs">
          {topics.map(t => (
            <button key={t.id} className={t.id === topic ? 'on' : ''} onClick={() => setTopic(t.id)}>{t.title}</button>
          ))}
        </div>
      </div>
      {qs.map(q => (
        <details key={q.id} className="card study-item">
          <summary><b>{q.prompt}</b>{q.source === 'bibliografia' && <span className="chip muted">bibliografia</span>}</summary>
          <div className="model pre">{q.model_answer}</div>
          <h4>Pontos que a resposta precisa ter</h4>
          <ul>{q.rubric.map((r, i) => <li key={i}>{r}</li>)}</ul>
          <h4>Para pensar</h4>
          <p className="followup">{q.elaboration}</p>
        </details>
      ))}
    </div>
  )
}

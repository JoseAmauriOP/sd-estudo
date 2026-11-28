import { useState } from 'react'
import Rubric from './Rubric'
import Timer from './Timer'
import { hasAI, gradeAnswer, reviewElaboration } from '../lib/ai'
import { saveAttempt } from '../lib/api'
import { topicTitle } from '../lib/bank'
import { RATING_LABEL } from '../lib/srs'

// Ciclo: 1) responder de memória → 2) conferir com a rubrica (+IA) → 3) aprofundar → 4) avaliar e agendar
export default function QuestionCycle({ question, user, mode, onDone, position }) {
  const [step, setStep] = useState('answer')
  const [start] = useState(Date.now())
  const [seconds, setSeconds] = useState(0)
  const [answer, setAnswer] = useState('')
  const [hits, setHits] = useState([])
  const [ai, setAi] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const [showModel, setShowModel] = useState(false)
  const [elab, setElab] = useState('')
  const [elabFb, setElabFb] = useState('')
  const [elabLoading, setElabLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const followup = ai?.followup || question.elaboration
  const toggle = i => setHits(h => (h.includes(i) ? h.filter(x => x !== i) : [...h, i]))

  function submitAnswer(blank = false) {
    if (blank) setAnswer('(não soube responder)')
    setSeconds(Math.floor((Date.now() - start) / 1000))
    setStep('assess')
  }

  async function askAI() {
    setAiLoading(true); setAiError('')
    try {
      const r = await gradeAnswer(question, answer)
      setAi(r)
      setHits(r.covered)
    } catch (e) { setAiError(e.message) }
    setAiLoading(false)
  }

  async function askElab() {
    setElabLoading(true)
    try { setElabFb(await reviewElaboration(question, followup, elab)) } catch (e) { setElabFb('Erro: ' + e.message) }
    setElabLoading(false)
  }

  async function finish(rating) {
    setSaving(true); setError('')
    try {
      await saveAttempt(user, {
        question_id: question.id,
        answer,
        rubric_hits: hits,
        self_rating: rating,
        elaboration: elab ? `${followup}\n---\n${elab}` : null,
        ai_feedback: ai ? JSON.stringify(ai) : null,
        mode,
        seconds_spent: seconds,
      })
      onDone(rating)
    } catch (e) { setError('Não foi possível salvar: ' + e.message); setSaving(false) }
  }

  const coverage = Math.round((hits.length / question.rubric.length) * 100)
  const suggested = coverage >= 80 ? 'acertei' : coverage >= 40 ? 'parcial' : 'errei'

  return (
    <div className="card cycle">
      <div className="cycle-head">
        <span className="chip">{topicTitle(question.topic)}</span>
        {question.source === 'bibliografia' && <span className="chip muted" title="Tema do cronograma coberto pela bibliografia, não pelos slides">bibliografia</span>}
        <span className="chip muted">{mode === 'grupo' ? '👥 grupo' : '👤 solo'}</span>
        {position && <span className="muted small">{position}</span>}
        {step === 'answer' && <Timer start={start} />}
      </div>
      <h2 className="prompt">{question.prompt}</h2>

      <ol className="steps">
        {['Responder', 'Conferir', 'Aprofundar', 'Avaliar'].map((s, i) => (
          <li key={s} className={['answer', 'assess', 'elaborate', 'rate'].indexOf(step) >= i ? 'on' : ''}>{s}</li>
        ))}
      </ol>

      {step === 'answer' && (
        <>
          <p className="hint">Escreva como na prova: sem consultar nada. Defina os termos, explique o mecanismo e discuta trade-offs.</p>
          <textarea
            autoFocus
            rows={10}
            value={answer}
            onChange={e => setAnswer(e.target.value)}
            placeholder="Sua resposta..."
          />
          <div className="row">
            <button className="primary" disabled={answer.trim().length < 20} onClick={() => submitAnswer()}>
              Terminei — conferir com a rubrica
            </button>
            <button className="ghost" onClick={() => submitAnswer(true)}>Não sei (ver a resposta)</button>
          </div>
        </>
      )}

      {step !== 'answer' && (
        <details className="your-answer" open={step === 'assess'}>
          <summary>Sua resposta ({Math.round(seconds / 60)} min)</summary>
          <p className="pre">{answer}</p>
        </details>
      )}

      {step === 'assess' && (
        <>
          <h3>Marque os pontos da rubrica que sua resposta cobriu de forma correta e explícita</h3>
          <Rubric items={question.rubric} hits={hits} partial={ai?.partial} onToggle={toggle} />
          {hasAI() ? (
            !ai && (
              <button className="secondary" onClick={askAI} disabled={aiLoading}>
                {aiLoading ? 'IA corrigindo…' : '✨ Pedir correção da IA'}
              </button>
            )
          ) : (
            <p className="muted small">Dica: com uma chave de IA (Configurações) você recebe correção automática pela rubrica.</p>
          )}
          {aiError && <p className="error">{aiError}</p>}
          {ai && (
            <div className="ai-box">
              <strong>Correção da IA — nota {ai.score}/10</strong>
              <p>{ai.feedback}</p>
              {ai.errors.length > 0 && (
                <>
                  <strong>Erros técnicos apontados:</strong>
                  <ul>{ai.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                </>
              )}
              <p className="muted small">A IA marcou os pontos acima; ajuste se discordar.</p>
            </div>
          )}
          <button className="link" onClick={() => setShowModel(s => !s)}>
            {showModel ? 'Esconder' : 'Mostrar'} resposta-modelo
          </button>
          {showModel && <div className="model pre">{question.model_answer}</div>}
          <div className="row">
            <button className="primary" onClick={() => { setShowModel(true); setStep('elaborate') }}>Continuar</button>
          </div>
        </>
      )}

      {step === 'elaborate' && (
        <>
          <div className="model pre"><strong>Resposta-modelo: </strong>{question.model_answer}</div>
          <h3>Pergunta de aprofundamento</h3>
          <p className="followup">{followup}</p>
          <textarea rows={5} value={elab} onChange={e => setElab(e.target.value)} placeholder="Responda com suas palavras (opcional, mas é onde o entendimento se consolida)" />
          {hasAI() && elab.trim().length > 15 && !elabFb && (
            <button className="secondary" onClick={askElab} disabled={elabLoading}>{elabLoading ? 'Verificando…' : '✨ Verificar com IA'}</button>
          )}
          {elabFb && <div className="ai-box">{elabFb}</div>}
          <div className="row">
            <button className="primary" onClick={() => setStep('rate')}>Continuar</button>
          </div>
        </>
      )}

      {step === 'rate' && (
        <>
          <h3>Como foi? (define quando esta questão volta)</h3>
          <p className="muted small">Você cobriu {hits.length} de {question.rubric.length} pontos ({coverage}%). Sugestão: <b>{RATING_LABEL[suggested]}</b>.</p>
          <div className="row rate">
            <button className="bad" disabled={saving} onClick={() => finish('errei')}>Errei / não sabia<small>volta amanhã</small></button>
            <button className="mid" disabled={saving} onClick={() => finish('parcial')}>Parcial<small>volta em 2 dias</small></button>
            <button className="good" disabled={saving} onClick={() => finish('acertei')}>Acertei<small>volta em 4 dias</small></button>
          </div>
          {error && <p className="error">{error}</p>}
        </>
      )}
    </div>
  )
}

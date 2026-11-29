import { useState } from 'react'
import Rubric from './Rubric'
import Timer from './Timer'
import { hasAI, gradeAnswer, reviewElaboration } from '../lib/ai'
import { saveAttempt } from '../lib/api'
import { refText, topicTitle } from '../lib/bank'
import { RATING_LABEL } from '../lib/srs'

// Ciclo: 1) responder de memória → 2) conferir com a rubrica (+IA) → 3) aprofundar → 4) avaliar e agendar
export default function QuestionCycle({ question, mode, onDone, position }) {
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
      await saveAttempt({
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
    } catch (e) { setError('Não consegui salvar: ' + e.message); setSaving(false) }
  }

  const coverage = Math.round((hits.length / question.rubric.length) * 100)
  const suggested = coverage >= 80 ? 'acertei' : coverage >= 40 ? 'parcial' : 'errei'

  return (
    <div className="card cycle">
      <div className="cycle-head">
        <span className="chip">{topicTitle(question.topic)}</span>
        {question.source === 'bibliografia' && <span className="chip muted" title="Esse assunto tá no cronograma, mas não nos slides; a resposta vem do Coulouris/Tanenbaum">livro</span>}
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
          <p className="hint">Escreve como se fosse a prova: sem olhar nada. Define os termos, explica como funciona e fala dos trade-offs.</p>
          <textarea
            autoFocus
            rows={10}
            value={answer}
            onChange={e => setAnswer(e.target.value)}
            placeholder="Tua resposta…"
          />
          <div className="row">
            <button className="primary" disabled={answer.trim().length < 20} onClick={() => submitAnswer()}>
              Terminei, quero conferir
            </button>
            <button className="ghost" onClick={() => submitAnswer(true)}>Não sei (ver a resposta)</button>
          </div>
        </>
      )}

      {step !== 'answer' && (
        <details className="your-answer" open={step === 'assess'}>
          <summary>Tua resposta ({Math.round(seconds / 60)} min)</summary>
          <p className="pre">{answer}</p>
        </details>
      )}

      {step === 'assess' && (
        <>
          <h3>Marca o que tua resposta explicou certinho (e com todas as letras)</h3>
          <Rubric items={question.rubric} hits={hits} partial={ai?.partial} onToggle={toggle} />
          {hasAI() ? (
            !ai && (
              <button className="secondary" onClick={askAI} disabled={aiLoading}>
                {aiLoading ? 'A IA tá corrigindo…' : '✨ Pedir pra IA corrigir'}
              </button>
            )
          ) : (
            <p className="muted small">Dica: se tu colocar uma chave de IA em Ajustes, ela corrige tua resposta pela rubrica.</p>
          )}
          {aiError && <p className="error">{aiError}</p>}
          {ai && (
            <div className="ai-box">
              <strong>A IA deu {ai.score}/10</strong>
              <p>{ai.feedback}</p>
              {ai.errors.length > 0 && (
                <>
                  <strong>O que tá errado:</strong>
                  <ul>{ai.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                </>
              )}
              <p className="muted small">A IA marcou os pontos ali em cima. Se discordar, é só ajustar.</p>
            </div>
          )}
          <button className="link" onClick={() => setShowModel(s => !s)}>
            {showModel ? 'Esconder' : 'Ver'} a resposta-modelo
          </button>
          {showModel && <div className="model pre">{question.model_answer}</div>}
          {showModel && question.ref && <p className="muted small">Pra conferir: {refText(question)}</p>}
          <div className="row">
            <button className="primary" onClick={() => { setShowModel(true); setStep('elaborate') }}>Continuar</button>
          </div>
        </>
      )}

      {step === 'elaborate' && (
        <>
          <div className="model pre"><strong>Resposta-modelo: </strong>{question.model_answer}</div>
          <h3>Agora pensa mais um pouco</h3>
          <p className="followup">{followup}</p>
          <textarea rows={5} value={elab} onChange={e => setElab(e.target.value)} placeholder="Responde com tuas palavras. É opcional, mas é aqui que o assunto gruda de vez." />
          {hasAI() && elab.trim().length > 15 && !elabFb && (
            <button className="secondary" onClick={askElab} disabled={elabLoading}>{elabLoading ? 'Conferindo…' : '✨ Pedir pra IA conferir'}</button>
          )}
          {elabFb && <div className="ai-box">{elabFb}</div>}
          <div className="row">
            <button className="primary" onClick={() => setStep('rate')}>Continuar</button>
          </div>
        </>
      )}

      {step === 'rate' && (
        <>
          <h3>E aí, como foi? (isso decide quando a questão volta)</h3>
          <p className="muted small">Tu cobriu {hits.length} de {question.rubric.length} pontos ({coverage}%). Pelo que marcou, seria: <b>{RATING_LABEL[suggested]}</b>.</p>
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

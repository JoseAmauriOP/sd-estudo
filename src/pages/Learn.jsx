import { useEffect, useState } from 'react'
import Md, { Inline } from '../components/Md'
import { deckDoDia, decks, doneIn, loadDeck, qKey, readProgress, saveProgress, toReview } from '../lib/aprender'
import { SLIDES_BASE } from '../lib/config'
import { today } from '../lib/srs'

const RATED = { ok: 'acertou', parcial: 'acertou em parte', errei: 'errou' }

// Aba "Aprender": cada slide do professor, na ordem, com explicação, exemplo, pegadinha e checagem.
// Vem antes do Praticar: primeiro entender, depois treinar de memória.
export default function Learn({ abrir = null }) {
  const [prog, setProg] = useState(readProgress)
  const [view, setView] = useState({ deck: abrir })
  const [contents, setContents] = useState({})
  const [error, setError] = useState('')

  const update = change => setProg(p => { const n = change(p); saveProgress(n); return n })
  const rate = (k, r) => update(p => ({ ...p, q: { ...p.q, [k]: r } }))
  const open = (deckId, si) => { setView({ deck: deckId, si }); window.scrollTo(0, 0) }

  useEffect(() => {
    const need = view.review ? decks.map(d => d.id) : view.deck ? [view.deck] : []
    const missing = need.filter(id => !contents[id])
    if (!missing.length) return
    Promise.all(missing.map(id => loadDeck(id).then(c => [id, c])))
      .then(list => setContents(cs => ({ ...cs, ...Object.fromEntries(list) })))
      .catch(e => setError(e.message))
  }, [view, contents])

  if (error) return <p className="error">Não consegui carregar o conteúdo: {error}</p>

  if (view.review) {
    if (decks.some(d => !contents[d.id])) return <p className="muted">Carregando…</p>
    const list = toReview(prog, contents)
    return (
      <div className="aprender">
        <button className="link voltar" onClick={() => setView({ deck: null })}>← Roteiro</button>
        <div className="card destaque">
          <h2>Revisar</h2>
          <p className="muted small">Perguntas que tu errou ou acertou em parte. Responde de novo sem olhar; quando acertar, ela sai daqui.</p>
        </div>
        {list.length === 0 && <p className="card">Nada pra revisar agora. Bora pro próximo bloco do roteiro.</p>}
        {list.map(x => (
          <div key={x.k}>
            <p className="muted small rev-src">{x.deck.title} · <button className="link" onClick={() => open(x.deck.id, x.si)}>{x.from}</button></p>
            <Check k={x.k} q={x.q} prev={prog.q[x.k]} rate={rate} />
          </div>
        ))}
      </div>
    )
  }

  if (!view.deck) return <Roteiro prog={prog} open={open} review={() => setView({ review: true })} />

  const deck = decks.find(d => d.id === view.deck)
  const c = contents[deck.id]
  if (!c) return <p className="muted">Carregando…</p>
  // Sem bloco escolhido: abre o primeiro ainda não entendido
  const si = view.si ?? Math.max(0, c.sections.findIndex(s => !prog.done[s.id]))
  const back = <button className="link voltar" onClick={() => setView({ deck: null })}>← Roteiro</button>
  const blocos = (
    <details className="card blocos">
      <summary>Todos os blocos de {deck.title} ({doneIn(prog, deck.id)}/{c.sections.length} entendidos)</summary>
      <ol>
        {c.sections.map((s, i) => (
          <li key={s.id} className={i === si ? 'on' : ''}>
            <button className="link" onClick={() => open(deck.id, i)}>{prog.done[s.id] ? '✓ ' : ''}{s.title}</button>
            <span className="muted small"> p. {s.pages[0]}–{s.pages[1]}</span>
          </li>
        ))}
        <li className={si === 'final' ? 'on' : ''}><button className="link" onClick={() => open(deck.id, 'final')}>★ Questões de prova</button></li>
      </ol>
    </details>
  )

  if (si === 'final') return (
    <div className="aprender">
      {back}{blocos}
      <div className="card destaque">
        <p className="muted small">{deck.title}</p>
        <h2>Questões de prova</h2>
        <p className="muted small">Discursivas, como na P2. Escreve a resposta inteira antes de abrir o gabarito: define os termos, explica o mecanismo e fala dos trade-offs.</p>
      </div>
      {c.final.map((q, i) => {
        const k = qKey(deck.id + '-final', i)
        return <Check key={k} k={k} q={{ type: 'open', ...q }} prev={prog.q[k]} rate={rate} />
      })}
    </div>
  )

  const s = c.sections[si]
  const done = !!prog.done[s.id]
  const next = () => open(deck.id, si + 1 < c.sections.length ? si + 1 : 'final')
  return (
    <div className="aprender">
      {back}{blocos}
      <div className="card destaque">
        <p className="muted small">{deck.title} · bloco {si + 1} de {c.sections.length}</p>
        <h2>{s.title}</h2>
        <p className="small"><span className="chip">Slides: {deck.title}, p. {s.pages[0]}–{s.pages[1]}</span></p>
      </div>
      {SLIDES_BASE && <Slides key={s.id} deck={deck.id} pages={s.pages} />}
      <div className="card"><h3>Explicação</h3><Md text={s.explain} /></div>
      <div className="card exemplo"><h3>Exemplo</h3><Md text={s.example} /></div>
      <div className="card pegadinha"><h3>Pegadinha de prova</h3><Md text={s.trap} /></div>
      <h3 className="secao">Checagem: responde sem olhar</h3>
      {s.check.map((q, i) => <Check key={qKey(s.id, i)} k={qKey(s.id, i)} q={q} prev={prog.q[qKey(s.id, i)]} rate={rate} />)}
      <div className="row">
        <button className="primary" onClick={() => { update(p => ({ ...p, done: { ...p.done, [s.id]: true } })); next() }}>
          {done ? '✓ Entendido · próximo' : 'Entendi este bloco · próximo'}
        </button>
        {done && <button className="ghost" onClick={() => update(p => { const d = { ...p.done }; delete d[s.id]; return { ...p, done: d } })}>Desmarcar</button>}
        {si > 0 && <button className="ghost" onClick={() => open(deck.id, si - 1)}>← Bloco anterior</button>}
      </div>
    </div>
  )
}

function Roteiro({ prog, open, review }) {
  const total = decks.reduce((n, d) => n + d.blocks, 0)
  const feitos = decks.reduce((n, d) => n + doneIn(prog, d.id), 0)
  const pendentes = Object.values(prog.q).filter(r => r !== 'ok').length
  const hoje = deckDoDia(today())
  return (
    <div className="aprender">
      <div className="card destaque">
        <h2>Aprender bloco por bloco</h2>
        <p className="muted small">O conteúdo dos slides do professor, na ordem, explicado em blocos curtos (cada um diz as páginas do PDF). Lê o bloco, responde a checagem sem olhar e só marca como entendido quando acertar. Depois vai treinar a escrita na aba Praticar.</p>
        <p><b>{feitos}</b>/{total} blocos entendidos{pendentes > 0 && <> · <button className="link" onClick={review}>{pendentes} {pendentes === 1 ? 'pergunta' : 'perguntas'} pra revisar</button></>}</p>
      </div>
      <h3 className="secao">Roteiro até a prova</h3>
      <div className="decks">
        {decks.map(d => {
          const n = doneIn(prog, d.id)
          return (
            <button key={d.id} className="card deck" onClick={() => open(d.id)}>
              <span className={d === hoje ? 'chip' : 'chip amarelo'}>{d === hoje ? `Hoje · ${d.day}` : d.day}</span>
              <b>{d.title}</b>
              <span className="muted small">{d.pages} páginas · {n}/{d.blocks} blocos</span>
              <span className="bar"><span style={{ width: `${Math.round(n / d.blocks * 100)}%` }} /></span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Check({ k, q, prev, rate }) {
  const [picked, setPicked] = useState(null)
  const [shown, setShown] = useState(false)
  const [mine, setMine] = useState(null)
  const before = prev && <p className="muted small">Da última vez: {RATED[prev]}</p>

  if (q.type === 'mc') return (
    <div className="card check">
      <p className="prompt"><Inline text={q.q} /></p>
      <div className="opcoes">
        {q.options.map((o, j) => (
          <button key={j} disabled={picked !== null}
            className={picked === null ? '' : j === q.answer ? 'certa' : j === picked ? 'errada' : ''}
            onClick={() => { setPicked(j); rate(k, j === q.answer ? 'ok' : 'errei') }}>
            <Inline text={o} />
          </button>
        ))}
      </div>
      {picked !== null && <Md text={q.why} className="md model" />}
      {before}
    </div>
  )

  return (
    <div className="card check">
      <p className="prompt"><Inline text={q.q} /></p>
      <textarea rows={4} aria-label="Tua resposta" placeholder="Escreve tua resposta antes de ver a do gabarito…" />
      {!shown && <button className="ghost" onClick={() => setShown(true)}>Ver resposta</button>}
      {shown && <>
        <Md text={q.answer} className="md model" />
        <div className="row toggle">
          <span className="small">Como foi?</span>
          {[['ok', 'Acertei'], ['parcial', 'Parcial'], ['errei', 'Errei']].map(([r, label]) => (
            <button key={r} className={mine === r ? 'on' : ''} onClick={() => { setMine(r); rate(k, r) }}>{label}</button>
          ))}
        </div>
      </>}
      {before}
    </div>
  )
}

// Prévia das páginas do bloco. Só aparece quando as imagens estão publicadas (SLIDES_BASE, ver issue #9).
function Slides({ deck, pages: [a, b] }) {
  const [pg, setPg] = useState(a)
  const src = n => `${SLIDES_BASE}/${deck}/${String(n).padStart(3, '0')}.jpg`
  return (
    <div className="card slides">
      <img src={src(pg)} alt={`Slide, página ${pg}`} />
      <div className="row">
        <button className="ghost" disabled={pg === a} onClick={() => setPg(pg - 1)} aria-label="Página anterior">←</button>
        <span className="small">página <b>{pg}</b> ({pg - a + 1} de {b - a + 1} do bloco)</span>
        <button className="ghost" disabled={pg === b} onClick={() => setPg(pg + 1)} aria-label="Próxima página">→</button>
      </div>
    </div>
  )
}

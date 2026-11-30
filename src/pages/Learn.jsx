import { useEffect, useState } from 'react'
import Md, { Inline } from '../components/Md'
import { aplicar, carregarProgresso, deckDoDia, decks, doneIn, loadDeck, qKey, toReview } from '../lib/aprender'
import { marcarAprender } from '../lib/api'
import { SLIDES_BASE } from '../lib/config'
import { today } from '../lib/srs'

const RATED = { ok: 'acertou', parcial: 'acertou em parte', errei: 'errou' }
// Rascunhos das respostas abertas: sobrevivem à troca de bloco ou de aba (somem ao recarregar a página)
const rascunhos = new Map()

// Aba "Aprender": cada slide do professor, na ordem, com explicação, exemplo, pegadinha e checagem.
// Vem antes do Praticar: primeiro entender, depois treinar de memória.
export default function Learn({ abrir = null }) {
  const [prog, setProg] = useState(null)
  const [view, setView] = useState({ deck: abrir })
  const [contents, setContents] = useState({})
  const [error, setError] = useState('')
  const [erroSalvar, setErroSalvar] = useState('')
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    carregarProgresso().then(setProg).catch(e => setError(e.message))
  }, [tentativa])

  // Atualiza na tela na hora e grava no banco; se falhar, avisa e volta pro que está salvo
  const marcar = (item, valor) => {
    setProg(p => aplicar(p, item, valor))
    setErroSalvar('')
    marcarAprender(item, valor).catch(e => {
      setErroSalvar(`Não consegui salvar teu progresso (${e.message}). Confere a internet e tenta de novo.`)
      carregarProgresso().then(setProg).catch(() => {})
    })
  }
  const rate = (k, r) => marcar(k, r)
  const open = (deckId, si) => { setView({ deck: deckId, si }); window.scrollTo(0, 0) }

  useEffect(() => {
    const need = view.review ? decks.map(d => d.id) : view.deck ? [view.deck] : []
    const missing = need.filter(id => !contents[id])
    if (!missing.length) return
    Promise.all(missing.map(id => loadDeck(id).then(c => [id, c])))
      .then(list => setContents(cs => ({ ...cs, ...Object.fromEntries(list) })))
      .catch(e => setError(e.message))
  }, [view, contents, tentativa])

  if (error) return (
    <div className="card">
      <p className="error">Não consegui carregar a aba Aprender ({error}).</p>
      <button className="secondary" onClick={() => { setError(''); setTentativa(n => n + 1) }}>Tentar de novo</button>
    </div>
  )
  if (!prog) return <p className="muted">Carregando…</p>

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
            {s.pages && <span className="muted small"> p. {s.pages[0]}–{s.pages[1]}</span>}
          </li>
        ))}
        {c.final.length > 0 && <li className={si === 'final' ? 'on' : ''}><button className="link" onClick={() => open(deck.id, 'final')}>★ Questões de prova</button></li>}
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
  const respondeu = s.check.every((_, i) => prog.q[qKey(s.id, i)])
  // Depois do último bloco: Questões de prova, ou o roteiro se o deck não tem (questionário de revisão)
  const next = () => si + 1 < c.sections.length ? open(deck.id, si + 1) : c.final.length ? open(deck.id, 'final') : setView({ deck: null })
  return (
    <div className="aprender">
      {back}{blocos}
      <div className="card destaque">
        <p className="muted small">{deck.title} · bloco {si + 1} de {c.sections.length}</p>
        <h2>{s.title}</h2>
        {s.pages && <p className="small"><span className="chip">Slides: {deck.title}, p. {s.pages[0]}–{s.pages[1]}</span></p>}
      </div>
      <div className={SLIDES_BASE && s.pages ? 'split' : ''}>
        {SLIDES_BASE && s.pages && <Slides key={s.id} deck={deck.id} pages={s.pages} />}
        <div>
          <div className="card"><h3>Explicação</h3><Md text={s.explain} /></div>
          {s.example && <div className="card exemplo"><h3>Exemplo</h3><Md text={s.example} /></div>}
          {s.trap && <div className="card pegadinha"><h3>Pegadinha de prova</h3><Md text={s.trap} /></div>}
        </div>
      </div>
      <h3 className="secao">Checagem: responde sem olhar</h3>
      {s.check.map((q, i) => <Check key={qKey(s.id, i)} k={qKey(s.id, i)} q={q} prev={prog.q[qKey(s.id, i)]} rate={rate} />)}
      {erroSalvar && <p className="error" role="alert">{erroSalvar}</p>}
      {!done && !respondeu && <p className="muted small">Responde todas as perguntas da checagem pra marcar o bloco como entendido.</p>}
      <div className="row">
        {done || respondeu
          ? <button className="primary" onClick={() => { if (!done) marcar(s.id, 'done'); next() }}>{done ? '✓ Entendido · próximo' : 'Entendi este bloco · próximo'}</button>
          : <button className="secondary" onClick={next}>Pular bloco</button>}
        {done && <button className="ghost" onClick={() => marcar(s.id, null)}>Desmarcar</button>}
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
              <span className="muted small">{d.pages ? `${d.pages} páginas` : 'Questões do professor e variações'} · {n}/{d.blocks} blocos</span>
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
  const [anterior] = useState(prev) // o que valia ao abrir; não muda com a resposta de agora
  const before = anterior && <p className="muted small">Da última vez: {RATED[anterior]}</p>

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
      <textarea rows={4} aria-label="Tua resposta" placeholder="Escreve tua resposta antes de ver a do gabarito…"
        defaultValue={rascunhos.get(k) || ''} onChange={e => rascunhos.set(k, e.target.value)} />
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

// Páginas do slide do bloco, ao lado da explicação. Setas do teclado passam as páginas (fora de campos de texto).
function Slides({ deck, pages: [a, b] }) {
  const [pg, setPg] = useState(a)
  const src = n => `${SLIDES_BASE}/${deck}/${String(n).padStart(3, '0')}.webp`
  const go = n => setPg(Math.min(Math.max(n, a), b))
  useEffect(() => {
    if (pg < b) new Image().src = src(pg + 1) // pré-carrega a próxima página
    const onKey = e => {
      if (/TEXTAREA|INPUT/.test(document.activeElement?.tagName)) return
      if (e.key === 'ArrowRight') go(pg + 1)
      if (e.key === 'ArrowLeft') go(pg - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const pages = Array.from({ length: b - a + 1 }, (_, i) => a + i)
  return (
    <div className="card slides">
      <img src={src(pg)} alt={`Slide, página ${pg}`} width="1100" height="825" />
      <div className="row">
        <button className="ghost" disabled={pg === a} onClick={() => go(pg - 1)} aria-label="Página anterior">←</button>
        <span className="small">página <b>{pg}</b> ({pg - a + 1} de {b - a + 1} do bloco)</span>
        <button className="ghost" disabled={pg === b} onClick={() => go(pg + 1)} aria-label="Próxima página">→</button>
      </div>
      {pages.length > 1 && (
        <div className="paginas">
          {pages.map(n => <button key={n} className={n === pg ? 'on' : ''} onClick={() => go(n)} aria-label={`Página ${n}`}>{n}</button>)}
        </div>
      )}
    </div>
  )
}

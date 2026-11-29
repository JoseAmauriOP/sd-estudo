import decks from '../data/aprender/decks.json'
import { marcarAprender, meuAprender } from './api'

export { decks }

// Cada deck vira um arquivo separado, carregado só quando aberto (fora do bundle principal)
const files = import.meta.glob(['../data/aprender/*.json', '!../data/aprender/decks.json'])
export const loadDeck = id => files[`../data/aprender/${id}.json`]().then(m => m.default)

// Progresso da aba Aprender: fica no banco, junto com o login (vale em qualquer aparelho)
const LEGADO = 'sdestudo_aprender' // versão anterior guardava só no navegador
const ITEM = /^[a-z0-9]+-([0-9]{2}|final)(#[0-9])?$/

export async function carregarProgresso() {
  const p = await meuAprender()
  let legado = null
  try { legado = JSON.parse(localStorage.getItem(LEGADO)) } catch { /* ilegível: ignora */ }
  if (!legado) return p
  // Sobe o que só existia neste navegador; o legado só é apagado depois que tudo foi gravado
  const itens = [
    ...Object.keys(legado.done || {}).filter(k => legado.done[k] && !p.done[k]).map(k => [k, 'done']),
    ...Object.entries(legado.q || {}).filter(([k, v]) => !p.q[k] && ['ok', 'parcial', 'errei'].includes(v)),
  ].filter(([k]) => ITEM.test(k))
  await Promise.all(itens.map(([k, v]) => marcarAprender(k, v)))
  const migrado = itens.reduce((acc, [k, v]) => aplicar(acc, k, v), p)
  try { localStorage.removeItem(LEGADO) } catch { /* sem armazenamento */ }
  return migrado
}

// Aplica uma marcação no estado local (valor nulo apaga)
export function aplicar(p, item, valor) {
  const campo = item.includes('#') ? 'q' : 'done'
  const novo = { ...p[campo] }
  if (valor == null) delete novo[item]
  else novo[item] = campo === 'done' ? true : valor
  return { ...p, [campo]: novo }
}

export const qKey = (blockId, i) => `${blockId}#${i}`
export const doneIn = (prog, deckId) => Object.keys(prog.done).filter(id => id.startsWith(deckId + '-')).length

// Perguntas marcadas como "errei" ou "parcial", em ordem de deck e bloco
export function toReview(prog, contents) {
  const out = []
  for (const deck of decks) {
    const c = contents[deck.id]
    if (!c) continue
    c.sections.forEach((s, si) => s.check.forEach((q, i) => {
      if (['errei', 'parcial'].includes(prog.q[qKey(s.id, i)])) out.push({ deck, si, k: qKey(s.id, i), q, from: s.title })
    }))
    c.final.forEach((q, i) => {
      const k = qKey(deck.id + '-final', i)
      if (['errei', 'parcial'].includes(prog.q[k])) out.push({ deck, si: 'final', k, q: { type: 'open', ...q }, from: 'Questões de prova' })
    })
  }
  return out
}

// Deck do dia segundo o roteiro ("29–30/11" ou "01/12"). Antes do roteiro: o primeiro; depois do último dia: null (revisão geral).
export function deckDoDia(hoje, ano = hoje.slice(0, 4)) {
  const iso = (d, m) => `${ano}-${m}-${d.padStart(2, '0')}`
  for (const d of decks) {
    const [, ini, fim = ini, mes] = d.day.match(/^(\d+)(?:–(\d+))?\/(\d+)$/)
    if (hoje <= iso(fim, mes)) return hoje < iso(ini, mes) && d !== decks[0] ? null : d
  }
  return null
}

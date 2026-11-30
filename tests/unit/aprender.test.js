import { describe, expect, it } from 'vitest'
import { decks, loadDeck, qKey, toReview } from '../../src/lib/aprender'

// Garante a qualidade do conteúdo da aba Aprender: qualquer bloco novo ou editado é validado aqui
describe('conteúdo da aba Aprender', () => {
  it('decks têm id único e dia do roteiro', () => {
    expect(new Set(decks.map(d => d.id)).size).toBe(decks.length)
    for (const d of decks) expect(d.day, d.id).toBeTruthy()
  })

  it.each(decks.map(d => [d.id, d]))('%s: blocos cobrem todas as páginas e estão completos', async (_id, d) => {
    const c = await loadDeck(d.id)
    expect(c.sections.length).toBe(d.blocks)
    // Deck sem páginas (questionário de revisão) não segue um PDF: só exige título, explicação e checagem
    const slides = !!d.pages
    let next = 1
    c.sections.forEach((s, i) => {
      expect(s.id).toBe(`${d.id}-${String(i + 1).padStart(2, '0')}`)
      if (slides) {
        expect(s.pages[0], `${s.id} começa onde o anterior terminou`).toBe(next)
        expect(s.pages[1]).toBeGreaterThanOrEqual(s.pages[0])
        next = s.pages[1] + 1
      } else expect(s.pages, `${s.id} sem páginas`).toBeUndefined()
      for (const f of slides ? ['title', 'explain', 'example', 'trap'] : ['title', 'explain']) expect(s[f]?.trim(), `${s.id}.${f}`).toBeTruthy()
      expect(s.check.length).toBeGreaterThanOrEqual(2)
      expect(s.check.length).toBeLessThanOrEqual(4)
      for (const q of s.check) {
        expect(['mc', 'open']).toContain(q.type)
        if (q.type === 'mc') {
          expect(q.options[q.answer], `${s.id}: índice da resposta`).toBeDefined()
          expect(q.why).toBeTruthy()
        } else expect(q.answer).toBeTruthy()
      }
    })
    if (slides) {
      expect(next - 1, 'último bloco termina na última página').toBe(d.pages)
      expect(c.final.length).toBeGreaterThanOrEqual(4)
    }
    for (const q of c.final) expect(q.q && q.answer).toBeTruthy()
    // Padrão do projeto: tratar o aluno por "tu"
    expect(JSON.stringify(c)).not.toMatch(/\bvocê/i)
  })

  it('questionário de revisão traz as 28 questões do professor, na ordem', async () => {
    const c = await loadDeck('revisao')
    const nums = c.sections.flatMap(s => s.check.map(q => q.q.match(/^\*\*Questão (\d+\.\d)\.\*\*/)?.[1]).filter(Boolean))
    const esperado = [2, 3, 3, 3, 3, 3, 3, 3, 3, 3].flatMap((n, t) => Array.from({ length: n }, (_, i) => `${t + 1}.${i + 1}`))
    expect(nums).toEqual(esperado)
  })

  it('revisar lista só o que foi marcado como errei ou parcial', async () => {
    const c = await loadDeck('mpi')
    const s = c.sections[0]
    const prog = { done: {}, q: { [qKey(s.id, 0)]: 'errei', [qKey(s.id, 1)]: 'ok', [qKey('mpi-final', 2)]: 'parcial' } }
    const list = toReview(prog, { mpi: c })
    expect(list.map(x => x.k)).toEqual([qKey(s.id, 0), qKey('mpi-final', 2)])
    expect(list[1].q.type).toBe('open')
  })
})

describe('deckDoDia', () => {
  it('segue o roteiro, inclusive dias com intervalo', async () => {
    const { deckDoDia } = await import('../../src/lib/aprender')
    expect(deckDoDia('2026-11-20').id).toBe('intro')
    expect(deckDoDia('2026-11-30').id).toBe('intro')
    expect(deckDoDia('2026-12-01').id).toBe('pthreads')
    expect(deckDoDia('2026-12-05').id).toBe('iot')
    expect(deckDoDia('2026-12-06').id).toBe('revisao')
    expect(deckDoDia('2026-12-07')).toBeNull()
  })
})

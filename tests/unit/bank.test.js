import { describe, expect, it } from 'vitest'
import data from '../../src/data/questions.json'
import decks from '../../src/data/aprender/decks.json'
import { qById, refText, shuffle, topicTitle } from '../../src/lib/bank'

// Garante a qualidade do banco de questões: qualquer questão nova é validada aqui
describe('banco de questões', () => {
  const { topics, questions } = data
  const topicIds = new Set(topics.map(t => t.id))

  it('tópicos têm id e título únicos', () => {
    expect(new Set(topics.map(t => t.id)).size).toBe(topics.length)
    expect(new Set(topics.map(t => t.title)).size).toBe(topics.length)
  })

  it('ids de questão são únicos e seguem o padrão <tópico>-NN', () => {
    expect(new Set(questions.map(q => q.id)).size).toBe(questions.length)
    for (const q of questions) expect(q.id, q.id).toMatch(new RegExp(`^${q.topic}-\\d{2}$`))
  })

  it.each(questions.map(q => [q.id, q]))('%s está completa e bem formada', (_id, q) => {
    expect(topicIds.has(q.topic)).toBe(true)
    expect(['slides', 'bibliografia']).toContain(q.source)
    expect([1, 2, 3, 4]).toContain(q.difficulty)
    expect(q.prompt.trim().length).toBeGreaterThan(40)
    expect(q.prompt.trim()).toMatch(/[?.'"]$/)
    expect(q.model_answer.trim().length).toBeGreaterThan(200)
    expect(q.elaboration.trim()).toMatch(/[?.]$/)
    expect(Array.isArray(q.rubric)).toBe(true)
    expect(q.rubric.length).toBeGreaterThanOrEqual(3)
    expect(q.rubric.length).toBeLessThanOrEqual(8)
    for (const item of q.rubric) expect(item.trim().length).toBeGreaterThan(5)
    expect(new Set(q.rubric).size).toBe(q.rubric.length)
    if (q.type !== undefined) expect(['explicar', 'simular', 'codigo', 'cenario', 'vf']).toContain(q.type)
    if (q.ref !== undefined) {
      expect(q.source, 'ref só em questão dos slides').toBe('slides')
      const deck = decks.find(d => d.id === q.ref.deck)
      expect(deck, 'deck da ref existe').toBeDefined()
      const [a, b] = q.ref.pages
      expect(a >= 1 && a <= b && b <= deck.pages, `páginas ${a}–${b} dentro do deck`).toBe(true)
    }
  })

  it('todo tópico tem pelo menos 3 questões', () => {
    for (const t of topics) expect(questions.filter(q => q.topic === t.id).length, t.id).toBeGreaterThanOrEqual(3)
  })

  it('helpers: qById e topicTitle', () => {
    expect(qById['fund-01'].topic).toBe('fund')
    expect(topicTitle('dead')).toBe('Deadlock')
    expect(topicTitle('inexistente')).toBe('inexistente')
    expect(refText({ ref: { deck: 'alg1', pages: [8, 12] } })).toBe('Slides: Algoritmos Distribuídos I, p. 8–12')
    expect(refText({})).toBeUndefined()
  })

  it('shuffle devolve uma permutação sem alterar o original', () => {
    const arr = [1, 2, 3, 4, 5, 6]
    const out = shuffle(arr)
    expect(arr).toEqual([1, 2, 3, 4, 5, 6])
    expect([...out].sort()).toEqual(arr)
  })
})

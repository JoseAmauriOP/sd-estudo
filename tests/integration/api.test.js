import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeLocal, makeRemote, setDb } from '../../src/lib/db'
import * as api from '../../src/lib/api'
import { createFakeSupabase } from '../support/fakeSupabase'

// Regras de negócio rodando contra os dois back-ends
const backends = {
  local: () => ({ db: makeLocal(localStorage) }),
  remoto: () => { const fake = createFakeSupabase(); return { db: makeRemote(fake), fake } },
}

describe.each(Object.entries(backends))('api com banco %s', (name, make) => {
  let ana, bia
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 28, 12))
    localStorage.clear()
    setDb(make().db)
    ana = await api.login('Ana', 'turma-1')
    bia = await api.login('Bia', 'turma-1')
  })
  afterEach(() => vi.useRealTimers())

  describe('login', () => {
    it('normaliza nome (trim) e código (trim + minúsculas)', async () => {
      const p = await api.login('  Caio  ', '  TURMA-1 ')
      expect(p).toMatchObject({ name: 'Caio', group_code: 'turma-1' })
    })
    it('é idempotente: mesmo nome + grupo = mesmo perfil', async () => {
      expect((await api.login('Ana', 'TURMA-1')).id).toBe(ana.id)
    })
    it('não cria pessoa duplicada por maiúscula, acento ou espaço', async () => {
      for (const variant of ['ana', 'ANA', '  Ana ', 'Aná']) expect((await api.login(variant, 'turma-1')).id).toBe(ana.id)
      expect(await api.groupMembers(ana)).toHaveLength(2)
      expect((await api.login('ana', 'turma-1')).name).toBe('Ana') // mantém o nome como foi cadastrado
    })
    it('nomes diferentes continuam sendo pessoas diferentes', async () => {
      expect((await api.login('Ana Paula', 'turma-1')).id).not.toBe(ana.id)
    })
    it('valida nome curto e grupo vazio', async () => {
      await expect(api.login('A', 'g')).rejects.toThrow(/2 letras/)
      await expect(api.login('Ana', '   ')).rejects.toThrow(/código do grupo/)
    })
  })

  describe('ensureProfile (sessão salva no navegador)', () => {
    it('devolve o perfil quando o id existe', async () => {
      expect((await api.ensureProfile(ana)).id).toBe(ana.id)
    })
    it('REGRESSÃO: sessão com id que não existe no banco é recuperada pelo nome + grupo', async () => {
      const stale = { ...ana, id: crypto.randomUUID() }
      const p = await api.ensureProfile(stale)
      expect(p.id).toBe(ana.id)
      // e agora salvar uma resposta funciona
      await expect(api.saveAttempt(p, { question_id: 'fund-01', answer: 'x', self_rating: 'errei', mode: 'solo' })).resolves.toBeTruthy()
    })
    it('sessão de quem nunca existiu no banco cria o perfil', async () => {
      const p = await api.ensureProfile({ id: 'id-local-velho', name: 'Davi', group_code: 'turma-1' })
      expect(p).toMatchObject({ name: 'Davi', group_code: 'turma-1' })
      expect(p.id).not.toBe('id-local-velho')
    })
    it('sessão vazia ou incompleta devolve null', async () => {
      expect(await api.ensureProfile(null)).toBeNull()
      expect(await api.ensureProfile({ id: ana.id })).toBeNull()
    })
  })

  describe('respostas e revisões', () => {
    it('salva a resposta e agenda a revisão conforme a avaliação', async () => {
      await api.saveAttempt(ana, { question_id: 'dead-01', answer: 'r', rubric_hits: [0, 1], self_rating: 'parcial', mode: 'solo' })
      const [a] = await api.myAttempts(ana)
      expect(a).toMatchObject({ user_id: ana.id, group_code: 'turma-1', question_id: 'dead-01', rubric_hits: [0, 1] })
      expect(await api.myReviews(ana)).toEqual([expect.objectContaining({ question_id: 'dead-01', box: 2, due_date: '2026-11-30' })])
    })
    it('responder de novo atualiza a mesma revisão (não duplica)', async () => {
      await api.saveAttempt(ana, { question_id: 'dead-01', answer: 'r', self_rating: 'errei', mode: 'solo' })
      await api.saveAttempt(ana, { question_id: 'dead-01', answer: 'r2', self_rating: 'acertei', mode: 'solo' })
      const reviews = await api.myReviews(ana)
      expect(reviews).toHaveLength(1)
      expect(reviews[0]).toMatchObject({ box: 3, due_date: '2026-12-02' })
      expect(await api.myAttempts(ana)).toHaveLength(2)
    })
    it('simulado não agenda revisão até a pessoa se corrigir', async () => {
      const mock = await api.createMock(ana, 'S1', ['dead-01'], 30)
      const a = await api.saveAttempt(ana, { question_id: 'dead-01', answer: 'r', self_rating: null, mode: 'simulado', mock_exam_id: mock.id })
      expect(await api.myReviews(ana)).toHaveLength(0)
      await api.rateSimuladoAttempt(ana, a, 'acertei', [0, 1, 2])
      expect((await api.myAttempts(ana))[0]).toMatchObject({ self_rating: 'acertei', rubric_hits: [0, 1, 2] })
      expect(await api.myReviews(ana)).toHaveLength(1)
    })
  })

  describe('grupo', () => {
    it('respostas solo nunca aparecem pro grupo', async () => {
      await api.saveAttempt(ana, { question_id: 'q1', answer: 'solo', self_rating: 'errei', mode: 'solo' })
      await api.saveAttempt(ana, { question_id: 'q1', answer: 'grupo', self_rating: 'errei', mode: 'grupo' })
      const ga = await api.groupAttempts(bia)
      expect(ga.map(a => a.answer)).toEqual(['grupo'])
    })
    it('grupos diferentes não se misturam', async () => {
      const caio = await api.login('Caio', 'outra-turma')
      await api.saveAttempt(caio, { question_id: 'q1', answer: 'x', self_rating: 'errei', mode: 'grupo' })
      expect(await api.groupAttempts(ana)).toHaveLength(0)
      expect((await api.groupMembers(ana)).map(m => m.name)).toEqual(['Ana', 'Bia'])
    })
    it('correção entre colegas é ligada à resposta', async () => {
      const a = await api.saveAttempt(ana, { question_id: 'q1', answer: 'x', self_rating: 'parcial', mode: 'grupo' })
      await api.addPeerReview(bia, a.id, [1], 'faltou trade-off')
      expect(await api.peerReviewsFor([a.id])).toEqual([expect.objectContaining({ reviewer_id: bia.id, rubric_hits: [1], comment: 'faltou trade-off' })])
      expect(await api.peerReviewsFor([])).toEqual([])
    })
    it('explicações e perguntas (Feynman)', async () => {
      const e = await api.addExplanation(ana, 'dead', 'explicação')
      const q = await api.addExplanationQuestion(bia, e.id, 'e se?')
      await api.answerExplanationQuestion(q.id, 'resposta')
      expect(await api.listExplanationQuestions([e.id])).toEqual([expect.objectContaining({ question: 'e se?', answer: 'resposta' })])
      expect((await api.listExplanations(bia))).toHaveLength(1)
    })
  })

  describe('resetProgress', () => {
    it('apaga só os dados de progresso da pessoa', async () => {
      const a1 = await api.saveAttempt(ana, { question_id: 'q1', answer: 'a', self_rating: 'errei', mode: 'grupo' })
      await api.saveAttempt(ana, { question_id: 'q2', answer: 'b', self_rating: 'acertei', mode: 'solo' })
      const b1 = await api.saveAttempt(bia, { question_id: 'q1', answer: 'c', self_rating: 'parcial', mode: 'grupo' })
      await api.addPeerReview(bia, a1.id, [0], 'na resposta da Ana')
      await api.addPeerReview(ana, b1.id, [1], 'Ana corrigiu a Bia')
      const exp = await api.addExplanation(ana, 'fund', 'explicação da Ana')

      await api.resetProgress(ana)

      expect(await api.myAttempts(ana)).toHaveLength(0)
      expect(await api.myReviews(ana)).toHaveLength(0)
      // Dados da Bia continuam
      expect(await api.myAttempts(bia)).toHaveLength(1)
      expect(await api.myReviews(bia)).toHaveLength(1)
      // Correção feita NA resposta da Ana some; correção que a Ana FEZ na Bia fica
      expect(await api.peerReviewsFor([a1.id])).toHaveLength(0)
      expect(await api.peerReviewsFor([b1.id])).toHaveLength(1)
      // Explicação continua, e o perfil também (dá pra seguir usando)
      expect((await api.listExplanations(ana)).map(e => e.id)).toEqual([exp.id])
      await expect(api.saveAttempt(ana, { question_id: 'q1', answer: 'de novo', self_rating: 'errei', mode: 'solo' })).resolves.toBeTruthy()
    })
    it('zerar sem nada salvo não dá erro', async () => {
      await expect(api.resetProgress(bia)).resolves.toBeUndefined()
    })
  })

  if (name === 'remoto') {
    it('simulados guardam a lista de questões como JSON', async () => {
      await api.createMock(ana, 'S', ['a-01', 'b-02'], 45)
      const [m] = await api.listMocks(bia)
      expect(m).toMatchObject({ title: 'S', question_ids: ['a-01', 'b-02'], duration_min: 45, created_by: ana.id })
    })
  }
})

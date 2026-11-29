// Camada api.js (o que as telas usam) rodando contra o Postgres real com o schema do Supabase
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from '../../src/lib/api'
import { as, people } from '../support/render'

describe('api', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 28, 12))
  })
  afterEach(() => vi.useRealTimers())

  describe('sessão', () => {
    it('entrar guarda o token no navegador e sessaoAtual devolve o perfil', async () => {
      const p = await api.entrar('Ana', 'turma-1', '1234')
      expect(p).toMatchObject({ name: 'Ana', group_code: 'turma-1', pinCriado: true })
      expect(api.getToken()).toMatch(/^[0-9a-f]{64}$/)
      expect((await api.sessaoAtual()).id).toBe(p.id)
    })

    it('erros de PIN viram mensagens amigáveis com o código', async () => {
      await api.entrar('Ana', 'turma-1', '1234')
      const err = await api.entrar('Ana', 'turma-1', '0000').catch(e => e)
      expect(err).toBeInstanceOf(api.AppError)
      expect(err.code).toBe('PIN_INCORRETO')
      expect(err.message).toBe('PIN errado. Tu ainda tem 4 tentativas antes de bloquear por 15 minutos.')
      await expect(api.entrar('Ana', 'turma-1', '12')).rejects.toThrow('O PIN tem que ter de 4 a 6 números.')
    })

    it('sessaoAtual sem token ou com token inválido devolve null e limpa o token', async () => {
      expect(await api.sessaoAtual()).toBeNull()
      localStorage.setItem(api.TOKEN_KEY, 'velho')
      expect(await api.sessaoAtual()).toBeNull()
      expect(api.getToken()).toBeNull()
    })

    it('sessão que expira no meio do uso avisa o app', async () => {
      const handler = vi.fn()
      window.addEventListener(api.SESSION_EVENT, handler)
      localStorage.setItem(api.TOKEN_KEY, 'invalido')
      await expect(api.myAttempts()).rejects.toMatchObject({ code: 'SESSAO_INVALIDA' })
      expect(handler).toHaveBeenCalledTimes(1)
      expect(api.getToken()).toBeNull()
      window.removeEventListener(api.SESSION_EVENT, handler)
    })

    it('sair encerra a sessão no servidor', async () => {
      await api.entrar('Ana', 'turma-1', '1234')
      const token = api.getToken()
      await api.sair()
      expect(api.getToken()).toBeNull()
      localStorage.setItem(api.TOKEN_KEY, token)
      expect(await api.sessaoAtual()).toBeNull()
    })

    it('trocar PIN', async () => {
      await api.entrar('Ana', 'turma-1', '1234')
      await expect(api.trocarPin('0000', '5678')).rejects.toMatchObject({ code: 'PIN_INCORRETO' })
      await api.trocarPin('1234', '5678')
      await api.sair()
      await expect(api.entrar('Ana', 'turma-1', '1234')).rejects.toMatchObject({ code: 'PIN_INCORRETO' })
      await expect(api.entrar('Ana', 'turma-1', '5678')).resolves.toBeTruthy()
    })
  })

  describe('respostas e revisões', () => {
    it('salva a resposta e agenda a revisão conforme a avaliação (data local)', async () => {
      await people('Ana')
      await api.saveAttempt({ question_id: 'dead-01', answer: 'r', rubric_hits: [0, 1], self_rating: 'parcial', mode: 'solo' })
      const [a] = await api.myAttempts()
      expect(a).toMatchObject({ question_id: 'dead-01', rubric_hits: [0, 1], self_rating: 'parcial', mode: 'solo' })
      expect(await api.myReviews()).toEqual([expect.objectContaining({ question_id: 'dead-01', box: 2, due_date: '2026-11-30' })])
    })

    it('responder de novo atualiza a mesma revisão', async () => {
      await people('Ana')
      await api.saveAttempt({ question_id: 'dead-01', answer: 'r', self_rating: 'errei', mode: 'solo' })
      await api.saveAttempt({ question_id: 'dead-01', answer: 'r2', self_rating: 'acertei', mode: 'solo' })
      expect(await api.myReviews()).toEqual([expect.objectContaining({ box: 3, due_date: '2026-12-02' })])
      expect(await api.myAttempts()).toHaveLength(2)
    })

    it('simulado só agenda revisão depois da autocorreção', async () => {
      await people('Ana')
      const mock = await api.createMock('S1', ['dead-01'], 30)
      const a = await api.saveAttempt({ question_id: 'dead-01', answer: 'r', self_rating: null, mode: 'simulado', mock_exam_id: mock.id })
      expect(await api.myReviews()).toHaveLength(0)
      await api.rateSimuladoAttempt(a, 'acertei', [0, 1, 2])
      expect((await api.myAttempts())[0]).toMatchObject({ self_rating: 'acertei', rubric_hits: [0, 1, 2] })
      expect(await api.myReviews()).toHaveLength(1)
    })

    it('zerar progresso', async () => {
      await people('Ana')
      await api.saveAttempt({ question_id: 'dead-01', answer: 'r', self_rating: 'errei', mode: 'grupo' })
      await api.resetProgress()
      expect(await api.myAttempts()).toEqual([])
      expect(await api.myReviews()).toEqual([])
    })
  })

  describe('grupo', () => {
    it('fluxo de correção cruzada pela api', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      as(ana)
      const a = await api.saveAttempt({ question_id: 'q-01', answer: 'da Ana', self_rating: 'parcial', mode: 'grupo' })
      as(bia)
      await expect(api.addPeerReview(a.id, [0], 'x')).rejects.toThrow('Responde essa questão antes de corrigir a do colega.')
      await api.saveAttempt({ question_id: 'q-01', answer: 'da Bia', self_rating: 'errei', mode: 'grupo' })
      await api.addPeerReview(a.id, [1], 'faltou trade-off')
      as(ana)
      const cc = await api.crossReview()
      expect(cc.recebidas).toEqual([expect.objectContaining({ reviewer_id: bia.id, comment: 'faltou trade-off' })])
      expect(cc.colegas).toEqual([expect.objectContaining({ user_id: bia.id, liberada: true, answer: 'da Bia' })])
    })

    it('membros, explicações e simulados', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      as(ana)
      const e = await api.addExplanation('dead', 'explicação '.repeat(10))
      as(bia)
      const q = await api.addExplanationQuestion(e.id, 'e se o nó cair?')
      as(ana)
      await api.answerExplanationQuestion(q.id, 'resposta')
      expect((await api.listExplanations())[0].perguntas).toEqual([expect.objectContaining({ question: 'e se o nó cair?', answer: 'resposta' })])
      expect((await api.groupMembers()).map(m => m.name).sort()).toEqual(['Ana', 'Bia'])
      await api.createMock('S', ['a-01', 'b-02'], 45)
      expect(await api.listMocks()).toEqual([expect.objectContaining({ title: 'S', question_ids: ['a-01', 'b-02'], duration_min: 45, created_by: ana.id })])
    })
  })
})

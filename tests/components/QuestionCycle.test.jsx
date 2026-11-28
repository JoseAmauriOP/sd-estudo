import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import QuestionCycle from '../../src/components/QuestionCycle'
import { qById } from '../../src/lib/bank'
import * as api from '../../src/lib/api'
import { makeRemote, setDb } from '../../src/lib/db'
import { setAIConfig } from '../../src/lib/ai'
import { createFakeSupabase } from '../support/fakeSupabase'
import { people, setup } from '../support/render'

const q = qById['dead-01'] // 5 pontos na rubrica

async function answerAndGoToRubric(user, text = 'Minha resposta com mais de vinte caracteres.') {
  await user.type(screen.getByPlaceholderText(/Tua resposta/), text)
  await user.click(screen.getByRole('button', { name: /Terminei, quero conferir/ }))
}

describe('<QuestionCycle /> — ciclo de uma questão', () => {
  it('só libera "conferir" com pelo menos 20 caracteres', async () => {
    const [ana] = await people('Ana')
    const { user } = setup(<QuestionCycle question={q} user={ana} mode="solo" onDone={() => {}} />)
    const btn = screen.getByRole('button', { name: /Terminei, quero conferir/ })
    expect(btn).toBeDisabled()
    await user.type(screen.getByPlaceholderText(/Tua resposta/), 'curta')
    expect(btn).toBeDisabled()
    await user.type(screen.getByPlaceholderText(/Tua resposta/), ' agora já passou dos vinte')
    expect(btn).toBeEnabled()
  })

  it('não mostra a resposta-modelo antes de a pessoa responder', async () => {
    const [ana] = await people('Ana')
    setup(<QuestionCycle question={q} user={ana} mode="solo" onDone={() => {}} />)
    expect(screen.queryByText(q.model_answer)).not.toBeInTheDocument()
    expect(screen.queryByText(q.rubric[0])).not.toBeInTheDocument()
  })

  it('fluxo completo: marca a rubrica, aprofunda, avalia e salva com agendamento', async () => {
    const [ana] = await people('Ana')
    const onDone = vi.fn()
    const { user } = setup(<QuestionCycle question={q} user={ana} mode="grupo" onDone={onDone} />)
    await answerAndGoToRubric(user)

    // Rubrica aparece; marca 4 de 5 (80% → sugestão "Acertei")
    for (const i of [0, 1, 2, 3]) await user.click(screen.getByLabelText(q.rubric[i]))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    // Etapa de aprofundamento mostra a pergunta e a resposta-modelo
    expect(screen.getByText(q.elaboration)).toBeInTheDocument()
    expect(screen.getByText(q.model_answer)).toBeInTheDocument()
    await user.type(screen.getByPlaceholderText(/tuas palavras/), 'porque sim')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(screen.getByText(/Tu cobriu 4 de 5 pontos \(80%\)/)).toBeInTheDocument()
    expect(screen.getByText(/seria:/).querySelector('b')).toHaveTextContent('Acertei')
    await user.click(screen.getByRole('button', { name: /^Parcial/ }))

    await waitFor(() => expect(onDone).toHaveBeenCalledWith('parcial'))
    const [saved] = await api.myAttempts(ana)
    expect(saved).toMatchObject({ question_id: 'dead-01', mode: 'grupo', self_rating: 'parcial', rubric_hits: [0, 1, 2, 3] })
    expect(saved.elaboration).toContain('porque sim')
    expect(saved.seconds_spent).toEqual(expect.any(Number))
    expect(await api.myReviews(ana)).toEqual([expect.objectContaining({ question_id: 'dead-01', box: 2 })])
  })

  it('"Não sei" leva direto pra conferência e registra que não soube', async () => {
    const [ana] = await people('Ana')
    const onDone = vi.fn()
    const { user } = setup(<QuestionCycle question={q} user={ana} mode="solo" onDone={onDone} />)
    await user.click(screen.getByRole('button', { name: /Não sei/ }))
    expect(screen.getByText(q.rubric[0])).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByText(/seria:/).querySelector('b')).toHaveTextContent('Errei')
    await user.click(screen.getByRole('button', { name: /^Errei/ }))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('errei'))
    expect((await api.myAttempts(ana))[0].answer).toBe('(não soube responder)')
  })

  it('sem chave de IA não mostra o botão da IA; com chave, a IA marca a rubrica', async () => {
    const [ana] = await people('Ana')
    const { user, unmount } = setup(<QuestionCycle question={q} user={ana} mode="solo" onDone={() => {}} />)
    await answerAndGoToRubric(user)
    expect(screen.queryByRole('button', { name: /IA corrigir/ })).not.toBeInTheDocument()
    unmount()

    setAIConfig({ key: 'k' })
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify({ covered: [1, 3], partial: [0], errors: ['Confundiu X com Y'], feedback: 'Faltou Z', score: 5, followup: 'E se falhar?' }) }] } }] }),
    })))
    const r2 = setup(<QuestionCycle question={q} user={ana} mode="solo" onDone={() => {}} />)
    await answerAndGoToRubric(r2.user)
    await r2.user.click(screen.getByRole('button', { name: /Pedir pra IA corrigir/ }))
    expect(await screen.findByText(/A IA deu 5\/10/)).toBeInTheDocument()
    expect(screen.getByText('Confundiu X com Y')).toBeInTheDocument()
    expect(screen.getByLabelText(q.rubric[1])).toBeChecked()
    expect(screen.getByLabelText(q.rubric[3])).toBeChecked()
    expect(screen.getByLabelText(q.rubric[0], { exact: false })).not.toBeChecked()
    expect(screen.getByText('parcial (IA)')).toBeInTheDocument()
    await r2.user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByText('E se falhar?')).toBeInTheDocument() // pergunta personalizada substitui a padrão
    vi.unstubAllGlobals()
  })

  it('mostra erro amigável se o banco recusar e deixa tentar de novo', async () => {
    const fake = createFakeSupabase()
    setDb(makeRemote(fake))
    const ghost = { id: crypto.randomUUID(), name: 'Fantasma', group_code: 'turma-1' }
    const onDone = vi.fn()
    const { user } = setup(<QuestionCycle question={q} user={ghost} mode="solo" onDone={onDone} />)
    await answerAndGoToRubric(user)
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await user.click(screen.getByRole('button', { name: /^Acertei/ }))
    expect(await screen.findByText(/Não consegui salvar/)).toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /^Acertei/ })).toBeEnabled()
  })
})

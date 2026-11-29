import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import Settings, { CONFIRM_WORD } from '../../src/pages/Settings'
import * as api from '../../src/lib/api'
import { as, people, setup } from '../support/render'

async function withProgress() {
  const [ana, bia] = await people('Ana', 'Bia')
  as(bia)
  await api.saveAttempt({ question_id: 'fund-01', answer: 'b', self_rating: 'errei', mode: 'grupo' })
  as(ana)
  await api.saveAttempt({ question_id: 'fund-01', answer: 'a', self_rating: 'errei', mode: 'grupo' })
  return { ana, bia }
}

describe('<Settings /> — zerar progresso', () => {
  it('pede confirmação digitando a palavra antes de apagar', async () => {
    const { ana } = await withProgress()
    const { user } = setup(<Settings user={ana} onLogout={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Zerar meu progresso' }))
    const apagar = screen.getByRole('button', { name: 'Sim, apagar tudo' })
    expect(apagar).toBeDisabled()
    await user.type(screen.getByLabelText('Confirmação'), 'zera')
    expect(apagar).toBeDisabled()
    await user.clear(screen.getByLabelText('Confirmação'))
    await user.type(screen.getByLabelText('Confirmação'), CONFIRM_WORD.toLowerCase()) // aceita minúsculas
    expect(apagar).toBeEnabled()
    await user.click(apagar)
    expect(await screen.findByText(/progresso foi zerado/)).toBeInTheDocument()
    expect(await api.myAttempts()).toHaveLength(0)
  })

  it('cancelar não apaga nada', async () => {
    const { ana } = await withProgress()
    const { user } = setup(<Settings user={ana} onLogout={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Zerar meu progresso' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('button', { name: 'Sim, apagar tudo' })).not.toBeInTheDocument()
    expect(await api.myAttempts()).toHaveLength(1)
  })

  it('zerar uma pessoa não mexe no progresso dos colegas', async () => {
    const { ana, bia } = await withProgress()
    const { user } = setup(<Settings user={ana} onLogout={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Zerar meu progresso' }))
    await user.type(screen.getByLabelText('Confirmação'), CONFIRM_WORD)
    await user.click(screen.getByRole('button', { name: 'Sim, apagar tudo' }))
    await screen.findByText(/progresso foi zerado/)
    as(bia)
    expect(await api.myAttempts()).toHaveLength(1)
  })

  it('erro ao zerar aparece pra pessoa', async () => {
    const { ana } = await withProgress()
    vi.spyOn(api, 'resetProgress').mockRejectedValueOnce(new Error('sem rede'))
    const { user } = setup(<Settings user={ana} onLogout={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Zerar meu progresso' }))
    await user.type(screen.getByLabelText('Confirmação'), CONFIRM_WORD)
    await user.click(screen.getByRole('button', { name: 'Sim, apagar tudo' }))
    expect(await screen.findByText('Não consegui zerar: sem rede')).toBeInTheDocument()
  })

  it('mostra nome, grupo e o tipo de banco', async () => {
    const [ana] = await people('Ana')
    setup(<Settings user={ana} onLogout={() => {}} />)
    expect(screen.getByText(/Tu tá como/)).toHaveTextContent('Ana')
    expect(screen.getByText(/Banco:/)).toHaveTextContent('compartilhado')
  })

  it('trocar o PIN', async () => {
    const [ana] = await people('Ana')
    const { user } = setup(<Settings user={ana} onLogout={() => {}} />)
    const botao = screen.getByRole('button', { name: 'Trocar PIN' })
    await user.type(screen.getByLabelText('PIN atual'), '0000')
    await user.type(screen.getByLabelText(/PIN novo/), '5678')
    await user.click(botao)
    expect(await screen.findByText(/PIN errado/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('PIN atual'))
    await user.type(screen.getByLabelText('PIN atual'), '1234')
    await user.click(botao)
    expect(await screen.findByText(/PIN trocado!/)).toBeInTheDocument()
    await api.sair()
    await expect(api.entrar('Ana', 'turma-1', '5678')).resolves.toBeTruthy()
  })
})

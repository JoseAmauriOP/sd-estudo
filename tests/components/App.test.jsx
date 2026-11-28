import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import App, { SESSION, TABS } from '../../src/App'
import * as api from '../../src/lib/api'
import { makeRemote, setDb } from '../../src/lib/db'
import { createFakeSupabase } from '../support/fakeSupabase'
import { setup } from '../support/render'

describe('<App /> — sessão e navegação', () => {
  beforeEach(() => { location.hash = '' })

  it('sem sessão mostra o login; entrar leva pro início', async () => {
    const { user } = setup(<App />)
    await user.type(await screen.findByLabelText(/Como tu te chama/), 'Ana')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E aí, Ana!')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(SESSION))).toMatchObject({ name: 'Ana', group_code: 'sd-ufc-2026' })
  })

  it('REGRESSÃO: sessão antiga com id inexistente no banco é recuperada e salvar funciona', async () => {
    const fake = createFakeSupabase()
    setDb(makeRemote(fake))
    // Simula quem entrou quando o app estava em modo local: id que o banco nunca viu
    localStorage.setItem(SESSION, JSON.stringify({ id: crypto.randomUUID(), name: 'Amauri', group_code: 'sd-ufc-2026' }))
    setup(<App />)
    expect(await screen.findByText('E aí, Amauri!')).toBeInTheDocument()
    const session = JSON.parse(localStorage.getItem(SESSION))
    expect(fake.tables.profiles.map(p => p.id)).toContain(session.id)
    await expect(api.saveAttempt(session, { question_id: 'fund-01', answer: 'x', self_rating: 'errei', mode: 'solo' })).resolves.toBeTruthy()
  })

  it('sessão corrompida no navegador volta pro login sem quebrar', async () => {
    localStorage.setItem(SESSION, '{isso não é json')
    setup(<App />)
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('tem a aba "Como usar" e navega pelas abas', async () => {
    expect(TABS.map(t => t[1])).toContain('Como usar')
    const ana = await api.login('Ana', 'sd-ufc-2026')
    localStorage.setItem(SESSION, JSON.stringify(ana))
    const { user } = setup(<App />)
    await screen.findByText('E aí, Ana!')
    await user.click(screen.getByRole('button', { name: 'Como usar' }))
    expect(screen.getByRole('heading', { name: 'Como usar o SD Estudo' })).toBeInTheDocument()
    expect(location.hash).toBe('#guia')
    await user.click(screen.getByRole('button', { name: 'Bora treinar' }))
    expect(screen.getByRole('heading', { name: 'Vai treinar como?' })).toBeInTheDocument()
  })

  it('rodapé tem links pra reportar erro e contribuir', async () => {
    const ana = await api.login('Ana', 'sd-ufc-2026')
    localStorage.setItem(SESSION, JSON.stringify(ana))
    setup(<App />)
    await screen.findByText('E aí, Ana!')
    expect(screen.getByRole('link', { name: /Achou um erro/ })).toHaveAttribute('href', expect.stringMatching(/\/issues\/new\/choose$/))
    expect(screen.getByRole('link', { name: /Quer ajudar no projeto/ })).toHaveAttribute('href', expect.stringMatching(/CONTRIBUTING\.md$/))
  })

  it('hash desconhecido cai no início', async () => {
    location.hash = '#nao-existe'
    const ana = await api.login('Ana', 'sd-ufc-2026')
    localStorage.setItem(SESSION, JSON.stringify(ana))
    setup(<App />)
    expect(await screen.findByText('E aí, Ana!')).toBeInTheDocument()
  })

  it('sair limpa a sessão', async () => {
    const ana = await api.login('Ana', 'sd-ufc-2026')
    localStorage.setItem(SESSION, JSON.stringify(ana))
    const { user } = setup(<App />)
    await screen.findByText('E aí, Ana!')
    await user.click(screen.getByRole('button', { name: 'Ajustes' }))
    await user.click(screen.getByRole('button', { name: 'Sair' }))
    await waitFor(() => expect(localStorage.getItem(SESSION)).toBeNull())
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('quem entra depois de alguém sair cai no Início (não em Ajustes)', async () => {
    const ana = await api.login('Ana', 'sd-ufc-2026')
    localStorage.setItem(SESSION, JSON.stringify(ana))
    const { user } = setup(<App />)
    await screen.findByText('E aí, Ana!')
    await user.click(screen.getByRole('button', { name: 'Ajustes' }))
    await user.click(screen.getByRole('button', { name: 'Sair' }))
    await user.type(await screen.findByLabelText(/Como tu te chama/), 'Bia')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E aí, Bia!')).toBeInTheDocument()
    expect(location.hash).toBe('#inicio')
  })

  it('links internos são links de verdade (acessíveis por teclado)', async () => {
    const ana = await api.login('Ana', 'sd-ufc-2026')
    localStorage.setItem(SESSION, JSON.stringify(ana))
    const { user } = setup(<App />)
    const link = await screen.findByRole('link', { name: 'Como usar' })
    expect(link).toHaveAttribute('href', '#guia')
    await user.click(link)
    expect(screen.getByRole('heading', { name: 'Como usar o SD Estudo' })).toBeInTheDocument()
  })
})

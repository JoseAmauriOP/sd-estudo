import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import App, { SESSION, TABS } from '../../src/App'
import * as api from '../../src/lib/api'
import { sql } from '../support/db'
import { people, setup } from '../support/render'

async function login(user, name, pin = '1234') {
  await user.clear(await screen.findByLabelText(/Como tu te chama/))
  await user.type(screen.getByLabelText(/Como tu te chama/), name)
  await user.type(screen.getByLabelText(/PIN/), pin)
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('<App /> — sessão e navegação', () => {
  beforeEach(() => { location.hash = '' })

  it('primeiro acesso: cria a conta com PIN e avisa pra guardar o PIN', async () => {
    const { user } = setup(<App />)
    await login(user, 'Ana', '2468')
    expect(await screen.findByText('E aí, Ana!')).toBeInTheDocument()
    expect(screen.getByText(/PIN criado!/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fechar aviso' }))
    expect(screen.queryByText(/PIN criado!/)).toBeNull()
    expect(JSON.parse(localStorage.getItem(SESSION))).toEqual({ name: 'Ana', group_code: 'sd-ufc-2026' })
  })

  it('PIN errado mostra quantas tentativas restam e limpa o campo', async () => {
    await api.entrar('Ana', 'sd-ufc-2026', '1234')
    await api.sair()
    const { user } = setup(<App />)
    await login(user, 'Ana', '9999')
    expect(await screen.findByRole('alert')).toHaveTextContent('PIN errado. Tu ainda tem 4 tentativas')
    expect(screen.getByLabelText(/PIN/)).toHaveValue('')
  })

  it('o campo de PIN só aceita números', async () => {
    const { user } = setup(<App />)
    await user.type(await screen.findByLabelText(/PIN/), '12ab34')
    expect(screen.getByLabelText(/PIN/)).toHaveValue('1234')
  })

  it('sessão salva e válida entra direto, sem pedir PIN de novo', async () => {
    await people('Ana')
    setup(<App />)
    expect(await screen.findByText('E aí, Ana!')).toBeInTheDocument()
  })

  it('MIGRAÇÃO: quem usava a versão antiga (sem token) vê o login com nome e grupo preenchidos', async () => {
    localStorage.setItem(SESSION, JSON.stringify({ id: crypto.randomUUID(), name: 'Amauri', group_code: 'sd-ufc-2026' }))
    const [velho] = await sql(`insert into profiles (name, group_code) values ('Amauri', 'sd-ufc-2026') returning id`)
    const { user } = setup(<App />)
    expect(await screen.findByLabelText(/Como tu te chama/)).toHaveValue('Amauri')
    expect(screen.getByLabelText(/Código do grupo/)).toHaveValue('sd-ufc-2026')
    await user.type(screen.getByLabelText(/PIN/), '1357')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E aí, Amauri!')).toBeInTheDocument()
    expect((await api.sessaoAtual()).id).toBe(velho.id) // mesma conta de antes
  })

  it('sessão que expira no meio do uso volta pro login com aviso', async () => {
    const { user } = setup(<App />)
    await login(user, 'Ana')
    await screen.findByText('E aí, Ana!')
    await sql('delete from sessions')
    await user.click(screen.getByRole('button', { name: 'Praticar' }))
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByText(/Tua sessão expirou/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Como tu te chama/)).toHaveValue('Ana')
  })

  it('tem a aba "Como usar" e navega pelas abas', async () => {
    expect(TABS.map(t => t[1])).toContain('Como usar')
    await people('Ana')
    const { user } = setup(<App />)
    await screen.findByText('E aí, Ana!')
    await user.click(screen.getByRole('button', { name: 'Como usar' }))
    expect(screen.getByRole('heading', { name: 'Como usar o SD Estudo' })).toBeInTheDocument()
    expect(location.hash).toBe('#guia')
    await user.click(screen.getByRole('button', { name: 'Bora treinar' }))
    expect(screen.getByRole('heading', { name: 'Vai treinar como?' })).toBeInTheDocument()
  })

  it('rodapé tem links pra reportar erro e contribuir', async () => {
    await people('Ana')
    setup(<App />)
    await screen.findByText('E aí, Ana!')
    expect(screen.getByRole('link', { name: /Achou um erro/ })).toHaveAttribute('href', expect.stringMatching(/\/issues\/new\/choose$/))
    expect(screen.getByRole('link', { name: /Quer ajudar no projeto/ })).toHaveAttribute('href', expect.stringMatching(/CONTRIBUTING\.md$/))
  })

  it('hash desconhecido cai no início', async () => {
    location.hash = '#nao-existe'
    await people('Ana')
    setup(<App />)
    expect(await screen.findByText('E aí, Ana!')).toBeInTheDocument()
  })

  it('sair encerra a sessão no servidor e quem entra depois cai no Início', async () => {
    await api.entrar('Ana', 'turma-1', '1234')
    const tokenAna = api.getToken()
    const { user } = setup(<App />)
    await screen.findByText('E aí, Ana!')
    await user.click(screen.getByRole('button', { name: 'Ajustes' }))
    await user.click(screen.getByRole('button', { name: 'Sair' }))
    await waitFor(() => expect(api.getToken()).toBeNull())
    localStorage.setItem(api.TOKEN_KEY, tokenAna)
    expect(await api.sessaoAtual()).toBeNull() // token antigo não vale mais
    localStorage.removeItem(api.TOKEN_KEY)
    await login(user, 'Bia')
    expect(await screen.findByText('E aí, Bia!')).toBeInTheDocument()
    expect(location.hash).toBe('#inicio')
  })

  it('links internos são links de verdade (acessíveis por teclado)', async () => {
    await people('Ana')
    const { user } = setup(<App />)
    const link = await screen.findByRole('link', { name: 'Como usar' })
    expect(link).toHaveAttribute('href', '#guia')
    await user.click(link)
    expect(screen.getByRole('heading', { name: 'Como usar o SD Estudo' })).toBeInTheDocument()
  })
})

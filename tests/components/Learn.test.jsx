import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import Learn from '../../src/pages/Learn'
import * as api from '../../src/lib/api'
import { loadDeck } from '../../src/lib/aprender'
import { people, setup } from '../support/render'

const resumo = () => screen.getByText((_, el) => el?.tagName === 'P' && /blocos entendidos/.test(el.textContent))

// Responde todas as checagens do bloco: múltipla escolha errando de propósito, abertas como "Acertei"
async function responderChecagem(user, s) {
  const cards = screen.getAllByText((_, el) => el?.classList?.contains('check')).filter(el => el.tagName === 'DIV')
  for (const [i, q] of s.check.entries()) {
    const card = within(cards[i])
    if (q.type === 'mc') await user.click(card.getAllByRole('button')[q.answer === 0 ? 1 : 0])
    else {
      await user.click(card.getByRole('button', { name: 'Ver resposta' }))
      await user.click(card.getByRole('button', { name: 'Acertei' }))
    }
  }
}

describe('<Learn />', () => {
  it('bloco só vira "entendido" depois da checagem; o progresso vai pro banco e a pergunta errada pra revisão', async () => {
    await people('Ana')
    const c = await loadDeck('pthreads')
    const s = c.sections[0]
    const { user } = setup(<Learn />)
    expect(await screen.findByText(/blocos entendidos/)).toBeInTheDocument()
    expect(resumo()).toHaveTextContent(/^0\/\d+ blocos entendidos$/)
    await user.click(screen.getByRole('button', { name: /Pthreads e semáforos/ }))
    expect(await screen.findByRole('heading', { name: s.title })).toBeInTheDocument()
    expect(screen.getByText(`Slides: Pthreads e semáforos, p. ${s.pages[0]}–${s.pages[1]}`)).toBeInTheDocument()

    // Sem responder, só dá pra pular
    expect(screen.queryByRole('button', { name: 'Entendi este bloco · próximo' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Pular bloco' })).toBeInTheDocument()

    await responderChecagem(user, s)
    const mc = s.check.findIndex(q => q.type === 'mc')
    const opts = screen.getAllByRole('button').filter(b => b.closest('.opcoes'))
    expect(opts[s.check[mc].answer]).toHaveClass('certa')

    await user.click(screen.getByRole('button', { name: 'Entendi este bloco · próximo' }))
    expect(await screen.findByRole('heading', { name: c.sections[1].title })).toBeInTheDocument()
    await expect.poll(async () => (await api.meuAprender()).done[s.id]).toBe(true)

    await user.click(screen.getByRole('button', { name: '← Roteiro' }))
    const erradas = s.check.filter(q => q.type === 'mc').length // múltipla escolha foi errada de propósito
    const rotulo = `${erradas} ${erradas === 1 ? 'pergunta' : 'perguntas'} pra revisar`
    expect(resumo()).toHaveTextContent(new RegExp(`^1/\\d+ blocos entendidos · ${rotulo}$`))
    await user.click(screen.getByRole('button', { name: rotulo }))
    expect(await screen.findByRole('heading', { name: 'Revisar' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: s.title })).toHaveLength(erradas)
  })

  it('questionário de revisão: sem slides nem questões de prova; o último bloco volta ao roteiro', async () => {
    await people('Ana')
    const c = await loadDeck('revisao')
    const { user } = setup(<Learn abrir="revisao" />)
    expect(await screen.findByRole('heading', { name: c.sections[0].title })).toBeInTheDocument()
    expect(screen.queryByText(/^Slides:/)).toBeNull()
    await user.click(screen.getByText(/Todos os blocos/))
    expect(screen.queryByRole('button', { name: '★ Questões de prova' })).toBeNull()
    await user.click(screen.getByRole('button', { name: c.sections.at(-1).title }))
    await user.click(await screen.findByRole('button', { name: 'Pular bloco' }))
    expect(await screen.findByRole('heading', { name: 'Aprender bloco por bloco' })).toBeInTheDocument()
  })

  it('"Pular bloco" avança sem marcar como entendido', async () => {
    await people('Ana')
    const c = await loadDeck('mpi')
    const { user } = setup(<Learn abrir="mpi" />)
    await user.click(await screen.findByRole('button', { name: 'Pular bloco' }))
    expect(await screen.findByRole('heading', { name: c.sections[1].title })).toBeInTheDocument()
    expect((await api.meuAprender()).done).toEqual({})
  })

  it('pergunta aberta: resposta só depois de pedir, autoavaliação salva e rascunho mantido ao navegar', async () => {
    await people('Ana')
    const { user } = setup(<Learn abrir="mpi" />)
    await user.click(await screen.findByText(/Todos os blocos/))
    await user.click(screen.getByRole('button', { name: '★ Questões de prova' }))
    const c = await loadDeck('mpi')
    expect(await screen.findByRole('heading', { name: 'Questões de prova' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Ver resposta' })).toHaveLength(c.final.length)

    await user.type(screen.getAllByLabelText('Tua resposta')[0], 'rascunho meu')
    await user.click(screen.getByText(/Todos os blocos/))
    await user.click(screen.getByRole('button', { name: new RegExp(c.sections[0].title) }))
    await user.click(await screen.findByText(/Todos os blocos/))
    await user.click(screen.getByRole('button', { name: '★ Questões de prova' }))
    expect((await screen.findAllByLabelText('Tua resposta'))[0]).toHaveValue('rascunho meu')

    await user.click(screen.getAllByRole('button', { name: 'Ver resposta' })[0])
    await user.click(screen.getByRole('button', { name: 'Parcial' }))
    await expect.poll(async () => (await api.meuAprender()).q['mpi-final#0']).toBe('parcial')
  })

  it('mostra a página do slide do bloco e navega por botão, número e teclado', async () => {
    await people('Ana')
    const c = await loadDeck('intro')
    const [a] = c.sections[0].pages
    const pad = n => String(n).padStart(3, '0')
    const { user } = setup(<Learn />)
    await user.click(await screen.findByRole('button', { name: /Introdução a Sistemas Distribuídos/ }))
    const img = await screen.findByRole('img', { name: `Slide, página ${a}` })
    expect(img).toHaveAttribute('src', `/slides/intro/${pad(a)}.webp`)
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(img).toHaveAttribute('src', `/slides/intro/${pad(a + 1)}.webp`)
    await user.keyboard('{ArrowLeft}')
    expect(img).toHaveAttribute('src', `/slides/intro/${pad(a)}.webp`)
    await user.click(screen.getByRole('button', { name: `Página ${a + 2}` }))
    expect(img).toHaveAttribute('src', `/slides/intro/${pad(a + 2)}.webp`)
  })
})

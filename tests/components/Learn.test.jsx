import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import Learn from '../../src/pages/Learn'
import { loadDeck } from '../../src/lib/aprender'
import { setup } from '../support/render'

const resumo = () => screen.getByText((_, el) => el?.tagName === 'P' && /blocos entendidos/.test(el.textContent))

describe('<Learn />', () => {
  it('abre um deck, erra uma checagem, marca o bloco e a pergunta vai pra revisão', async () => {
    const c = await loadDeck('pthreads')
    const s = c.sections[0]
    const mcIdx = s.check.findIndex(q => q.type === 'mc')
    const mc = s.check[mcIdx]
    const wrong = mc.options.findIndex((_, j) => j !== mc.answer)

    const { user } = setup(<Learn />)
    expect(resumo()).toHaveTextContent(/^0\/\d+ blocos entendidos$/)
    await user.click(screen.getByRole('button', { name: /Pthreads e semáforos/ }))
    expect(await screen.findByRole('heading', { name: s.title })).toBeInTheDocument()
    expect(screen.getByText(`Slides: Pthreads e semáforos, p. ${s.pages[0]}–${s.pages[1]}`)).toBeInTheDocument()

    const opts = screen.getAllByRole('button').filter(b => b.closest('.opcoes'))
    await user.click(opts[wrong])
    expect(opts[mc.answer]).toHaveClass('certa')
    expect(opts[wrong]).toHaveClass('errada')

    await user.click(screen.getByRole('button', { name: 'Entendi este bloco · próximo' }))
    expect(await screen.findByRole('heading', { name: c.sections[1].title })).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('sdestudo_aprender')).done[s.id]).toBe(true)

    await user.click(screen.getByRole('button', { name: '← Roteiro' }))
    expect(resumo()).toHaveTextContent(/^1\/\d+ blocos entendidos · 1 pergunta pra revisar$/)
    await user.click(screen.getByRole('button', { name: '1 pergunta pra revisar' }))
    expect(await screen.findByRole('heading', { name: 'Revisar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: s.title })).toBeInTheDocument()
  })

  it('pergunta aberta só mostra a resposta depois de pedir, e guarda a autoavaliação', async () => {
    const { user } = setup(<Learn />)
    await user.click(screen.getByRole('button', { name: /Programação MPI/ }))
    await user.click(await screen.findByText(/Todos os blocos/))
    await user.click(screen.getByRole('button', { name: '★ Questões de prova' }))
    const c = await loadDeck('mpi')
    expect(await screen.findByRole('heading', { name: 'Questões de prova' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Ver resposta' })).toHaveLength(c.final.length)
    await user.click(screen.getAllByRole('button', { name: 'Ver resposta' })[0])
    await user.click(screen.getByRole('button', { name: 'Parcial' }))
    expect(JSON.parse(localStorage.getItem('sdestudo_aprender')).q['mpi-final#0']).toBe('parcial')
  })
})

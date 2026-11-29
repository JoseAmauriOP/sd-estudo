import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import Practice from '../../src/pages/Practice'
import Home from '../../src/pages/Home'
import Login from '../../src/pages/Login'
import Study from '../../src/pages/Study'
import Guide from '../../src/pages/Guide'
import * as api from '../../src/lib/api'
import { questions, topics } from '../../src/lib/bank'
import { people, setup } from '../support/render'

async function doOneQuestion(user, rating = /^Acertei/) {
  await user.type(await screen.findByPlaceholderText(/Tua resposta/), 'Uma resposta com mais de vinte caracteres')
  await user.click(screen.getByRole('button', { name: /Terminei, quero conferir/ }))
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  await user.click(screen.getByRole('button', { name: 'Continuar' }))
  await user.click(screen.getByRole('button', { name: rating }))
}

describe('<Practice />', () => {
  afterEach(() => vi.useRealTimers())

  it('sessão de 1 questão nova termina com resumo e a questão sai das novas', async () => {
    await people('Ana')
    const { user } = setup(<Practice />)
    expect(await screen.findByText(`Ainda tem ${questions.length} questões que tu não fez. Misturar tópicos dá mais trabalho, mas fixa bem melhor.`)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Só uma' }))
    expect(screen.getByText('1 de 1')).toBeInTheDocument()
    await doOneQuestion(user)
    expect(await screen.findByText('Massa, mandou bem!')).toBeInTheDocument()
    expect(screen.getByText(/Foram 1 questão\./)).toHaveTextContent('Foram 1 questão. Certas: 1 · Parciais: 0 · Erradas: 0')
    await user.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(await screen.findByText(new RegExp(`Ainda tem ${questions.length - 1} questões`))).toBeInTheDocument()
  })

  it('sessão de 5 percorre 5 questões diferentes', async () => {
    await people('Ana')
    const { user } = setup(<Practice />)
    await user.click(await screen.findByRole('button', { name: 'Sessão de 5' }))
    const seen = new Set()
    for (let i = 1; i <= 5; i++) {
      expect(screen.getByText(`${i} de 5`)).toBeInTheDocument()
      seen.add(document.querySelector('.prompt').textContent)
      await doOneQuestion(user, /^Errei/)
    }
    expect(seen.size).toBe(5)
    expect(await screen.findByText('Sessão concluída!')).toBeInTheDocument()
  })

  it('filtro de tópico só sorteia questões daquele tópico', async () => {
    await people('Ana')
    const { user } = setup(<Practice />)
    await user.selectOptions(await screen.findByLabelText('Qual tópico?'), 'dead')
    const n = questions.filter(q => q.topic === 'dead').length
    expect(screen.getByText(new RegExp(`Ainda tem ${n} questões que tu não fez neste tópico`))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Só uma' }))
    expect(screen.getByText('Deadlock')).toBeInTheDocument()
  })

  it('revisões vencidas aparecem em "Revisões de hoje" e somem depois de feitas', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 28, 12))
    await people('Ana')
    await api.saveAttempt({ question_id: 'fund-01', answer: 'a', self_rating: 'errei', mode: 'solo' }) // vence 29/11
    vi.setSystemTime(new Date(2026, 10, 29, 12))
    const { user } = setup(<Practice />)
    expect(await screen.findByText('Tem 1 questão esperando por ti hoje.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bora revisar' }))
    expect(document.querySelector('.prompt').textContent).toBe(questions.find(q => q.id === 'fund-01').prompt)
    await doOneQuestion(user)
    await user.click(await screen.findByRole('button', { name: 'Voltar' }))
    expect(await screen.findByText('Nenhuma revisão pra hoje. Tá em dia!')).toBeInTheDocument()
  })

  it('lembra o modo (solo/grupo) escolhido', async () => {
    await people('Ana')
    const { user, unmount } = setup(<Practice />)
    await user.click(await screen.findByRole('button', { name: '👥 Grupo' }))
    expect(screen.getByText(/vão pra Correção cruzada/)).toBeInTheDocument()
    unmount()
    setup(<Practice />)
    expect(await screen.findByRole('button', { name: '👥 Grupo' })).toHaveClass('on')
  })
})

describe('<Home />', () => {
  afterEach(() => vi.useRealTimers())

  it('primeira vez: sugere o guia e mostra contagem regressiva', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 28, 12))
    await people('Ana')
    const go = vi.fn()
    const { user } = setup(<Home user={{ name: 'Ana' }} go={go} />)
    expect(await screen.findByText(/Faltam 9 dias pra P2/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Como usar' }))
    expect(go).toHaveBeenCalledWith('guia')
  })

  it('primeira vez: sem parede de zeros, com uma ação principal', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 29, 12))
    await people('Ana')
    setup(<Home user={{ name: 'Ana' }} go={() => {}} />)
    expect(await screen.findByRole('button', { name: 'Começar pelo bloco 1' })).toBeInTheDocument()
    expect(screen.getByText(/Teus números .* aparecem aqui depois da tua primeira questão/)).toBeInTheDocument()
    expect(screen.queryByText('questões que tu já treinou')).toBeNull()
    expect(screen.queryByText('Como tu tá em cada tópico')).toBeNull()
  })

  it('destaca o deck do dia no roteiro e leva pra aba Aprender', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 2, 12))
    localStorage.setItem('sdestudo_aprender', JSON.stringify({ done: { 'alg1-01': true, 'alg1-02': true }, q: {} }))
    await people('Ana')
    const go = vi.fn()
    const { user } = setup(<Home user={{ name: 'Ana' }} go={go} />)
    const card = (await screen.findByRole('heading', { name: 'Hoje: Algoritmos Distribuídos I' })).closest('.card')
    expect(card).toHaveTextContent(/2 de \d+ blocos entendidos/)
    await user.click(within(card).getByRole('button', { name: 'Continuar de onde parei' }))
    expect(go).toHaveBeenCalledWith('aprender', 'alg1')
  })

  it('estatísticas e domínio por tópico refletem as respostas', async () => {
    await people('Ana')
    await api.saveAttempt({ question_id: 'dead-01', answer: 'a', self_rating: 'acertei', mode: 'solo' })
    await api.saveAttempt({ question_id: 'dead-02', answer: 'a', self_rating: 'parcial', mode: 'solo' })
    setup(<Home user={{ name: 'Ana' }} go={() => {}} />)
    await screen.findByText('Como tu tá em cada tópico')
    expect(screen.queryByText(/Primeira vez/)).not.toBeInTheDocument()
    expect(screen.getByText(`2/${questions.length}`)).toBeInTheDocument()
    const nDead = questions.filter(q => q.topic === 'dead').length
    const row = screen.getByText('Deadlock').closest('.bar-row')
    expect(within(row).getByText(`${Math.round((1.5 / nDead) * 100)}% · 2/${nDead}`)).toBeInTheDocument()
  })
})

describe('<Login />', () => {
  it('mostra erro amigável quando o código do grupo é só espaço', async () => {
    const onLogin = vi.fn()
    const { user } = setup(<Login onLogin={onLogin} />)
    await user.type(screen.getByLabelText(/Como tu te chama/), 'Ana')
    await user.clear(screen.getByLabelText(/Código do grupo/))
    await user.type(screen.getByLabelText(/Código do grupo/), '   ')
    await user.type(screen.getByLabelText(/PIN/), '1234')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText(/Informa o código do grupo/)).toBeInTheDocument()
    expect(onLogin).not.toHaveBeenCalled()
  })
})

describe('<Study /> e <Guide />', () => {
  it('Estudar mostra as questões do tópico escolhido com a resposta-modelo', async () => {
    const { user } = setup(<Study />)
    await user.click(screen.getByRole('button', { name: 'Deadlock' }))
    const deadQs = questions.filter(q => q.topic === 'dead')
    expect(document.querySelectorAll('details.study-item')).toHaveLength(deadQs.length)
    expect(screen.getByText(deadQs[0].prompt)).toBeInTheDocument()
  })

  it('todos os tópicos têm botão em Estudar', () => {
    setup(<Study />)
    for (const t of topics) expect(screen.getByRole('button', { name: t.title })).toBeInTheDocument()
  })

  it('Guia explica o ciclo, a privacidade e leva pras abas', async () => {
    const go = vi.fn()
    const { user } = setup(<Guide go={go} />)
    expect(screen.getByText(/60% ou mais/)).toBeInTheDocument()
    expect(screen.getByText('Responder de cabeça.')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Ajustes → Começar do zero' }))
    expect(go).toHaveBeenCalledWith('config')
    await user.click(screen.getByRole('button', { name: 'Primeiro quero estudar' }))
    expect(go).toHaveBeenCalledWith('estudar')
  })

  it('Guia aponta pro repositório: reportar problema e guia de contribuição', () => {
    setup(<Guide go={() => {}} />)
    expect(screen.getByRole('link', { name: /Reportar um problema/ }))
      .toHaveAttribute('href', 'https://github.com/JoseAmauriOP/sd-estudo/issues/new/choose')
    const guia = screen.getByRole('link', { name: 'Guia pra contribuir' })
    expect(guia).toHaveAttribute('href', 'https://github.com/JoseAmauriOP/sd-estudo/blob/main/CONTRIBUTING.md')
    expect(guia).toHaveAttribute('target', '_blank')
    expect(guia).toHaveAttribute('rel', 'noreferrer')
  })
})

describe('textos no tom da turma', () => {
  it('a interface não usa "você"', async () => {
    const files = import.meta.glob('../../src/**/*.jsx', { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(files).length).toBeGreaterThan(10)
    for (const [file, src] of Object.entries(files)) expect(src, file).not.toMatch(/\b[Vv]ocê\b/)
  })
})


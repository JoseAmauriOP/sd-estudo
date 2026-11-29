import { describe, expect, it } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import Group from '../../src/pages/Group'
import * as api from '../../src/lib/api'
import { qById } from '../../src/lib/bank'
import { as, people, setup } from '../support/render'

const grupo = (user, qid, rating, hits = []) => {
  as(user)
  return api.saveAttempt({ question_id: qid, answer: `resposta de ${user.name} em ${qid}`, rubric_hits: hits, self_rating: rating, mode: 'grupo' })
}

function rowOf(topicTitle) {
  return screen.getByRole('cell', { name: topicTitle }).closest('tr')
}

// Valor da tabela "Quem pode ajudar em quê" para um tópico e uma coluna (nome da pessoa)
function cellValue(topicTitle, header) {
  const headers = screen.getAllByRole('columnheader').map(h => h.textContent)
  const col = headers.indexOf(header)
  expect(col, `coluna ${header} em ${headers}`).toBeGreaterThan(0)
  return within(rowOf(topicTitle)).getAllByRole('cell')[col].textContent
}

describe('<Group /> — aba Grupo', () => {
  it('REGRESSÃO: abre todas as abas sem erro com o grupo vazio', async () => {
    const [ana] = await people('Ana')
    const { user } = (as(ana), setup(<Group user={ana} />))
    expect(await screen.findByText('Nada pra corrigir agora.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Onde a galera erra' }))
    expect(await screen.findByText(/Ainda não tem dados/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Explicar pra galera' }))
    expect(await screen.findByText('Escrever minha explicação')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simulado' }))
    expect(await screen.findByText(/Nenhum simulado ainda/)).toBeInTheDocument()
    expect(screen.queryByText(/Não consegui carregar/)).not.toBeInTheDocument()
  })

  describe('privacidade: "Quem pode ajudar em quê"', () => {
    it('colega abaixo de 60% aparece como "—"; acima aparece; os meus aparecem sempre', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      await grupo(ana, 'dead-01', 'parcial') // Ana: Deadlock 50%
      await grupo(ana, 'fund-01', 'acertei') // Ana: Fundamentos 100%
      await grupo(bia, 'dead-01', 'errei')   // Bia: Deadlock 0%
      const { user } = (as(bia), setup(<Group user={bia} />))
      await user.click(await screen.findByRole('button', { name: 'Onde a galera erra' }))
      await screen.findByText('Quem pode ajudar em quê')

      const header = screen.getAllByRole('columnheader').map(h => h.textContent)
      expect(header[0]).toBe('Tópico')
      expect(header.slice(1).sort()).toEqual(['Ana', 'Bia (tu)'])
      expect(cellValue('Deadlock', 'Ana')).toBe('—') // 50% da Ana escondido (o servidor nem envia)
      expect(cellValue('Deadlock', 'Bia (tu)')).toBe('0%') // meus 0% visíveis só pra mim
      expect(cellValue('Fundamentos e arquiteturas', 'Ana')).toBe('100%')
      expect(cellValue('Fundamentos e arquiteturas', 'Bia (tu)')).toBe('—')
    })

    it('a visão da Ana não revela os 0% da Bia', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      await grupo(bia, 'dead-01', 'errei')
      const { user } = (as(ana), setup(<Group user={ana} />))
      await user.click(await screen.findByRole('button', { name: 'Onde a galera erra' }))
      await screen.findByText('Quem pode ajudar em quê')
      expect(cellValue('Deadlock', 'Bia')).toBe('—')
      expect(cellValue('Deadlock', 'Ana (tu)')).toBe('—')
      expect(document.body.textContent).not.toMatch(/\b0%/)
    })

    it('respostas no modo solo não entram na tabela nem nas lacunas', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      as(ana)
      await api.saveAttempt({ question_id: 'dead-01', answer: 'x', self_rating: 'acertei', mode: 'solo' })
      const { user } = (as(bia), setup(<Group user={bia} />))
      await user.click(await screen.findByRole('button', { name: 'Onde a galera erra' }))
      await screen.findByText(/Ainda não tem dados/)
      expect(cellValue('Deadlock', 'Ana')).toBe('—')
    })
  })

  it('lacunas listam os pontos mais esquecidos sem citar nomes', async () => {
    const [ana, bia] = await people('Ana', 'Bia')
    await grupo(ana, 'dead-01', 'parcial', [0, 1])
    await grupo(bia, 'dead-01', 'parcial', [0])
    const { user } = (as(ana), setup(<Group user={ana} />))
    await user.click(await screen.findByRole('button', { name: 'Onde a galera erra' }))
    const list = (await screen.findByText(/O que a galera mais esquece/)).closest('.card')
    const items = within(list).getAllByRole('listitem').map(li => li.textContent)
    expect(items[0]).toMatch(/^100% esquecem \(2 aval\.\)/)
    expect(items.join(' ')).toContain(qById['dead-01'].rubric[2])
    expect(items.join(' ')).not.toMatch(/Ana|Bia/)
    expect(items.some(t => t.includes(qById['dead-01'].rubric[0]))).toBe(false) // todos acertaram o ponto 0
  })

  describe('corrigir colegas (às cegas)', () => {
    it('resposta do colega fica trancada até eu responder a mesma questão', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      await grupo(ana, 'mutex-01', 'parcial')
      const { user } = (as(bia), setup(<Group user={bia} />))
      const trancadas = (await screen.findByText(/Trancadas: responde primeiro \(1\)/)).closest('.card')
      expect(screen.queryByText('resposta de Ana em mutex-01')).not.toBeInTheDocument()
      expect(screen.getByText('Pra tu corrigir (0)')).toBeInTheDocument()

      await user.click(within(trancadas).getByRole('button', { name: 'Responder' }))
      await user.type(screen.getByPlaceholderText(/Tua resposta/), 'Resposta da Bia com mais de vinte caracteres')
      await user.click(screen.getByRole('button', { name: /Terminei, quero conferir/ }))
      await user.click(screen.getByRole('button', { name: 'Continuar' }))
      await user.click(screen.getByRole('button', { name: 'Continuar' }))
      await user.click(screen.getByRole('button', { name: /^Errei/ }))

      expect(await screen.findByText('Pra tu corrigir (1)')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Corrigir' }))
      expect(screen.getByText('resposta de Ana em mutex-01')).toBeInTheDocument()
      await user.click(screen.getByLabelText(qById['mutex-01'].rubric[0]))
      await user.type(screen.getByLabelText(/Comentário/), 'Faltou o desempate')
      await user.click(screen.getByRole('button', { name: 'Mandar correção' }))
      expect(await screen.findByText('Pra tu corrigir (0)')).toBeInTheDocument()
      // a resposta dela no modo grupo agora aparece pra Ana corrigir
      as(ana)
      const [review] = (await api.crossReview()).recebidas
      expect(review).toMatchObject({ reviewer_id: bia.id, rubric_hits: [0], comment: 'Faltou o desempate' })
    })

    it('mostra as correções que eu recebi', async () => {
      const [ana, bia] = await people('Ana', 'Bia')
      const a = await grupo(ana, 'mutex-01', 'parcial', [0])
      await grupo(bia, 'mutex-01', 'errei')
      as(bia)
      await api.addPeerReview(a.id, [0, 1], 'Boa, mas faltou complexidade')
      const { user } = (as(ana), setup(<Group user={ana} />))
      const recebidas = (await screen.findByText('O que a galera achou das tuas respostas')).closest('.card')
      const summary = recebidas.querySelector('summary')
      expect(summary).toHaveTextContent(/· 1 correção$/)
      await user.click(summary)
      expect(within(recebidas).getByText(/Boa, mas faltou complexidade/)).toBeInTheDocument()
      expect(within(recebidas).getByText(/2\/6 pontos/)).toBeInTheDocument()
    })
  })

  it('explicar pra galera: publicar, perguntar e responder', async () => {
    const [ana, bia] = await people('Ana', 'Bia')
    const r1 = (as(ana), setup(<Group user={ana} />))
    await r1.user.click(await screen.findByRole('button', { name: 'Explicar pra galera' }))
    const publicar = await screen.findByRole('button', { name: 'Publicar pro grupo' })
    await r1.user.type(screen.getByPlaceholderText(/Explica com tuas palavras/), 'curta')
    expect(publicar).toBeDisabled()
    await r1.user.type(screen.getByPlaceholderText(/Explica com tuas palavras/), ' '.padEnd(90, 'x'))
    await r1.user.click(publicar)
    expect(await screen.findByText(/Explicação de/)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText(/Pergunta um/)).not.toBeInTheDocument() // autora não pergunta pra si
    r1.unmount()

    const r2 = (as(bia), setup(<Group user={bia} />))
    await r2.user.click(await screen.findByRole('button', { name: 'Explicar pra galera' }))
    await r2.user.type(await screen.findByPlaceholderText(/Pergunta um/), 'E se o coordenador cair?')
    await r2.user.click(screen.getByRole('button', { name: 'Perguntar' }))
    expect(await screen.findByText(/esperando Ana responder/)).toBeInTheDocument()
    r2.unmount()

    const r3 = (as(ana), setup(<Group user={ana} />))
    await r3.user.click(await screen.findByRole('button', { name: 'Explicar pra galera' }))
    await r3.user.type(await screen.findByPlaceholderText('Tua resposta'), 'Aí tem nova eleição')
    await r3.user.click(screen.getByRole('button', { name: 'Responder' }))
    expect(await screen.findByText(/Aí tem nova eleição/)).toBeInTheDocument()
  })

  it('simulado: criar, fazer, entregar e se corrigir', async () => {
    const [ana] = await people('Ana')
    const { user } = (as(ana), setup(<Group user={ana} />))
    await user.click(await screen.findByRole('button', { name: 'Simulado' }))
    await user.clear(await screen.findByLabelText('Nº de questões'))
    await user.type(screen.getByLabelText('Nº de questões'), '2')
    await user.click(screen.getByRole('button', { name: 'Criar' }))
    await user.click(await screen.findByRole('button', { name: 'Fazer' }))
    await user.click(screen.getByRole('button', { name: 'Começar agora' }))
    expect(screen.getByText(/restantes/)).toBeInTheDocument()
    const boxes = screen.getAllByRole('textbox')
    expect(boxes).toHaveLength(2)
    await user.type(boxes[0], 'resposta 1')
    await user.click(screen.getByRole('button', { name: 'Entregar a prova' }))
    expect(await screen.findByText(/— correção/)).toBeInTheDocument()
    expect(screen.getByText('(em branco)')).toBeInTheDocument() // questão não respondida
    await user.click(screen.getAllByRole('button', { name: 'Acertei' })[0])
    await waitFor(async () => expect((await api.myReviews())).toHaveLength(1))
    const attempts = await api.myAttempts()
    expect(attempts.map(a => a.mode)).toEqual(['simulado', 'simulado'])
  })
})

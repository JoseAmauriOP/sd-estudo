// Progresso da aba Aprender no banco (Postgres real com o schema do Supabase)
import { describe, expect, it } from 'vitest'
import * as api from '../../src/lib/api'
import { carregarProgresso } from '../../src/lib/aprender'
import { as, people } from '../support/render'

describe('progresso do Aprender', () => {
  it('grava blocos e notas, apaga com valor nulo e devolve no formato do app', async () => {
    await people('Ana')
    expect(await api.meuAprender()).toEqual({ done: {}, q: {} })
    await api.marcarAprender('intro-01', 'done')
    await api.marcarAprender('intro-01#0', 'errei')
    await api.marcarAprender('intro-01#0', 'ok') // a nota mais recente vale
    await api.marcarAprender('mpi-final#2', 'parcial')
    expect(await api.meuAprender()).toEqual({ done: { 'intro-01': true }, q: { 'intro-01#0': 'ok', 'mpi-final#2': 'parcial' } })
    await api.marcarAprender('intro-01', null)
    expect((await api.meuAprender()).done).toEqual({})
  })

  it.each([
    ['intro-01#0', 'done'], ['intro-01', 'ok'], ['intro-1', 'done'], ['INTRO-01', 'done'],
    ["intro-01'; drop table profiles; --", 'done'], ['intro-01#0', 'talvez'],
  ])('recusa item ou valor inválido: %s = %s', async (item, valor) => {
    await people('Ana')
    await expect(api.marcarAprender(item, valor)).rejects.toThrow('Bloco ou pergunta inválida.')
  })

  it('cada pessoa só vê o próprio progresso, e zerar apaga só o seu', async () => {
    const [ana, bia] = await people('Ana', 'Bia')
    as(ana); await api.marcarAprender('alg1-03', 'done')
    as(bia); await api.marcarAprender('alg1-04', 'done')
    expect((await api.meuAprender()).done).toEqual({ 'alg1-04': true })
    await api.resetProgress()
    expect(await api.meuAprender()).toEqual({ done: {}, q: {} })
    as(ana)
    expect((await api.meuAprender()).done).toEqual({ 'alg1-03': true })
  })

  it('sem sessão válida não lê nem grava', async () => {
    localStorage.setItem(api.TOKEN_KEY, 'invalido')
    await expect(api.meuAprender()).rejects.toThrow(/sessão expirou/)
    await expect(api.marcarAprender('intro-01', 'done')).rejects.toThrow(/sessão expirou/)
  })

  it('migra o progresso que a versão anterior guardava só no navegador', async () => {
    await people('Ana')
    await api.marcarAprender('intro-02', 'done')
    localStorage.setItem('sdestudo_aprender', JSON.stringify({
      done: { 'intro-01': true, 'intro-02': true, 'lixo': true },
      q: { 'intro-01#1': 'errei', 'intro-01#2': 'estranho' },
    }))
    const p = await carregarProgresso()
    expect(p).toEqual({ done: { 'intro-01': true, 'intro-02': true }, q: { 'intro-01#1': 'errei' } })
    expect(await api.meuAprender()).toEqual(p)
    expect(localStorage.getItem('sdestudo_aprender')).toBeNull()
  })

  it('se a migração falhar, o progresso antigo continua no navegador', async () => {
    localStorage.setItem('sdestudo_aprender', JSON.stringify({ done: { 'intro-01': true }, q: {} }))
    localStorage.setItem(api.TOKEN_KEY, 'invalido')
    await expect(carregarProgresso()).rejects.toThrow()
    expect(localStorage.getItem('sdestudo_aprender')).not.toBeNull()
  })
})

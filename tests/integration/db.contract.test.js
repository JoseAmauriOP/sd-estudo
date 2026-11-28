import { beforeEach, describe, expect, it } from 'vitest'
import { makeLocal, makeRemote } from '../../src/lib/db'
import { createFakeSupabase } from '../support/fakeSupabase'

// Contrato da camada de dados: os dois back-ends têm que se comportar igual
const backends = {
  local: () => makeLocal(localStorage),
  'remoto (Supabase falso com regras do Postgres)': () => makeRemote(createFakeSupabase()),
}

describe.each(Object.entries(backends))('db: %s', (_name, make) => {
  let db
  let ana, bia
  beforeEach(async () => {
    localStorage.clear()
    db = make()
    ana = await db.insert('profiles', { name: 'Ana', group_code: 'g1' })
    bia = await db.insert('profiles', { name: 'Bia', group_code: 'g1' })
  })

  it('insert devolve a linha com id e created_at', () => {
    expect(ana.id).toEqual(expect.any(String))
    expect(ana.created_at).toEqual(expect.any(String))
    expect(ana).toMatchObject({ name: 'Ana', group_code: 'g1' })
  })

  it('select filtra por igualdade, in e neq, e ordena', async () => {
    await db.insert('profiles', { name: 'Caio', group_code: 'g2' })
    expect((await db.select('profiles', { group_code: 'g1' })).map(p => p.name).sort()).toEqual(['Ana', 'Bia'])
    expect((await db.select('profiles', { id: { in: [bia.id] } })).map(p => p.name)).toEqual(['Bia'])
    expect((await db.select('profiles', { group_code: 'g1', name: { neq: 'Ana' } })).map(p => p.name)).toEqual(['Bia'])
    const ordered = await db.select('profiles', {}, { order: 'name' })
    expect(ordered.map(p => p.name)).toEqual(['Ana', 'Bia', 'Caio'])
  })

  it('REGRESSÃO: filtro "in" vazio em coluna uuid devolve [] sem erro', async () => {
    await expect(db.select('peer_reviews', { attempt_id: { in: [] } })).resolves.toEqual([])
    await expect(db.select('explanation_questions', { explanation_id: { in: [] } })).resolves.toEqual([])
    await expect(db.remove('peer_reviews', { attempt_id: { in: [] } })).resolves.toBeUndefined()
  })

  it('update altera só as linhas filtradas', async () => {
    await db.update('profiles', { id: ana.id }, { name: 'Ana Paula' })
    const all = await db.select('profiles', {}, { order: 'name' })
    expect(all.map(p => p.name)).toEqual(['Ana Paula', 'Bia'])
  })

  it('upsert cria e depois atualiza pela chave de conflito', async () => {
    await db.upsert('reviews', { user_id: ana.id, question_id: 'q1', box: 1, due_date: '2026-12-01' }, ['user_id', 'question_id'])
    await db.upsert('reviews', { user_id: ana.id, question_id: 'q1', box: 3, due_date: '2026-12-04' }, ['user_id', 'question_id'])
    const rows = await db.select('reviews', { user_id: ana.id })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ box: 3, due_date: '2026-12-04' })
  })

  it('remove apaga só o filtrado e recusa remover sem filtro', async () => {
    await db.remove('profiles', { id: bia.id })
    expect((await db.select('profiles', {})).map(p => p.name)).toEqual(['Ana'])
    await expect(db.remove('profiles', {})).rejects.toThrow(/sem filtro/)
  })
})

describe('db remoto: regras que só o banco real aplica', () => {
  let fake, db, ana
  beforeEach(async () => {
    fake = createFakeSupabase()
    db = makeRemote(fake)
    ana = await db.insert('profiles', { name: 'Ana', group_code: 'g1' })
  })

  it('REGRESSÃO: resposta de usuário que não existe no banco viola a chave estrangeira', async () => {
    await expect(db.insert('attempts', {
      user_id: crypto.randomUUID(), group_code: 'g1', question_id: 'q', answer: 'a',
    })).rejects.toThrow(/attempts_user_id_fkey/)
  })

  it('id que não é uuid é rejeitado (como no Postgres)', async () => {
    await expect(db.select('attempts', { user_id: 'id-local-abc' })).rejects.toThrow(/invalid input syntax for type uuid/)
  })

  it('nome repetido no mesmo grupo viola UNIQUE; em outro grupo pode', async () => {
    await expect(db.insert('profiles', { name: 'Ana', group_code: 'g1' })).rejects.toThrow(/duplicate key/)
    await expect(db.insert('profiles', { name: 'Ana', group_code: 'g2' })).resolves.toMatchObject({ group_code: 'g2' })
  })

  it('CHECK de self_rating e mode', async () => {
    const base = { user_id: ana.id, group_code: 'g1', question_id: 'q', answer: 'a' }
    await expect(db.insert('attempts', { ...base, self_rating: 'talvez' })).rejects.toThrow(/check constraint/)
    await expect(db.insert('attempts', { ...base, mode: 'dupla' })).rejects.toThrow(/check constraint/)
    await expect(db.insert('attempts', { ...base, self_rating: null, mode: 'simulado' })).resolves.toBeTruthy()
  })

  it('apagar perfil apaga em cascata respostas, revisões e correções; simulado fica sem autor', async () => {
    const bia = await db.insert('profiles', { name: 'Bia', group_code: 'g1' })
    const a = await db.insert('attempts', { user_id: ana.id, group_code: 'g1', question_id: 'q', answer: 'a', mode: 'grupo' })
    await db.insert('peer_reviews', { attempt_id: a.id, reviewer_id: bia.id, rubric_hits: [0] })
    await db.upsert('reviews', { user_id: ana.id, question_id: 'q', box: 1, due_date: '2026-12-01' }, ['user_id', 'question_id'])
    const mock = await db.insert('mock_exams', { group_code: 'g1', title: 't', question_ids: ['q'], created_by: ana.id })
    await db.remove('profiles', { id: ana.id })
    expect(fake.tables.attempts).toHaveLength(0)
    expect(fake.tables.peer_reviews).toHaveLength(0)
    expect(fake.tables.reviews).toHaveLength(0)
    expect(fake.tables.mock_exams.find(m => m.id === mock.id).created_by).toBeNull()
  })
})

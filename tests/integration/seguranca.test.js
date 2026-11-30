// Testes de segurança do banco (issue #6), rodando o schema real num Postgres de verdade (PGlite).
// Tudo é executado com o papel "anon" — o mesmo que a chave pública do Supabase usa.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getPg, sql } from '../support/db'
import { makePgBackend, TABELAS } from '../../src/lib/devdb'

const SCHEMA = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8')
const rpc = async (fn, args) => makePgBackend(await getPg()).rpc(fn, args)
const asAnon = async query => {
  const pg = await getPg()
  return pg.transaction(async tx => { await tx.exec('set local role anon'); return (await tx.query(query)).rows })
}
async function entrar(nome, pin = '1234', grupo = 'turma-1') {
  const r = await rpc('entrar', { p_nome: nome, p_grupo: grupo, p_pin: pin })
  expect(r.ok, JSON.stringify(r)).toBe(true)
  return { ...r.perfil, token: r.token }
}
const hoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const resposta = (q, extra = {}) => ({
  question_id: q, answer: 'resposta', rubric_hits: [], self_rating: 'parcial', mode: 'grupo',
  review: { box: 2, due_date: hoje() }, ...extra,
})
const salvar = (u, q, extra) => rpc('salvar_resposta', { p_token: u.token, p_resposta: resposta(q, extra) })

describe('acesso direto às tabelas com a chave pública', () => {
  it.each(TABELAS)('anon NÃO consegue ler a tabela %s', async t => {
    await expect(asAnon(`select * from ${t}`)).rejects.toThrow(/permission denied/)
  })

  it.each([
    ['inserir', `insert into profiles (name, group_code) values ('x', 'y')`],
    ['alterar', `update attempts set answer = 'hack'`],
    ['apagar', `delete from attempts`],
  ])('anon NÃO consegue %s direto', async (_n, q) => {
    await expect(asAnon(q)).rejects.toThrow(/permission denied/)
  })

  it('funções auxiliares internas não podem ser chamadas pela chave pública', async () => {
    await expect(asAnon(`select sd_privado.chave_nome('x')`)).rejects.toThrow(/permission denied/)
  })

  it('o PIN nunca é guardado em texto puro', async () => {
    await entrar('Ana', '4321')
    const [p] = await sql('select pin_hash from profiles')
    expect(p.pin_hash).toMatch(/^\$2[aby]\$08\$/)
    expect(p.pin_hash).not.toContain('4321')
  })

  it('o token de sessão é guardado só como hash', async () => {
    const ana = await entrar('Ana')
    const [s] = await sql('select token_hash from sessions')
    expect(s.token_hash).not.toBe(ana.token)
    expect(s.token_hash).toMatch(/^[0-9a-f]{64}$/)
  })
})

// Estes testes leem o catálogo do Postgres em vez de uma lista fixa:
// tabela, view ou função criada depois entra na verificação sem ninguém lembrar de incluir.
// "Chave pública" aqui são os papéis anon e authenticated: authenticated vale para qualquer conta
// do Supabase Auth, que a chave pública consegue criar se o cadastro estiver ligado no projeto.
describe('regras que valem para toda tabela e função do schema, inclusive as novas', () => {
  const relacoes = () => sql(`
    select c.relname as nome, c.relkind in ('r', 'p') as tabela, c.relrowsecurity as rls,
           exists (select 1 from unnest(array['anon', 'authenticated']::name[]) papel
                    where has_table_privilege(papel, c.oid, 'select, insert, update, delete, truncate, references, trigger')
                       or has_any_column_privilege(papel, c.oid, 'select, insert, update, references')) as exposta
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
     order by c.relname`)

  // entrar cria a sessão e sair só apaga o token, se ele existir: as duas não exigem sessão válida
  const SEM_SESSAO = ['entrar', 'sair']
  const funcoesDaApi = () => sql(`
    select p.proname as nome, p.proargnames as args, p.prosecdef as definer,
           exists (select 1 from unnest(p.proconfig) cfg where cfg like 'search_path=%') as search_path_fixo
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     order by p.proname`)

  it('TABELAS (src/lib/devdb.js) lista todas as tabelas do schema', async () => {
    const tabelas = (await relacoes()).filter(r => r.tabela).map(r => r.nome)
    expect(tabelas).toEqual([...TABELAS].sort())
  })

  it('toda tabela tem RLS ligado', async () => {
    const tabelas = (await relacoes()).filter(r => r.tabela)
    expect(tabelas.length).toBe(TABELAS.length)
    for (const t of tabelas) expect(t.rls, `${t.nome}: RLS desligado (faltou no bloqueio de tabelas do schema.sql?)`).toBe(true)
  })

  it('a chave pública não tem permissão direta em nenhuma tabela ou view, nem por coluna', async () => {
    const rs = await relacoes()
    expect(rs.length).toBeGreaterThanOrEqual(TABELAS.length)
    for (const r of rs) expect(r.exposta, `${r.nome}: anon ou authenticated tem permissão direta`).toBe(false)
  })

  it('toda função que a chave pública executa é security definer com search_path fixo', async () => {
    const fns = await funcoesDaApi()
    expect(fns.length).toBeGreaterThan(SEM_SESSAO.length)
    for (const f of fns) {
      expect(f.definer, `${f.nome}: falta security definer`).toBe(true)
      expect(f.search_path_fixo, `${f.nome}: falta set search_path`).toBe(true)
    }
  })

  it('toda função que a chave pública executa, exceto entrar e sair, recusa token inválido', async () => {
    const fns = (await funcoesDaApi()).filter(f => !SEM_SESSAO.includes(f.nome))
    expect(fns.length).toBeGreaterThan(0)
    for (const f of fns) {
      const args = Object.fromEntries((f.args ?? []).map(a => [a, a === 'p_token' ? 'invalido' : null]))
      await expect(rpc(f.nome, args), f.nome).rejects.toThrow('SESSAO_INVALIDA')
    }
  })
})

describe('entrar com nome + PIN', () => {
  it('cria a conta e devolve perfil sem dados sensíveis', async () => {
    const r = await rpc('entrar', { p_nome: '  Ana   Paula ', p_grupo: ' TURMA-1 ', p_pin: '123456' })
    expect(r).toMatchObject({ ok: true, pin_criado: true, perfil: { name: 'Ana Paula', group_code: 'turma-1' } })
    expect(Object.keys(r.perfil).sort()).toEqual(['created_at', 'group_code', 'id', 'name'])
    expect(r.token).toMatch(/^[0-9a-f]{64}$/)
  })

  it('mesma pessoa ignorando maiúsculas, acentos e espaços; PIN certo entra', async () => {
    const ana = await entrar('Ana')
    for (const v of ['ana', 'ANA', ' Aná ']) {
      const r = await rpc('entrar', { p_nome: v, p_grupo: 'turma-1', p_pin: '1234' })
      expect(r.perfil.id).toBe(ana.id)
      expect(r.pin_criado).toBe(false)
    }
  })

  it('PIN errado não entra e informa as tentativas restantes', async () => {
    await entrar('Ana')
    const r = await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '9999' })
    expect(r).toEqual({ ok: false, erro: 'PIN_INCORRETO', restantes: 4 })
  })

  it('5 erros seguidos bloqueiam por 15 minutos, mesmo com o PIN certo depois', async () => {
    await entrar('Ana')
    for (let i = 0; i < 4; i++) await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '0000' })
    expect((await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '0000' })).erro).toBe('BLOQUEADO')
    expect((await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '1234' })).erro).toBe('BLOQUEADO')
    await sql(`update profiles set locked_until = now() - interval '1 minute'`)
    expect((await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '1234' })).ok).toBe(true)
  })

  it('acertar o PIN zera o contador de erros', async () => {
    await entrar('Ana')
    for (let i = 0; i < 3; i++) await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '0000' })
    await entrar('Ana')
    expect((await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '0000' })).restantes).toBe(4)
  })

  it.each([
    ['A', 'turma-1', '1234', 'NOME_INVALIDO'],
    ['Ana', '  ', '1234', 'GRUPO_INVALIDO'],
    ['Ana', 'turma-1', '123', 'PIN_INVALIDO'],
    ['Ana', 'turma-1', '1234567', 'PIN_INVALIDO'],
    ['Ana', 'turma-1', '12a4', 'PIN_INVALIDO'],
  ])('valida entrada: nome=%s grupo=%s pin=%s → %s', async (n, g, p, erro) => {
    expect(await rpc('entrar', { p_nome: n, p_grupo: g, p_pin: p })).toEqual({ ok: false, erro })
  })

  it('MIGRAÇÃO: perfil antigo sem PIN cadastra o PIN na primeira entrada e mantém o progresso', async () => {
    const [velho] = await sql(`insert into profiles (name, group_code) values ('Amauri', 'turma-1') returning id`)
    await sql(`insert into attempts (user_id, group_code, question_id, answer) values ($1, 'turma-1', 'fund-01', 'antiga')`, [velho.id])
    const r = await rpc('entrar', { p_nome: 'amauri', p_grupo: 'turma-1', p_pin: '2468' })
    expect(r).toMatchObject({ ok: true, pin_criado: true, perfil: { id: velho.id } })
    expect(await rpc('minhas_respostas', { p_token: r.token })).toHaveLength(1)
    expect((await rpc('entrar', { p_nome: 'Amauri', p_grupo: 'turma-1', p_pin: '1111' })).erro).toBe('PIN_INCORRETO')
  })

  it('mesmo nome em grupos diferentes são pessoas diferentes', async () => {
    const a = await entrar('Ana', '1234', 'g1')
    const b = await entrar('Ana', '9999', 'g2')
    expect(a.id).not.toBe(b.id)
  })
})

describe('sessão', () => {
  it('token inválido, vazio ou expirado é recusado', async () => {
    const ana = await entrar('Ana')
    for (const t of ['', 'abc', '0'.repeat(64), null]) await expect(rpc('minhas_respostas', { p_token: t })).rejects.toThrow('SESSAO_INVALIDA')
    await sql(`update sessions set created_at = now() - interval '91 days'`)
    await expect(rpc('minha_sessao', { p_token: ana.token })).rejects.toThrow('SESSAO_INVALIDA')
  })

  it.each([
    'minhas_respostas', 'minhas_revisoes', 'membros_grupo', 'correcao_cruzada', 'lacunas_do_grupo',
    'quem_pode_ajudar', 'explicacoes_do_grupo', 'simulados_do_grupo', 'zerar_progresso',
  ])('%s exige sessão válida mesmo com o banco vazio', async fn => {
    await expect(rpc(fn, { p_token: 'invalido' })).rejects.toThrow('SESSAO_INVALIDA')
  })

  it('sair invalida o token', async () => {
    const ana = await entrar('Ana')
    await rpc('sair', { p_token: ana.token })
    await expect(rpc('minha_sessao', { p_token: ana.token })).rejects.toThrow('SESSAO_INVALIDA')
  })

  it('computador e celular convivem; trocar o PIN encerra as outras sessões', async () => {
    const pc = await entrar('Ana')
    const cel = await entrar('Ana')
    expect((await rpc('minha_sessao', { p_token: cel.token })).id).toBe(pc.id)
    expect(await rpc('trocar_pin', { p_token: pc.token, p_atual: '0000', p_novo: '5555' })).toEqual({ ok: false, erro: 'PIN_INCORRETO' })
    expect(await rpc('trocar_pin', { p_token: pc.token, p_atual: '1234', p_novo: '12' })).toEqual({ ok: false, erro: 'PIN_INVALIDO' })
    expect(await rpc('trocar_pin', { p_token: pc.token, p_atual: '1234', p_novo: '5555' })).toEqual({ ok: true })
    await expect(rpc('minha_sessao', { p_token: cel.token })).rejects.toThrow('SESSAO_INVALIDA')
    expect((await rpc('minha_sessao', { p_token: pc.token })).id).toBe(pc.id)
    expect((await rpc('entrar', { p_nome: 'Ana', p_grupo: 'turma-1', p_pin: '5555' })).ok).toBe(true)
  })
})

describe('isolamento entre pessoas e grupos', () => {
  it('ninguém lê as respostas nem as revisões de outra pessoa', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    await salvar(ana, 'fund-01', { mode: 'solo', answer: 'segredo da Ana' })
    expect(await rpc('minhas_respostas', { p_token: bia.token })).toEqual([])
    expect(await rpc('minhas_revisoes', { p_token: bia.token })).toEqual([])
    expect(JSON.stringify(await rpc('correcao_cruzada', { p_token: bia.token }))).not.toContain('segredo da Ana')
  })

  it('correção às cegas: resposta do colega só aparece depois de responder a mesma questão', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    const a = await salvar(ana, 'dead-01', { answer: 'resposta da Ana', rubric_hits: [0, 1] })
    let cc = await rpc('correcao_cruzada', { p_token: bia.token })
    expect(cc.colegas).toEqual([expect.objectContaining({ id: a.id, liberada: false, answer: null, ja_corrigi: false })])
    await expect(rpc('corrigir', { p_token: bia.token, p_tentativa: a.id, p_rubrica: [0], p_comentario: 'x' })).rejects.toThrow('RESPONDA_PRIMEIRO')

    await salvar(bia, 'dead-01', { mode: 'solo' })
    cc = await rpc('correcao_cruzada', { p_token: bia.token })
    expect(cc.colegas[0]).toMatchObject({ liberada: true, answer: 'resposta da Ana' })
    expect(cc.colegas[0].rubric_hits).toBeUndefined()
    expect(cc.colegas[0].self_rating).toBeUndefined()
  })

  it('não dá pra corrigir a própria resposta, duas vezes, resposta solo ou de outro grupo', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    const caio = await entrar('Caio', '1234', 'outra-turma')
    const a = await salvar(ana, 'dead-01')
    const solo = await salvar(ana, 'dead-02', { mode: 'solo' })
    await salvar(bia, 'dead-01')
    await salvar(bia, 'dead-02')
    await salvar(caio, 'dead-01')

    await expect(rpc('corrigir', { p_token: ana.token, p_tentativa: a.id, p_rubrica: [], p_comentario: '' })).rejects.toThrow('PROPRIA_RESPOSTA')
    await expect(rpc('corrigir', { p_token: bia.token, p_tentativa: solo.id, p_rubrica: [], p_comentario: '' })).rejects.toThrow('NAO_ENCONTRADO')
    await expect(rpc('corrigir', { p_token: caio.token, p_tentativa: a.id, p_rubrica: [], p_comentario: '' })).rejects.toThrow('NAO_ENCONTRADO')
    await rpc('corrigir', { p_token: bia.token, p_tentativa: a.id, p_rubrica: [1], p_comentario: 'ok' })
    await expect(rpc('corrigir', { p_token: bia.token, p_tentativa: a.id, p_rubrica: [1], p_comentario: 'ok' })).rejects.toThrow('JA_CORRIGIU')
    const cc = await rpc('correcao_cruzada', { p_token: ana.token })
    expect(cc.recebidas).toEqual([expect.objectContaining({ reviewer_id: bia.id, rubric_hits: [1], comment: 'ok' })])
  })

  it('grupos não se enxergam', async () => {
    const ana = await entrar('Ana')
    const caio = await entrar('Caio', '1234', 'outra-turma')
    await salvar(caio, 'fund-01', { self_rating: 'acertei' })
    await rpc('explicar', { p_token: caio.token, p_topico: 'fund', p_conteudo: 'x'.repeat(100) })
    await rpc('criar_simulado', { p_token: caio.token, p_titulo: 'S', p_questoes: ['fund-01'], p_minutos: 30 })
    expect((await rpc('membros_grupo', { p_token: ana.token })).map(m => m.name)).toEqual(['Ana'])
    expect(await rpc('lacunas_do_grupo', { p_token: ana.token })).toEqual([])
    expect(await rpc('quem_pode_ajudar', { p_token: ana.token })).toEqual([])
    expect(await rpc('explicacoes_do_grupo', { p_token: ana.token })).toEqual([])
    expect(await rpc('simulados_do_grupo', { p_token: ana.token })).toEqual([])
  })

  it('membros do grupo não expõem PIN, tentativas nem bloqueio', async () => {
    const ana = await entrar('Ana')
    const membros = await rpc('membros_grupo', { p_token: ana.token })
    expect(Object.keys(membros[0]).sort()).toEqual(['id', 'name'])
  })

  it('zerar progresso apaga só os dados da própria pessoa', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    await salvar(ana, 'fund-01')
    await salvar(bia, 'fund-01')
    await rpc('zerar_progresso', { p_token: ana.token })
    expect(await rpc('minhas_respostas', { p_token: ana.token })).toEqual([])
    expect(await rpc('minhas_revisoes', { p_token: ana.token })).toEqual([])
    expect(await rpc('minhas_respostas', { p_token: bia.token })).toHaveLength(1)
    expect(await rpc('minhas_revisoes', { p_token: bia.token })).toHaveLength(1)
  })

  it('só o autor responde às perguntas da própria explicação', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    const e = await rpc('explicar', { p_token: ana.token, p_topico: 'dead', p_conteudo: 'x'.repeat(100) })
    const q = await rpc('perguntar', { p_token: bia.token, p_explicacao: e.id, p_pergunta: 'E se o nó cair?' })
    await expect(rpc('responder_pergunta', { p_token: bia.token, p_pergunta: q.id, p_resposta: 'eu mesma' })).rejects.toThrow('NAO_ENCONTRADO')
    await rpc('responder_pergunta', { p_token: ana.token, p_pergunta: q.id, p_resposta: 'Nova eleição' })
    const [exp] = await rpc('explicacoes_do_grupo', { p_token: bia.token })
    expect(exp.perguntas).toEqual([expect.objectContaining({ question: 'E se o nó cair?', answer: 'Nova eleição', user_id: bia.id })])
  })

  it('só avalia o próprio simulado', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    const m = await rpc('criar_simulado', { p_token: ana.token, p_titulo: 'S', p_questoes: ['fund-01'], p_minutos: 30 })
    const a = await salvar(ana, 'fund-01', { mode: 'simulado', self_rating: null, mock_exam_id: m.id, review: null })
    const rev = { box: 3, due_date: hoje() }
    await expect(rpc('avaliar_simulado', { p_token: bia.token, p_tentativa: a.id, p_avaliacao: 'acertei', p_rubrica: [], p_revisao: rev })).rejects.toThrow('NAO_ENCONTRADO')
    const ok = await rpc('avaliar_simulado', { p_token: ana.token, p_tentativa: a.id, p_avaliacao: 'acertei', p_rubrica: [0], p_revisao: rev })
    expect(ok).toMatchObject({ self_rating: 'acertei', rubric_hits: [0] })
  })
})

describe('privacidade aplicada no servidor', () => {
  async function cenario() {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    await salvar(ana, 'dead-01', { self_rating: 'parcial' }) // Ana deadlock 50%
    await salvar(ana, 'fund-01', { self_rating: 'acertei' }) // Ana fundamentos 100%
    await salvar(bia, 'dead-01', { self_rating: 'errei' })   // Bia deadlock 0%
    await salvar(bia, 'iot-01', { self_rating: 'acertei', mode: 'solo' }) // solo não conta
    return { ana, bia }
  }

  it('quem_pode_ajudar: colega só aparece com 60% ou mais; a própria pessoa vê tudo', async () => {
    const { ana, bia } = await cenario()
    expect(await rpc('quem_pode_ajudar', { p_token: bia.token })).toEqual([
      { user_id: bia.id, topic: 'dead', score: 0 },
      { user_id: ana.id, topic: 'fund', score: 100 },
    ])
    expect(await rpc('quem_pode_ajudar', { p_token: ana.token })).toEqual([
      { user_id: ana.id, topic: 'dead', score: 50 },
      { user_id: ana.id, topic: 'fund', score: 100 },
    ])
  })

  it('vale a avaliação mais recente de cada questão', async () => {
    const { ana, bia } = await cenario()
    await salvar(ana, 'dead-01', { self_rating: 'acertei' })
    expect(await rpc('quem_pode_ajudar', { p_token: bia.token })).toContainEqual({ user_id: ana.id, topic: 'dead', score: 100 })
  })

  it('lacunas são agregadas e anônimas, somando autoavaliações e correções', async () => {
    const ana = await entrar('Ana')
    const bia = await entrar('Bia')
    const a = await salvar(ana, 'dead-01', { rubric_hits: [0, 1] })
    await salvar(bia, 'dead-01', { rubric_hits: [0] })
    await rpc('corrigir', { p_token: bia.token, p_tentativa: a.id, p_rubrica: [0, 2], p_comentario: '' })
    const l = await rpc('lacunas_do_grupo', { p_token: ana.token })
    expect(l).toEqual([{ question_id: 'dead-01', n: 3, hits: { 0: 3, 1: 1, 2: 1 } }])
    expect(JSON.stringify(l)).not.toMatch(new RegExp(`${ana.id}|${bia.id}`))
  })
})

describe('validação de entrada', () => {
  it.each([
    ['questão em formato inválido', { question_id: '../hack' }, 'QUESTAO_INVALIDA'],
    ['rubrica com índice negativo', { rubric_hits: [-1] }, 'RUBRICA_INVALIDA'],
    ['rubrica com índice repetido', { rubric_hits: [1, 1] }, 'RUBRICA_INVALIDA'],
    ['rubrica com texto', { rubric_hits: ['1'] }, 'RUBRICA_INVALIDA'],
    ['resposta vazia', { answer: '   ' }, 'RESPOSTA_INVALIDA'],
    ['resposta gigante', { answer: 'x'.repeat(20001) }, 'RESPOSTA_INVALIDA'],
    ['modo inexistente', { mode: 'hack' }, 'check constraint'],
    ['simulado sem id', { mode: 'simulado', self_rating: null }, 'SIMULADO_INVALIDO'],
    ['revisão muito longe', { review: { box: 1, due_date: '2030-01-01' } }, 'REVISAO_INVALIDA'],
  ])('salvar_resposta recusa %s', async (_n, extra, erro) => {
    const ana = await entrar('Ana')
    await expect(salvar(ana, 'fund-01', extra)).rejects.toThrow(erro)
  })

  it('simulado de outro grupo não pode ser usado', async () => {
    const ana = await entrar('Ana')
    const caio = await entrar('Caio', '1234', 'g2')
    const m = await rpc('criar_simulado', { p_token: caio.token, p_titulo: 'S', p_questoes: ['fund-01'], p_minutos: 30 })
    await expect(salvar(ana, 'fund-01', { mode: 'simulado', mock_exam_id: m.id })).rejects.toThrow('SIMULADO_INVALIDO')
  })

  it.each([
    ['sem questões', [], 30, 'QUESTAO_INVALIDA'],
    ['questões demais', Array.from({ length: 11 }, (_, i) => `fund-${String(i).padStart(2, '0')}`), 30, 'QUESTAO_INVALIDA'],
    ['duração curta', ['fund-01'], 5, 'DURACAO_INVALIDA'],
  ])('criar_simulado recusa %s', async (_n, qs, min, erro) => {
    const ana = await entrar('Ana')
    await expect(rpc('criar_simulado', { p_token: ana.token, p_titulo: 'S', p_questoes: qs, p_minutos: min })).rejects.toThrow(erro)
  })

  it('explicação curta demais é recusada', async () => {
    const ana = await entrar('Ana')
    await expect(rpc('explicar', { p_token: ana.token, p_topico: 'fund', p_conteudo: 'curta' })).rejects.toThrow('TEXTO_INVALIDO')
  })
})

describe('migração', () => {
  it('rodar o schema de novo por cima não perde dados (idempotente)', async () => {
    const ana = await entrar('Ana')
    await salvar(ana, 'fund-01')
    await (await getPg()).exec(SCHEMA)
    expect(await rpc('minhas_respostas', { p_token: ana.token })).toHaveLength(1)
  })

  it('fecha um banco no formato antigo (política aberta + permissões)', async () => {
    const pg = await getPg()
    await pg.exec(`
      create policy "acesso_app" on attempts for all to anon using (true) with check (true);
      grant select, insert, update, delete on attempts to anon;
    `)
    await expect(asAnon('select * from attempts')).resolves.toEqual([]) // antes: aberto
    await pg.exec(SCHEMA)
    await expect(asAnon('select * from attempts')).rejects.toThrow(/permission denied/) // depois: fechado
  })
})

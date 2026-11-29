// Banco Postgres de verdade rodando em WebAssembly (PGlite), com o MESMO schema do Supabase.
// Usado só nos testes automatizados e no build "e2e" — nunca entra no site de produção.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import schemaSql from '../../supabase/schema.sql?raw'

// Papéis que o Supabase já tem e que o schema referencia.
// As permissões padrão reproduzem o pior caso do Supabase: dependendo da configuração do projeto,
// tabela ou view nova em "public" já nasce acessível pela chave pública. O schema precisa revogar.
const PRELUDIO = `
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
`

export const TABELAS = ['profiles', 'sessions', 'attempts', 'reviews', 'peer_reviews', 'explanations', 'explanation_questions', 'mock_exams', 'learn_progress']

export async function createDevDb({ dataDir } = {}) {
  const pg = dataDir ? new PGlite(dataDir, { extensions: { pgcrypto } }) : new PGlite({ extensions: { pgcrypto } })
  await pg.exec(PRELUDIO)
  await pg.exec(schemaSql)
  return pg
}

export async function clearDevDb(pg) {
  await pg.exec(`truncate ${TABELAS.join(', ')} cascade`)
}

// Chama as funções exatamente como a API do Supabase faria: com o papel "anon" e argumentos nomeados
export function makePgBackend(pg) {
  return {
    kind: 'pglite',
    async rpc(fn, args = {}) {
      if (!/^[a-z_]+$/.test(fn)) throw new Error('função inválida')
      const keys = Object.keys(args)
      const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`
      const values = keys.map(k => {
        const v = args[k]
        return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
      })
      try {
        return await pg.transaction(async tx => {
          await tx.exec('set local role anon')
          const res = await tx.query(sql, values)
          return res.rows[0]?.r ?? null
        })
      } catch (e) {
        throw new Error(e.message)
      }
    },
  }
}

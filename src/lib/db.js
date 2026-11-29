// Acesso ao banco. O app NÃO lê nem grava tabelas diretamente: tudo passa por funções (RPC)
// definidas em supabase/schema.sql, que conferem a sessão e aplicam as regras de privacidade.
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_KEY } from './config'

const url = import.meta.env.VITE_SUPABASE_URL ?? SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY ?? SUPABASE_KEY

// No build "e2e" o app usa um Postgres local no navegador (nunca os dados reais da turma).
// `import.meta.env.MODE` escrito por extenso: o Vite troca por uma constante e remove o código de teste do build de produção.
export const isShared = import.meta.env.MODE !== 'e2e'

export function makeSupabaseBackend(client) {
  return {
    kind: 'supabase',
    async rpc(fn, args) {
      const { data, error } = await client.rpc(fn, args)
      if (error) throw new Error(error.message)
      return data
    },
  }
}

let backendPromise = null

async function createBackend() {
  if (import.meta.env.MODE === 'e2e') {
    const { createDevDb, makePgBackend } = await import('./devdb.js')
    return makePgBackend(await createDevDb({ dataDir: 'idb://sd-estudo-e2e' }))
  }
  return makeSupabaseBackend(createClient(url, key, { auth: { persistSession: false } }))
}

export function rpc(fn, args = {}) {
  backendPromise ??= createBackend()
  return backendPromise.then(b => b.rpc(fn, args))
}

// Usado pelos testes para apontar para outro banco
export function setBackend(backend) {
  backendPromise = Promise.resolve(backend)
}

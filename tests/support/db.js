// Postgres real (PGlite) com o schema do Supabase, compartilhado pelos testes de cada arquivo
import { clearDevDb, createDevDb, makePgBackend } from '../../src/lib/devdb'
import { setBackend } from '../../src/lib/db'

let pg = null

export async function getPg() {
  pg ??= await createDevDb()
  return pg
}

export async function freshDb() {
  const db = await getPg()
  await clearDevDb(db)
  setBackend(makePgBackend(db))
  return db
}

// Consulta direta como superusuário (só para preparar/inspecionar cenários nos testes)
export async function sql(text, params) {
  return (await (await getPg()).query(text, params)).rows
}

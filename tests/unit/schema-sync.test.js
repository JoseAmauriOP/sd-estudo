import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SCHEMA } from '../support/schema.js'

// O Supabase falso só é confiável se espelhar o schema real. Este teste lê o SQL e compara.
const sql = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8')

function parseTables(text) {
  const out = {}
  const re = /create table if not exists (\w+) \(([\s\S]*?)\n\);/g
  let m
  while ((m = re.exec(text))) {
    const cols = m[2].split('\n').map(l => l.trim()).filter(l => /^[a-z_]+ /.test(l) && !/^(primary|unique)\b/.test(l))
    out[m[1]] = {
      columns: cols.map(l => l.split(/\s+/)[0]),
      fks: cols.filter(l => l.includes('references')).map(l => {
        const [, col, ref, refCol, action] = l.match(/^(\w+).*references (\w+)\((\w+)\)(?: on delete (cascade|set null))?/)
        return [col, ref, refCol, action || null]
      }),
    }
  }
  return out
}

describe('schema do Supabase', () => {
  const real = parseTables(sql)

  it('as mesmas tabelas existem no SQL e no Supabase falso', () => {
    expect(Object.keys(real).sort()).toEqual(Object.keys(SCHEMA).sort())
  })

  it.each(Object.keys(SCHEMA))('tabela %s tem as mesmas colunas e chaves estrangeiras', t => {
    expect(real[t].columns.sort()).toEqual(Object.keys(SCHEMA[t].columns).sort())
    const fake = Object.entries(SCHEMA[t].columns).filter(([, d]) => d.references).map(([c, d]) => [c, ...d.references])
    expect(real[t].fks.sort()).toEqual(fake.sort())
  })

  it('libera acesso da chave pública (RLS + GRANT) em todas as tabelas', () => {
    expect(sql).toMatch(/grant select, insert, update, delete on all tables in schema public to anon, authenticated/)
    for (const t of Object.keys(SCHEMA)) expect(sql).toContain(`'${t}'`)
  })
})

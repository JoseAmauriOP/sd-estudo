// Camada de dados com dois back-ends de mesma interface:
// - Supabase (padrão) → dados compartilhados do grupo
// - localStorage → funciona só neste navegador (testes / uso offline)
// Interface: select(table, filters, {order}), insert(table, row), update(table, filters, patch),
//            upsert(table, row, conflictCols), remove(table, filters)
// Filtros: { col: valor } (igualdade), { col: { in: [...] } }, { col: { neq: valor } }
import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_KEY } from './config'

const newId = () =>
  (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36))

const isIn = c => c && typeof c === 'object' && 'in' in c
const isNeq = c => c && typeof c === 'object' && 'neq' in c
// Um filtro "in" com lista vazia não casa com nada
const hasEmptyIn = (filters = {}) => Object.values(filters).some(c => isIn(c) && c.in.length === 0)

export function matches(row, filters = {}) {
  return Object.entries(filters).every(([col, cond]) => {
    if (isIn(cond)) return cond.in.includes(row[col])
    if (isNeq(cond)) return row[col] !== cond.neq
    return row[col] === cond
  })
}

// ---------- back-end local ----------
export function makeLocal(storage = globalThis.localStorage, prefix = 'sdestudo_db_') {
  const read = t => { try { return JSON.parse(storage.getItem(prefix + t) || '[]') } catch { return [] } }
  const write = (t, rows) => storage.setItem(prefix + t, JSON.stringify(rows))
  return {
    kind: 'local',
    async select(table, filters = {}, { order } = {}) {
      if (hasEmptyIn(filters)) return []
      const rows = read(table).filter(r => matches(r, filters))
      if (order) rows.sort((a, b) => (a[order] > b[order] ? 1 : a[order] < b[order] ? -1 : 0))
      return rows
    },
    async insert(table, row) {
      const rows = read(table)
      const full = { id: newId(), created_at: new Date().toISOString(), ...row }
      rows.push(full)
      write(table, rows)
      return full
    },
    async update(table, filters, patch) {
      write(table, read(table).map(r => (matches(r, filters) ? { ...r, ...patch } : r)))
    },
    async upsert(table, row, conflict) {
      const rows = read(table)
      const i = rows.findIndex(r => conflict.every(c => r[c] === row[c]))
      let out
      if (i >= 0) { rows[i] = { ...rows[i], ...row }; out = rows[i] }
      else { out = { id: newId(), created_at: new Date().toISOString(), ...row }; rows.push(out) }
      write(table, rows)
      return out
    },
    async remove(table, filters) {
      if (!filters || !Object.keys(filters).length) throw new Error('remove sem filtro não é permitido')
      if (hasEmptyIn(filters)) return
      write(table, read(table).filter(r => !matches(r, filters)))
    },
  }
}

// ---------- back-end Supabase ----------
function applyFilters(q, filters = {}) {
  for (const [col, cond] of Object.entries(filters)) {
    if (isIn(cond)) q = q.in(col, cond.in)
    else if (isNeq(cond)) q = q.neq(col, cond.neq)
    else q = q.eq(col, cond)
  }
  return q
}
function check({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}
export function makeRemote(client) {
  return {
    kind: 'remote',
    async select(table, filters = {}, { order } = {}) {
      if (hasEmptyIn(filters)) return []
      let q = applyFilters(client.from(table).select('*'), filters)
      if (order) q = q.order(order, { ascending: true })
      return check(await q)
    },
    async insert(table, row) {
      return check(await client.from(table).insert(row).select().single())
    },
    async update(table, filters, patch) {
      check(await applyFilters(client.from(table).update(patch), filters))
    },
    async upsert(table, row, conflict) {
      return check(await client.from(table).upsert(row, { onConflict: conflict.join(',') }).select().single())
    },
    async remove(table, filters) {
      if (!filters || !Object.keys(filters).length) throw new Error('remove sem filtro não é permitido')
      if (hasEmptyIn(filters)) return
      check(await applyFilters(client.from(table).delete(), filters))
    },
  }
}

// ---------- escolha do back-end ----------
// Variáveis de ambiente (se existirem) têm prioridade; string vazia força o modo local.
const env = import.meta.env || {}
const url = env.VITE_SUPABASE_URL ?? SUPABASE_URL
const key = env.VITE_SUPABASE_ANON_KEY ?? SUPABASE_KEY

// Nos modos 'test' e 'e2e' o app sempre usa o banco local (nunca toca nos dados reais da turma)
export const isShared = Boolean(url && key) && !['test', 'e2e'].includes(env.MODE)
export let db = isShared ? makeRemote(createClient(url, key)) : makeLocal()

// Usado pelos testes para trocar o back-end
export function setDb(next) { db = next }

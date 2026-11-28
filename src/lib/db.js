// Camada de dados com dois back-ends:
// - Supabase (quando VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY estão definidos) → dados compartilhados do grupo
// - localStorage (fallback) → funciona só neste navegador, útil para testar ou estudar offline
import { createClient } from '@supabase/supabase-js'

import { SUPABASE_URL, SUPABASE_KEY } from './config'

// Variáveis de ambiente (se existirem) têm prioridade; string vazia força o modo local.
const url = import.meta.env.VITE_SUPABASE_URL ?? SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY ?? SUPABASE_KEY

export const isShared = Boolean(url && key)
const supabase = isShared ? createClient(url, key) : null

// ---------- back-end local ----------
const LS_PREFIX = 'sdestudo_db_'
const uuid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36))

function readTable(t) {
  try { return JSON.parse(localStorage.getItem(LS_PREFIX + t) || '[]') } catch { return [] }
}
function writeTable(t, rows) {
  localStorage.setItem(LS_PREFIX + t, JSON.stringify(rows))
}
function matches(row, filters = {}) {
  return Object.entries(filters).every(([col, cond]) => {
    if (cond && typeof cond === 'object' && 'in' in cond) return cond.in.includes(row[col])
    if (cond && typeof cond === 'object' && 'neq' in cond) return row[col] !== cond.neq
    return row[col] === cond
  })
}
const local = {
  async select(table, filters, { order } = {}) {
    let rows = readTable(table).filter(r => matches(r, filters))
    if (order) rows.sort((a, b) => (a[order] > b[order] ? 1 : -1))
    return rows
  },
  async insert(table, row) {
    const rows = readTable(table)
    const full = { id: uuid(), created_at: new Date().toISOString(), ...row }
    rows.push(full)
    writeTable(table, rows)
    return full
  },
  async update(table, filters, patch) {
    const rows = readTable(table).map(r => (matches(r, filters) ? { ...r, ...patch } : r))
    writeTable(table, rows)
  },
  async upsert(table, row, conflict) {
    const rows = readTable(table)
    const i = rows.findIndex(r => conflict.every(c => r[c] === row[c]))
    if (i >= 0) rows[i] = { ...rows[i], ...row }
    else rows.push({ id: uuid(), created_at: new Date().toISOString(), ...row })
    writeTable(table, rows)
    return i >= 0 ? rows[i] : rows[rows.length - 1]
  },
}

// ---------- back-end Supabase ----------
function applyFilters(q, filters = {}) {
  for (const [col, cond] of Object.entries(filters)) {
    if (cond && typeof cond === 'object' && 'in' in cond) q = q.in(col, cond.in)
    else if (cond && typeof cond === 'object' && 'neq' in cond) q = q.neq(col, cond.neq)
    else q = q.eq(col, cond)
  }
  return q
}
function check({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}
const remote = {
  async select(table, filters = {}, { order } = {}) {
    // Filtro "in" com lista vazia não casa com nada: devolve vazio sem consultar
    // (evita enviar valor inválido para colunas uuid)
    if (Object.values(filters).some(c => c && typeof c === 'object' && 'in' in c && c.in.length === 0)) return []
    let q = applyFilters(supabase.from(table).select('*'), filters)
    if (order) q = q.order(order, { ascending: true })
    return check(await q)
  },
  async insert(table, row) {
    return check(await supabase.from(table).insert(row).select().single())
  },
  async update(table, filters, patch) {
    check(await applyFilters(supabase.from(table).update(patch), filters))
  },
  async upsert(table, row, conflict) {
    return check(await supabase.from(table).upsert(row, { onConflict: conflict.join(',') }).select().single())
  },
}

export const db = isShared ? remote : local

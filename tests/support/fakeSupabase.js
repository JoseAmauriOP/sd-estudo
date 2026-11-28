// Supabase falso, em memória, que imita a API do supabase-js usada pelo app
// e IMPÕE as regras do Postgres definidas no schema: tipo uuid, NOT NULL, CHECK,
// chave primária, UNIQUE, chave estrangeira e ON DELETE CASCADE / SET NULL.
// As mensagens de erro imitam as do Postgres, para os testes pegarem os mesmos bugs que o banco real.
import { randomUUID } from 'node:crypto'
import { SCHEMA } from './schema.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const pgError = (code, message) => ({ code, message })

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function createFakeSupabase({ schema = SCHEMA } = {}) {
  const tables = Object.fromEntries(Object.keys(schema).map(t => [t, []]))
  const calls = []

  function checkValue(table, col, value) {
    const def = schema[table].columns[col]
    if (!def) throw pgError('42703', `column "${col}" of relation "${table}" does not exist`)
    if (value == null) return
    if (def.type === 'uuid' && !UUID_RE.test(String(value)))
      throw pgError('22P02', `invalid input syntax for type uuid: "${value}"`)
    if (def.type === 'int' && !Number.isInteger(value))
      throw pgError('22P02', `invalid input syntax for type integer: "${value}"`)
    if (def.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value))
      throw pgError('22007', `invalid input syntax for type date: "${value}"`)
  }

  function withDefaults(table, row) {
    const out = {}
    for (const [col, def] of Object.entries(schema[table].columns)) {
      if (row[col] !== undefined) out[col] = row[col]
      else if (def.default === 'uuid') out[col] = randomUUID()
      else if (def.default === 'now') out[col] = new Date().toISOString()
      else if (def.default === 'today') out[col] = today()
      else if (def.default !== undefined) out[col] = structuredClone(def.default)
      else out[col] = null
    }
    for (const col of Object.keys(row)) if (!(col in schema[table].columns)) checkValue(table, col, row[col])
    return out
  }

  function validateRow(table, row, { ignore } = {}) {
    const { columns, primaryKey, unique } = schema[table]
    for (const [col, def] of Object.entries(columns)) {
      const v = row[col]
      checkValue(table, col, v)
      if (def.notNull && v == null)
        throw pgError('23502', `null value in column "${col}" of relation "${table}" violates not-null constraint`)
      if (def.check && !def.check.includes(v ?? null))
        throw pgError('23514', `new row for relation "${table}" violates check constraint "${table}_${col}_check"`)
      if (def.references && v != null) {
        const [refTable, refCol] = def.references
        if (!tables[refTable].some(r => r[refCol] === v))
          throw pgError('23503', `insert or update on table "${table}" violates foreign key constraint "${table}_${col}_fkey"`)
      }
    }
    for (const keyCols of [primaryKey, ...unique]) {
      const clash = tables[table].find(r => r !== ignore && keyCols.every(c => r[c] === row[c]))
      if (clash) {
        const name = keyCols === primaryKey ? `${table}_pkey` : `${table}_${keyCols.join('_')}_key`
        throw pgError('23505', `duplicate key value violates unique constraint "${name}"`)
      }
    }
  }

  function cascadeDelete(table, removed) {
    for (const [child, def] of Object.entries(schema)) {
      for (const [col, cdef] of Object.entries(def.columns)) {
        if (!cdef.references || cdef.references[0] !== table) continue
        const [, refCol, action] = cdef.references
        const keys = new Set(removed.map(r => r[refCol]))
        if (action === 'cascade') {
          const gone = tables[child].filter(r => keys.has(r[col]))
          tables[child] = tables[child].filter(r => !keys.has(r[col]))
          if (gone.length) cascadeDelete(child, gone)
        } else if (action === 'set null') {
          tables[child].forEach(r => { if (keys.has(r[col])) r[col] = null })
        }
      }
    }
  }

  class Query {
    constructor(table) {
      if (!schema[table]) throw new Error(`relation "${table}" does not exist`)
      this.table = table
      this.op = 'select'
      this.filters = []
      this.payload = null
      this.opts = {}
      this.orderBy = null
      this.returning = false
      this.single_ = false
    }
    select() { if (this.op !== 'select') this.returning = true; return this }
    insert(row) { this.op = 'insert'; this.payload = row; return this }
    update(patch) { this.op = 'update'; this.payload = patch; return this }
    upsert(row, opts = {}) { this.op = 'upsert'; this.payload = row; this.opts = opts; return this }
    delete() { this.op = 'delete'; return this }
    eq(col, v) { this.filters.push(['eq', col, v]); return this }
    neq(col, v) { this.filters.push(['neq', col, v]); return this }
    in(col, list) { this.filters.push(['in', col, list]); return this }
    order(col, { ascending = true } = {}) { this.orderBy = [col, ascending]; return this }
    single() { this.single_ = true; return this }

    matchRow(r) {
      return this.filters.every(([op, col, v]) =>
        op === 'eq' ? r[col] === v : op === 'neq' ? r[col] !== v : v.includes(r[col]))
    }
    validateFilters() {
      for (const [op, col, v] of this.filters) {
        if (op === 'in') {
          // PostgREST transforma lista vazia em "in.()", que é erro de sintaxe no banco real
          if (!v.length) throw pgError('PGRST100', `failed to parse filter (in.()) on column "${col}"`)
          v.forEach(x => checkValue(this.table, col, x))
        } else checkValue(this.table, col, v)
      }
    }
    run() {
      calls.push({ table: this.table, op: this.op, filters: this.filters })
      this.validateFilters()
      const rows = tables[this.table]
      let out
      if (this.op === 'select') {
        out = rows.filter(r => this.matchRow(r)).map(r => structuredClone(r))
        if (this.orderBy) {
          const [c, asc] = this.orderBy
          out.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1))
        }
      } else if (this.op === 'insert') {
        const row = withDefaults(this.table, this.payload)
        validateRow(this.table, row)
        rows.push(row)
        out = [structuredClone(row)]
      } else if (this.op === 'update') {
        if (!this.filters.length) throw pgError('21000', 'UPDATE requires a WHERE clause')
        out = []
        for (const r of rows.filter(x => this.matchRow(x))) {
          const next = { ...r, ...this.payload }
          validateRow(this.table, next, { ignore: r })
          Object.assign(r, next)
          out.push(structuredClone(r))
        }
      } else if (this.op === 'upsert') {
        const conflict = (this.opts.onConflict || schema[this.table].primaryKey.join(',')).split(',')
        const existing = rows.find(r => conflict.every(c => r[c] === this.payload[c]))
        if (existing) {
          const next = { ...existing, ...this.payload }
          validateRow(this.table, next, { ignore: existing })
          Object.assign(existing, next)
          out = [structuredClone(existing)]
        } else {
          const row = withDefaults(this.table, this.payload)
          validateRow(this.table, row)
          rows.push(row)
          out = [structuredClone(row)]
        }
      } else if (this.op === 'delete') {
        if (!this.filters.length) throw pgError('21000', 'DELETE requires a WHERE clause')
        const removed = rows.filter(r => this.matchRow(r))
        tables[this.table] = rows.filter(r => !this.matchRow(r))
        cascadeDelete(this.table, removed)
        out = removed
      }
      if (this.single_) {
        if (out.length !== 1) throw pgError('PGRST116', 'JSON object requested, multiple (or no) rows returned')
        return out[0]
      }
      return this.op === 'select' || this.returning ? out : null
    }
    then(resolve, reject) {
      let result
      try { result = { data: this.run(), error: null } } catch (e) {
        result = { data: null, error: e.code ? e : pgError('XX000', String(e.message || e)) }
      }
      return Promise.resolve(result).then(resolve, reject)
    }
  }

  return {
    from: table => new Query(table),
    tables,
    calls,
    reset() { for (const t of Object.keys(tables)) tables[t] = []; calls.length = 0 },
  }
}

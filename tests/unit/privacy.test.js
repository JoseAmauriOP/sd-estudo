import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MIN_PUBLICO } from '../../src/lib/privacy'

describe('privacidade do desempenho', () => {
  it('o limite mostrado na interface é o mesmo aplicado no servidor', () => {
    const sql = readFileSync(resolve(process.cwd(), 'supabase/schema.sql'), 'utf8')
    expect(MIN_PUBLICO).toBe(60)
    expect(sql).toContain(`score >= ${MIN_PUBLICO}`)
  })
})

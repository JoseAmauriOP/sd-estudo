import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { freshDb } from './support/db'

beforeEach(async () => {
  localStorage.clear()
  // Cada teste começa com o banco vazio (Postgres real em memória, mesmo schema do Supabase)
  await freshDb()
}, 60000)

afterEach(() => {
  cleanup()
})

import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import { makeLocal, setDb } from '../src/lib/db'

beforeEach(() => {
  localStorage.clear()
  // Cada teste começa com um banco local vazio; testes de integração trocam por um Supabase falso
  setDb(makeLocal(localStorage))
})

afterEach(() => {
  cleanup()
})

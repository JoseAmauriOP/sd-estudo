import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as api from '../../src/lib/api'

export function setup(ui) {
  const user = userEvent.setup()
  return { user, ...render(ui) }
}

// Cria pessoas no banco atual (local por padrão nos testes)
export async function people(...names) {
  const out = []
  for (const n of names) out.push(await api.login(n, 'turma-1'))
  return out
}

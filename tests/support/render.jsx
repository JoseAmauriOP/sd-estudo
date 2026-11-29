import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as api from '../../src/lib/api'
import { TOKEN_KEY } from '../../src/lib/api'

export function setup(ui) {
  const user = userEvent.setup()
  return { user, ...render(ui) }
}

// Cria pessoas no banco e devolve seus perfis com o token de cada uma.
// A ÚLTIMA pessoa criada fica com a sessão ativa no navegador; use `as(p)` para trocar.
export async function people(...names) {
  const out = []
  for (const n of names) {
    const p = await api.entrar(n, 'turma-1', '1234')
    out.push({ ...p, token: localStorage.getItem(TOKEN_KEY) })
  }
  return out
}

export function as(person) {
  localStorage.setItem(TOKEN_KEY, person.token)
  return person
}

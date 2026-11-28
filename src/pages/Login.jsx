import { useState } from 'react'
import { login } from '../lib/api'
import { isShared } from '../lib/db'

export default function Login({ onLogin }) {
  const [name, setName] = useState('')
  const [group, setGroup] = useState('sd-ufc-2026')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setLoading(true); setError('')
    try { onLogin(await login(name, group)) } catch (err) { setError(err.message) }
    setLoading(false)
  }

  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <h1>SD Estudo</h1>
        <p className="muted">Prática de questões abertas de Sistemas Distribuídos — P2 em 07/12.</p>
        <label>Seu nome
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Amauri" required minLength={2} />
        </label>
        <label>Código do grupo
          <input value={group} onChange={e => setGroup(e.target.value)} required />
          <small className="muted">Quem usar o mesmo código estuda no mesmo grupo. Use sempre o mesmo nome para manter seu progresso.</small>
        </label>
        <button className="primary" disabled={loading}>{loading ? 'Entrando…' : 'Entrar'}</button>
        {error && <p className="error">{error}</p>}
        {!isShared && <p className="warn-box">Modo local: os dados ficam só neste navegador (banco do grupo não configurado).</p>}
      </form>
    </div>
  )
}

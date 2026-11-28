import { useState } from 'react'
import { login } from '../lib/api'
import { isShared } from '../lib/db'
import { Pampa } from '../components/Art'

export default function Login({ onLogin }) {
  const [name, setName] = useState('')
  const [group, setGroup] = useState('sd-ufc-2026')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setLoading(true); setError('')
    try { onLogin(await login(name, group)) } catch (err) { setError('Deu ruim ao entrar: ' + err.message) }
    setLoading(false)
  }

  return (
    <div className="login">
      <div className="login-box">
        <form className="card" onSubmit={submit}>
          <div className="login-hero"><Pampa /></div>
          <div className="faixa" />
          <div className="login-body">
            <h1>SD Estudo</h1>
            <p className="muted">Bora encarar a P2 de Sistemas Distribuídos (07/12) treinando questão aberta do jeito que cai na prova.</p>
            <label>Como tu te chama?
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Amauri" required minLength={2} />
            </label>
            <label>Código do grupo
              <input value={group} onChange={e => setGroup(e.target.value)} required />
              <small className="muted">Quem usar o mesmo código cai no mesmo grupo. Entra sempre com o mesmo nome pra não perder teu progresso.</small>
            </label>
            <button className="primary" disabled={loading} style={{ width: '100%' }}>{loading ? 'Entrando…' : 'Entrar'}</button>
            {error && <p className="error">{error}</p>}
            {!isShared && <p className="warn-box">Modo local: teus dados ficam só neste navegador.</p>}
          </div>
        </form>
      </div>
    </div>
  )
}

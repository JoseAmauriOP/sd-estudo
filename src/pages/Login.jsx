import { useState } from 'react'
import { entrar } from '../lib/api'
import { isShared } from '../lib/db'
import { Pampa } from '../components/Art'

export default function Login({ onLogin, lembrado, aviso }) {
  const [name, setName] = useState(lembrado?.name || '')
  const [group, setGroup] = useState(lembrado?.group_code || 'sd-ufc-2026')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      onLogin(await entrar(name, group, pin))
    } catch (err) {
      setError(err.message)
      setPin('')
      setLoading(false)
    }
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
            {aviso && <p className="warn-box" role="status">{aviso}</p>}
            <label>Como tu te chama?
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Amauri" required minLength={2} maxLength={60} autoComplete="username" />
            </label>
            <label>Código do grupo
              <input value={group} onChange={e => setGroup(e.target.value)} required maxLength={60} />
              <small className="muted">Quem usar o mesmo código cai no mesmo grupo.</small>
            </label>
            <label>PIN (4 a 6 números)
              <input
                type="password" inputMode="numeric" pattern="[0-9]{4,6}" minLength={4} maxLength={6}
                value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))}
                required autoComplete="current-password" placeholder="••••"
              />
              <small className="muted">Primeira vez? Inventa um PIN agora e guarda ele. Já tem? Usa o mesmo de sempre, em qualquer aparelho.</small>
            </label>
            <button className="primary" disabled={loading} style={{ width: '100%' }}>{loading ? 'Entrando…' : 'Entrar'}</button>
            {error && <p className="error" role="alert">{error}</p>}
            <p className="muted small">Esqueceu o PIN? Fala com quem administra o grupo pra liberar um novo.</p>
            {!isShared && <p className="warn-box">Modo de teste: banco local, só neste navegador.</p>}
          </div>
        </form>
      </div>
    </div>
  )
}

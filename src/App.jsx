import { useEffect, useState } from 'react'
import Login from './pages/Login'
import Home from './pages/Home'
import Study from './pages/Study'
import Practice from './pages/Practice'
import Group from './pages/Group'
import Settings from './pages/Settings'
import Guide from './pages/Guide'
import { Cuia } from './components/Art'
import { ensureProfile } from './lib/api'
import { CONTRIBUTING_URL, ISSUES_URL } from './lib/config'

export const SESSION = 'sdestudo_user'
export const TABS = [
  ['inicio', 'Início'],
  ['estudar', 'Estudar'],
  ['praticar', 'Praticar'],
  ['grupo', 'Grupo'],
  ['guia', 'Como usar'],
  ['config', 'Ajustes'],
]
const VALID = new Set(TABS.map(([id]) => id))
const tabFromHash = () => {
  const h = location.hash.slice(1)
  return VALID.has(h) ? h : 'inicio'
}

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION)) } catch { return null }
}

export default function App() {
  const [user, setUser] = useState(readSession)
  // A sessão salva só é usada depois de confirmada no banco
  const [checked, setChecked] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const [tab, setTab] = useState(tabFromHash)

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    let alive = true
    const saved = readSession()
    if (!saved) { setChecked(true); return }
    ensureProfile(saved)
      .then(p => {
        if (!alive) return
        if (!p) { localStorage.removeItem(SESSION); setUser(null) }
        else { localStorage.setItem(SESSION, JSON.stringify(p)); setUser(p) }
        setChecked(true)
      })
      .catch(e => { if (alive) { setSessionError(e.message); setChecked(true) } })
    return () => { alive = false }
  }, [])

  const go = t => { location.hash = t; setTab(t); window.scrollTo(0, 0) }
  const logout = () => { localStorage.removeItem(SESSION); setUser(null) }

  if (!checked) return <div className="login"><p className="muted">Carregando…</p></div>
  if (!user) return <Login onLogin={u => { localStorage.setItem(SESSION, JSON.stringify(u)); setUser(u); setSessionError(''); go('inicio') }} />

  return (
    <div className="app">
      <header>
        <div className="header-in">
          <span className="logo"><Cuia size={30} /><span>SD Estudo<small>Sistemas Distribuídos · P2</small></span></span>
          <nav>
            {TABS.map(([id, label]) => (
              <button key={id} className={tab === id ? 'on' : ''} onClick={() => go(id)}>{label}</button>
            ))}
          </nav>
        </div>
        <div className="faixa" />
      </header>
      <main>
        {sessionError && (
          <p className="warn-box">Não consegui confirmar teu login com o banco ({sessionError}). Se algo não salvar, sai em Ajustes e entra de novo.</p>
        )}
        {tab === 'inicio' && <Home user={user} go={go} />}
        {tab === 'estudar' && <Study />}
        {tab === 'praticar' && <Practice user={user} />}
        {tab === 'grupo' && <Group user={user} />}
        {tab === 'guia' && <Guide go={go} />}
        {tab === 'config' && <Settings user={user} onLogout={logout} />}
      </main>
      <footer>
        <p>Feito pela turma, pra turma · bons estudos!</p>
        <p className="footer-links">
          <a href={ISSUES_URL} target="_blank" rel="noreferrer">Achou um erro? Reporta aqui</a>
          <span aria-hidden="true"> · </span>
          <a href={CONTRIBUTING_URL} target="_blank" rel="noreferrer">Quer ajudar no projeto?</a>
        </p>
      </footer>
    </div>
  )
}

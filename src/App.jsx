import { useEffect, useState } from 'react'
import Login from './pages/Login'
import Home from './pages/Home'
import Learn from './pages/Learn'
import Study from './pages/Study'
import Practice from './pages/Practice'
import Group from './pages/Group'
import Settings from './pages/Settings'
import Guide from './pages/Guide'
import { Cuia } from './components/Art'
import Musica from './components/Musica'
import { sair, SESSION_EVENT, sessaoAtual } from './lib/api'
import { CONTRIBUTING_URL, ISSUES_URL } from './lib/config'

export const SESSION = 'sdestudo_user'
export const TABS = [
  ['inicio', 'Início'],
  ['aprender', 'Aprender'],
  ['estudar', 'Estudar'],
  ['praticar', 'Praticar'],
  ['grupo', 'Grupo'],
  ['guia', 'Como usar'],
  ['config', 'Ajustes'],
]
const VALID = new Set(TABS.map(([id]) => id))
// No celular, só estas ficam na barra de baixo; as outras entram no "Mais"
const PRINCIPAIS = new Set(['inicio', 'aprender', 'praticar'])
const tabFromHash = () => {
  const h = location.hash.slice(1)
  return VALID.has(h) ? h : 'inicio'
}

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION)) } catch { return null }
}

export default function App() {
  const [user, setUser] = useState(null)
  const [checked, setChecked] = useState(false)
  const [aviso, setAviso] = useState('')
  const [tab, setTab] = useState(tabFromHash)
  const [mais, setMais] = useState(false)
  const [abrir, setAbrir] = useState(null) // deck que o Início pediu pra abrir na aba Aprender

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // A sessão salva no navegador só vale depois de confirmada pelo banco
  useEffect(() => {
    let alive = true
    sessaoAtual()
      .then(p => { if (alive) { setUser(p); setChecked(true) } })
      .catch(e => { if (alive) { setAviso('Não consegui falar com o banco: ' + e.message); setChecked(true) } })
    return () => { alive = false }
  }, [])

  // Sessão expirou no meio do uso: volta pro login
  useEffect(() => {
    const onExpired = () => { setUser(null); setAviso('Tua sessão expirou. Entra de novo com teu nome e PIN.') }
    window.addEventListener(SESSION_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EVENT, onExpired)
  }, [])

  const go = (t, deck = null) => { location.hash = t; setTab(t); setAbrir(deck); setAviso(''); setMais(false); window.scrollTo(0, 0) }
  const logout = async () => { await sair(); setUser(null); setAviso('') }
  const onLogin = u => {
    localStorage.setItem(SESSION, JSON.stringify({ name: u.name, group_code: u.group_code }))
    setUser(u)
    go('inicio') // limpa avisos antigos; o do PIN vem depois pra não ser apagado
    setAviso(u.pinCriado ? 'PIN criado! Guarda ele bem: tu vai precisar dele pra entrar de outro aparelho.' : '')
  }

  if (!checked) return <div className="login"><p className="muted">Carregando…</p></div>
  // Nome e grupo da última sessão já vêm preenchidos no login
  if (!user) return <Login onLogin={onLogin} lembrado={readSession()} aviso={aviso} />

  return (
    <div className="app">
      <header>
        <div className="header-in">
          <span className="logo"><Cuia size={30} /><span>SD Estudo<small>Sistemas Distribuídos · P2</small></span></span>
          <nav className={mais ? 'aberto' : ''}>
            {TABS.map(([id, label]) => (
              <button key={id} className={[tab === id && 'on', !PRINCIPAIS.has(id) && 'secundaria'].filter(Boolean).join(' ')} onClick={() => go(id)}>{label}</button>
            ))}
            <button className={'mais' + (!PRINCIPAIS.has(tab) ? ' on' : '')} aria-expanded={mais} onClick={() => setMais(m => !m)}>{mais ? 'Fechar' : 'Mais'}</button>
          </nav>
        </div>
        <div className="faixa" />
      </header>
      <main>
        {aviso && (
          <p className="warn-box aviso" role="status">
            <span>{aviso}</span>
            <button className="link" onClick={() => setAviso('')} aria-label="Fechar aviso">Fechar</button>
          </p>
        )}
        {tab === 'inicio' && <Home user={user} go={go} />}
        {tab === 'aprender' && <Learn abrir={abrir} />}
        {tab === 'estudar' && <Study />}
        {tab === 'praticar' && <Practice />}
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
      <Musica />
    </div>
  )
}

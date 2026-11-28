import { useEffect, useState } from 'react'
import Login from './pages/Login'
import Home from './pages/Home'
import Study from './pages/Study'
import Practice from './pages/Practice'
import Group from './pages/Group'
import Settings from './pages/Settings'

const SESSION = 'sdestudo_user'
const TABS = [
  ['inicio', 'Início'],
  ['estudar', 'Estudar'],
  ['praticar', 'Praticar'],
  ['grupo', 'Grupo'],
  ['config', 'Config.'],
]

export default function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem(SESSION)) } catch { return null }
  })
  const [tab, setTab] = useState(() => location.hash.slice(1) || 'inicio')

  useEffect(() => {
    const onHash = () => setTab(location.hash.slice(1) || 'inicio')
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = t => { location.hash = t; setTab(t); window.scrollTo(0, 0) }

  if (!user) return <Login onLogin={u => { localStorage.setItem(SESSION, JSON.stringify(u)); setUser(u) }} />

  return (
    <div className="app">
      <header>
        <span className="logo">SD Estudo</span>
        <nav>
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => go(id)}>{label}</button>
          ))}
        </nav>
      </header>
      <main>
        {tab === 'inicio' && <Home user={user} go={go} />}
        {tab === 'estudar' && <Study />}
        {tab === 'praticar' && <Practice user={user} />}
        {tab === 'grupo' && <Group user={user} />}
        {tab === 'config' && <Settings user={user} onLogout={() => { localStorage.removeItem(SESSION); setUser(null) }} />}
      </main>
    </div>
  )
}

import { useState } from 'react'
import { DEFAULT_MODEL, getAIConfig, setAIConfig, testKey } from '../lib/ai'
import { isShared } from '../lib/db'
import { resetProgress, trocarPin } from '../lib/api'

export const CONFIRM_WORD = 'ZERAR'

export default function Settings({ user, onLogout }) {
  const cfg = getAIConfig()
  const [key, setKey] = useState(cfg.key)
  const [model, setModel] = useState(cfg.model)
  const [status, setStatus] = useState('')

  async function save() {
    setAIConfig({ key, model })
    if (!key) { setStatus('Chave removida. O app funciona normal sem IA.'); return }
    setStatus('Testando a chave…')
    try { setStatus((await testKey()) ? '✅ Chave funcionando!' : 'A chave respondeu, mas de um jeito estranho.') }
    catch (e) { setStatus('❌ ' + e.message) }
  }

  return (
    <div>
      <div className="card">
        <h2>Tua conta</h2>
        <p>Tu tá como <b>{user.name}</b> no grupo <b>{user.group_code}</b>.</p>
        <p className="muted small">Banco: {isShared ? 'compartilhado com o grupo' : 'de teste (só neste navegador)'}</p>
        <button className="secondary" onClick={onLogout}>Sair</button>
      </div>
      <div className="card">
        <h2>IA (opcional, com tua própria chave)</h2>
        <p className="muted small">
          Com uma chave da API do Google Gemini, a IA corrige tuas respostas pela rubrica e faz perguntas sob medida pra onde tu errou.
          A chave fica <b>só neste navegador</b> e nunca vai pro banco do grupo. Dá pra criar uma em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> (confere os limites do plano gratuito).
        </p>
        <label>Chave da API
          <input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="AIza..." autoComplete="off" />
        </label>
        <label>Modelo
          <input value={model} onChange={e => setModel(e.target.value)} placeholder={DEFAULT_MODEL} />
          <small className="muted">Se esse modelo sair do ar, troca pelo nome de outro disponível na tua conta.</small>
        </label>
        <button className="primary" onClick={save}>Salvar e testar</button>
        {status && <p>{status}</p>}
      </div>
      <PinCard />
      <ResetCard user={user} />
    </div>
  )
}

function PinCard() {
  const [atual, setAtual] = useState('')
  const [novo, setNovo] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const soNumeros = v => v.replace(/\D/g, '').slice(0, 6)

  async function trocar(e) {
    e.preventDefault()
    setBusy(true); setMsg('')
    try {
      await trocarPin(atual, novo)
      setMsg('PIN trocado! Os outros aparelhos onde tu tava logado foram desconectados.')
      setAtual(''); setNovo('')
    } catch (err) { setMsg(err.message) }
    setBusy(false)
  }

  return (
    <form className="card" onSubmit={trocar}>
      <h2>Trocar PIN</h2>
      <div className="grid-form">
        <label>PIN atual
          <input type="password" inputMode="numeric" value={atual} onChange={e => setAtual(soNumeros(e.target.value))} autoComplete="current-password" required />
        </label>
        <label>PIN novo (4 a 6 números)
          <input type="password" inputMode="numeric" value={novo} onChange={e => setNovo(soNumeros(e.target.value))} autoComplete="new-password" required />
        </label>
      </div>
      <button className="secondary" disabled={busy || atual.length < 4 || novo.length < 4}>Trocar PIN</button>
      {msg && <p role="status">{msg}</p>}
    </form>
  )
}

function ResetCard({ user }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function doReset() {
    setBusy(true); setMsg('')
    try {
      await resetProgress()
      setMsg('Pronto! Teu progresso foi zerado. Agora é começar de novo, com calma.')
      setOpen(false); setTyped('')
    } catch (e) { setMsg('Não consegui zerar: ' + e.message) }
    setBusy(false)
  }

  return (
    <div className="card zona-perigo">
      <h2>Começar do zero</h2>
      <p className="muted small">Apaga <b>todas as tuas respostas</b> (inclusive de simulados), as correções que a galera fez nelas, o agendamento das revisões e teu progresso na aba Aprender. Tuas explicações e perguntas em “Explicar pra galera” continuam lá. <b>Não dá pra desfazer.</b></p>
      {!open ? (
        <button className="perigo" onClick={() => { setOpen(true); setMsg('') }}>Zerar meu progresso</button>
      ) : (
        <div className="confirmar">
          <label>Pra confirmar, digita <b>{CONFIRM_WORD}</b>:
            <input value={typed} onChange={e => setTyped(e.target.value)} aria-label="Confirmação" autoComplete="off" />
          </label>
          <div className="row">
            <button className="perigo" disabled={typed.trim().toUpperCase() !== CONFIRM_WORD || busy} onClick={doReset}>
              {busy ? 'Apagando…' : 'Sim, apagar tudo'}
            </button>
            <button className="ghost" onClick={() => { setOpen(false); setTyped('') }}>Cancelar</button>
          </div>
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  )
}

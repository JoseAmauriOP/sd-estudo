import { useState } from 'react'
import { DEFAULT_MODEL, getAIConfig, setAIConfig, testKey } from '../lib/ai'
import { isShared } from '../lib/db'

export default function Settings({ user, onLogout }) {
  const cfg = getAIConfig()
  const [key, setKey] = useState(cfg.key)
  const [model, setModel] = useState(cfg.model)
  const [status, setStatus] = useState('')

  async function save() {
    setAIConfig({ key, model })
    if (!key) { setStatus('Chave removida. O app funciona normalmente sem IA.'); return }
    setStatus('Testando a chave…')
    try { setStatus((await testKey()) ? '✅ Chave funcionando.' : 'A chave respondeu, mas de forma inesperada.') }
    catch (e) { setStatus('❌ ' + e.message) }
  }

  return (
    <div>
      <div className="card">
        <h2>Conta</h2>
        <p>Você entrou como <b>{user.name}</b> no grupo <b>{user.group_code}</b>.</p>
        <p className="muted small">Banco: {isShared ? 'compartilhado (Supabase)' : 'local (só este navegador)'}</p>
        <button className="secondary" onClick={onLogout}>Sair</button>
      </div>
      <div className="card">
        <h2>IA opcional (sua própria chave)</h2>
        <p className="muted small">
          Com uma chave da API do Google Gemini você ganha correção automática pela rubrica e perguntas de aprofundamento personalizadas.
          A chave fica <b>somente neste navegador</b> e nunca é enviada ao banco do grupo. Crie uma em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> (verifique os limites do plano gratuito).
        </p>
        <label>Chave da API
          <input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="AIza..." autoComplete="off" />
        </label>
        <label>Modelo
          <input value={model} onChange={e => setModel(e.target.value)} placeholder={DEFAULT_MODEL} />
          <small className="muted">Se o modelo padrão deixar de existir, troque pelo nome de um modelo disponível na sua conta.</small>
        </label>
        <button className="primary" onClick={save}>Salvar e testar</button>
        {status && <p>{status}</p>}
      </div>
    </div>
  )
}

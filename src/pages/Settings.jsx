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
        <p className="muted small">Banco: {isShared ? 'compartilhado com o grupo' : 'local (só neste navegador)'}</p>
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
    </div>
  )
}

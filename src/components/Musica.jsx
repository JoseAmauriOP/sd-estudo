import { useState } from 'react'
import { PADRAO, embedUrl } from '../lib/spotify'

const KEY = 'sdestudo_musica'
const ler = () => { try { return localStorage.getItem(KEY) || PADRAO } catch { return PADRAO } }

// Player do Spotify flutuante. O iframe só carrega depois da primeira abertura e,
// depois disso, fica montado (só escondido) pra música não parar ao fechar o painel ou trocar de aba.
export default function Musica() {
  const [aberto, setAberto] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [link, setLink] = useState(ler)
  const [rascunho, setRascunho] = useState('')
  const [erro, setErro] = useState('')

  const abrir = () => { setAberto(a => !a); setCarregado(true) }
  const trocar = e => {
    e.preventDefault()
    if (!embedUrl(rascunho)) return setErro('Cola um link do Spotify (playlist, álbum ou música).')
    setLink(rascunho.trim()); setRascunho(''); setErro('')
    try { localStorage.setItem(KEY, rascunho.trim()) } catch { /* sem armazenamento: vale só nesta visita */ }
  }
  const voltarPadrao = () => {
    setLink(PADRAO); setErro('')
    try { localStorage.removeItem(KEY) } catch { /* idem */ }
  }

  return (
    <div className="musica">
      {carregado && (
        <div className="card musica-painel" hidden={!aberto}>
          <iframe title="Player do Spotify" src={embedUrl(link)} height="152" loading="lazy"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
          <form onSubmit={trocar}>
            <label>Tua playlist do Spotify
              <input value={rascunho} onChange={e => setRascunho(e.target.value)} placeholder="https://open.spotify.com/playlist/…" />
            </label>
            {erro && <p className="error small" role="alert">{erro}</p>}
            <div className="row">
              <button className="secondary" type="submit">Tocar essa</button>
              {link !== PADRAO && <button className="link" type="button" onClick={voltarPadrao}>Voltar pro lofi</button>}
            </div>
          </form>
          <p className="muted small">Sem login no Spotify, toca só uma prévia de cada música.</p>
        </div>
      )}
      <button className="musica-botao" onClick={abrir} aria-expanded={aberto} aria-label={aberto ? 'Fechar player de música' : 'Abrir player de música'}>
        🎧
      </button>
    </div>
  )
}

// Playlist padrão: "Lofi Beats" (oficial do Spotify)
export const PADRAO = 'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn'

// Converte um link ou URI do Spotify no endereço do player embutido.
// Só aceita open.spotify.com ou spotify:<tipo>:<id>; o src do iframe é montado só com as partes validadas.
export function embedUrl(link) {
  const m = String(link || '').trim().match(
    /^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist|show|episode)\/|spotify:(playlist|album|track|artist|show|episode):)([A-Za-z0-9]{22})(?:[/?#].*)?$/,
  )
  return m ? `https://open.spotify.com/embed/${m[1] || m[2]}/${m[3]}?theme=0` : null
}

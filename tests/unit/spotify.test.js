import { describe, expect, it } from 'vitest'
import { PADRAO, embedUrl } from '../../src/lib/spotify'

describe('embedUrl', () => {
  const id = '37i9dQZF1DWWQRwui0ExPn'
  it('aceita links e URIs do Spotify', () => {
    expect(embedUrl(PADRAO)).toBe(`https://open.spotify.com/embed/playlist/${id}?theme=0`)
    expect(embedUrl(`https://open.spotify.com/intl-pt/playlist/${id}?si=abc123`)).toBe(`https://open.spotify.com/embed/playlist/${id}?theme=0`)
    expect(embedUrl(`  spotify:album:${id} `)).toBe(`https://open.spotify.com/embed/album/${id}?theme=0`)
  })
  it('recusa o que não for do Spotify', () => {
    for (const x of ['', 'lofi', 'https://youtube.com/watch?v=1', `https://evil.com/open.spotify.com/playlist/${id}`,
      `https://open.spotify.com/playlist/${id}"><script>`, `javascript:alert(1)//open.spotify.com/playlist/${id}`])
      expect(embedUrl(x), x).toBeNull()
  })
})

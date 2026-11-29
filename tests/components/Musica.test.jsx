import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import Musica from '../../src/components/Musica'
import { setup } from '../support/render'

describe('<Musica />', () => {
  it('só carrega o Spotify ao abrir, troca a playlist e mantém o player ao fechar', async () => {
    const { user } = setup(<Musica />)
    expect(screen.queryByTitle('Player do Spotify')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Abrir player de música' }))
    expect(screen.getByTitle('Player do Spotify').src).toContain('/embed/playlist/37i9dQZF1DWWQRwui0ExPn')

    await user.type(screen.getByLabelText(/Tua playlist/), 'https://youtube.com/x')
    await user.click(screen.getByRole('button', { name: 'Tocar essa' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Cola um link do Spotify')

    await user.clear(screen.getByLabelText(/Tua playlist/))
    await user.type(screen.getByLabelText(/Tua playlist/), 'https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy')
    await user.click(screen.getByRole('button', { name: 'Tocar essa' }))
    expect(screen.getByTitle('Player do Spotify').src).toContain('/embed/album/4aawyAB9vmqN3uQ7FjRGTy')
    expect(localStorage.getItem('sdestudo_musica')).toContain('4aawyAB9vmqN3uQ7FjRGTy')

    await user.click(screen.getByRole('button', { name: 'Fechar player de música' }))
    expect(screen.getByTitle('Player do Spotify')).not.toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Abrir player de música' }))
    await user.click(screen.getByRole('button', { name: 'Voltar pro lofi' }))
    expect(screen.getByTitle('Player do Spotify').src).toContain('37i9dQZF1DWWQRwui0ExPn')
  })
})

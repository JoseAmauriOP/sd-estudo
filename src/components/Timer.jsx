import { useEffect, useState } from 'react'

export const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

// Cronômetro crescente; com `limit` (segundos) vira contagem regressiva
export default function Timer({ start, limit }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const elapsed = Math.max(0, Math.floor((now - start) / 1000))
  if (limit) {
    const left = Math.max(0, limit - elapsed)
    return <span className={'timer' + (left < 300 ? ' warn' : '')}>⏱ {fmt(left)} restantes</span>
  }
  return <span className="timer">⏱ {fmt(elapsed)}</span>
}

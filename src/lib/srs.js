// Repetição espaçada (Leitner comprimido até a prova)
export const EXAM_DATE = '2026-12-07'
export const LAST_REVIEW_DATE = '2026-12-06'

export function today() {
  const d = new Date()
  return toISO(d)
}
export function toISO(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  return toISO(new Date(y, m - 1, d + n))
}
export function daysUntilExam() {
  const [y, m, d] = EXAM_DATE.split('-').map(Number)
  const t = new Date(); t.setHours(0, 0, 0, 0)
  return Math.round((new Date(y, m - 1, d) - t) / 86400000)
}

const INTERVAL = { errei: 1, parcial: 2, acertei: 4 }
const BOX = { errei: 1, parcial: 2, acertei: 3 }

export function nextReview(rating) {
  let due = addDays(today(), INTERVAL[rating])
  // Nada é agendado depois da véspera da prova; se já passou, revisa no dia seguinte
  if (due > LAST_REVIEW_DATE && today() < LAST_REVIEW_DATE) due = LAST_REVIEW_DATE
  return { box: BOX[rating], due_date: due }
}

export const RATING_LABEL = { errei: 'Errei / não sabia', parcial: 'Parcial', acertei: 'Acertei' }

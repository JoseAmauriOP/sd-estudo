import data from '../data/questions.json'
import decks from '../data/aprender/decks.json'

export const topics = data.topics
export const questions = data.questions
export const qById = Object.fromEntries(questions.map(q => [q.id, q]))
export const topicTitle = id => topics.find(t => t.id === id)?.title || id
// "Slides: Algoritmos Distribuídos I, p. 8–12" (questões sem ref ficam sem texto)
export const refText = q => q.ref && `Slides: ${decks.find(d => d.id === q.ref.deck).title}, p. ${q.ref.pages[0]}–${q.ref.pages[1]}`

export function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

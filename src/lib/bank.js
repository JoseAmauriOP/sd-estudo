import data from '../data/questions.json'

export const topics = data.topics
export const questions = data.questions
export const qById = Object.fromEntries(questions.map(q => [q.id, q]))
export const topicTitle = id => topics.find(t => t.id === id)?.title || id

export function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Operações de alto nível usadas pelas telas
import { db } from './db'
import { nextReview } from './srs'

export async function login(name, groupCode) {
  const row = { name: name.replace(/\s+/g, ' ').trim(), group_code: groupCode.trim().toLowerCase() }
  if (row.name.length < 2) throw new Error('O nome precisa ter pelo menos 2 letras.')
  if (!row.group_code) throw new Error('Informa o código do grupo.')
  // Acha a pessoa ignorando maiúsculas, acentos e espaços extras ("amauri" = "Amauri" = "Amaurí")
  const key = nameKey(row.name)
  const found = (await db.select('profiles', { group_code: row.group_code }, { order: 'created_at' }))
    .find(p => nameKey(p.name) === key)
  if (found) return found
  return db.insert('profiles', row)
}

export function nameKey(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
}

// Confere se o perfil salvo no navegador ainda existe no banco.
// Se não existir (ex.: entrou quando o app estava em modo local, ou o banco foi recriado),
// recria/reencontra o perfil pelo nome + grupo, para não dar erro ao salvar respostas.
export async function ensureProfile(session) {
  if (!session?.name || !session?.group_code) return null
  let byId = []
  try { if (session.id) byId = await db.select('profiles', { id: session.id }) } catch { byId = [] } // id inválido p/ o banco
  if (byId.length) return byId[0]
  return login(session.name, session.group_code)
}

// Apaga as respostas (e, em cascata, as correções recebidas) e o agendamento de revisões da pessoa.
// Explicações e perguntas no "Explicar pra galera" são mantidas, porque fazem parte da conversa do grupo.
export async function resetProgress(user) {
  await db.remove('reviews', { user_id: user.id })
  const mine = await db.select('attempts', { user_id: user.id })
  // No modo local não há cascata: apaga as correções dessas respostas explicitamente
  await db.remove('peer_reviews', { attempt_id: { in: mine.map(a => a.id) } })
  await db.remove('attempts', { user_id: user.id })
}

export async function saveAttempt(user, data) {
  const attempt = await db.insert('attempts', {
    user_id: user.id,
    group_code: user.group_code,
    ...data,
  })
  if (data.self_rating && data.mode !== 'simulado') {
    await db.upsert(
      'reviews',
      { user_id: user.id, question_id: data.question_id, ...nextReview(data.self_rating), updated_at: new Date().toISOString() },
      ['user_id', 'question_id']
    )
  }
  return attempt
}

export async function rateSimuladoAttempt(user, attempt, rating, rubricHits) {
  await db.update('attempts', { id: attempt.id }, { self_rating: rating, rubric_hits: rubricHits })
  await db.upsert(
    'reviews',
    { user_id: user.id, question_id: attempt.question_id, ...nextReview(rating), updated_at: new Date().toISOString() },
    ['user_id', 'question_id']
  )
}

export const myAttempts = user => db.select('attempts', { user_id: user.id }, { order: 'created_at' })
export const myReviews = user => db.select('reviews', { user_id: user.id })
export const groupMembers = user => db.select('profiles', { group_code: user.group_code }, { order: 'created_at' })
export const groupAttempts = user =>
  db.select('attempts', { group_code: user.group_code, mode: { in: ['grupo', 'simulado'] } }, { order: 'created_at' })
export const peerReviewsFor = attemptIds => db.select('peer_reviews', { attempt_id: { in: attemptIds } })
export const addPeerReview = (user, attemptId, rubricHits, comment) =>
  db.insert('peer_reviews', { attempt_id: attemptId, reviewer_id: user.id, rubric_hits: rubricHits, comment })

export const listExplanations = user => db.select('explanations', { group_code: user.group_code }, { order: 'created_at' })
export const addExplanation = (user, topicId, content) =>
  db.insert('explanations', { user_id: user.id, group_code: user.group_code, topic_id: topicId, content })
export const listExplanationQuestions = ids => db.select('explanation_questions', { explanation_id: { in: ids } }, { order: 'created_at' })
export const addExplanationQuestion = (user, explanationId, question) =>
  db.insert('explanation_questions', { explanation_id: explanationId, user_id: user.id, question })
export const answerExplanationQuestion = (id, answer) => db.update('explanation_questions', { id }, { answer })

export const listMocks = user => db.select('mock_exams', { group_code: user.group_code }, { order: 'created_at' })
export const createMock = (user, title, questionIds, durationMin) =>
  db.insert('mock_exams', {
    group_code: user.group_code,
    title,
    question_ids: questionIds,
    duration_min: durationMin,
    created_by: user.id,
  })

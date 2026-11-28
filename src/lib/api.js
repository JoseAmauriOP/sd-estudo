// Operações de alto nível usadas pelas telas
import { db } from './db'
import { nextReview } from './srs'

export async function login(name, groupCode) {
  const row = { name: name.trim(), group_code: groupCode.trim().toLowerCase() }
  const found = await db.select('profiles', row)
  if (found.length) return found[0]
  return db.insert('profiles', row)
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

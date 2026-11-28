// Espelho de supabase/schema.sql usado pelo Supabase falso dos testes.
// O teste tests/unit/schema-sync.test.js garante que tabelas e colunas batem com o SQL real.
export const SCHEMA = {
  profiles: {
    columns: {
      id: { type: 'uuid', default: 'uuid' },
      name: { type: 'text', notNull: true },
      group_code: { type: 'text', notNull: true },
      created_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['id'],
    unique: [['name', 'group_code']],
  },
  attempts: {
    columns: {
      id: { type: 'uuid', default: 'uuid' },
      user_id: { type: 'uuid', notNull: true, references: ['profiles', 'id', 'cascade'] },
      group_code: { type: 'text', notNull: true },
      question_id: { type: 'text', notNull: true },
      answer: { type: 'text', notNull: true },
      rubric_hits: { type: 'jsonb', notNull: true, default: [] },
      self_rating: { type: 'text', check: [null, 'errei', 'parcial', 'acertei'] },
      elaboration: { type: 'text' },
      ai_feedback: { type: 'text' },
      mode: { type: 'text', notNull: true, default: 'solo', check: ['solo', 'grupo', 'simulado'] },
      mock_exam_id: { type: 'uuid' },
      seconds_spent: { type: 'int' },
      created_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['id'],
    unique: [],
  },
  reviews: {
    columns: {
      user_id: { type: 'uuid', notNull: true, references: ['profiles', 'id', 'cascade'] },
      question_id: { type: 'text', notNull: true },
      box: { type: 'int', notNull: true, default: 1 },
      due_date: { type: 'date', notNull: true, default: 'today' },
      updated_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['user_id', 'question_id'],
    unique: [],
  },
  peer_reviews: {
    columns: {
      id: { type: 'uuid', default: 'uuid' },
      attempt_id: { type: 'uuid', notNull: true, references: ['attempts', 'id', 'cascade'] },
      reviewer_id: { type: 'uuid', notNull: true, references: ['profiles', 'id', 'cascade'] },
      rubric_hits: { type: 'jsonb', notNull: true, default: [] },
      comment: { type: 'text' },
      created_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['id'],
    unique: [['attempt_id', 'reviewer_id']],
  },
  explanations: {
    columns: {
      id: { type: 'uuid', default: 'uuid' },
      user_id: { type: 'uuid', notNull: true, references: ['profiles', 'id', 'cascade'] },
      group_code: { type: 'text', notNull: true },
      topic_id: { type: 'text', notNull: true },
      content: { type: 'text', notNull: true },
      created_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['id'],
    unique: [],
  },
  explanation_questions: {
    columns: {
      id: { type: 'uuid', default: 'uuid' },
      explanation_id: { type: 'uuid', notNull: true, references: ['explanations', 'id', 'cascade'] },
      user_id: { type: 'uuid', notNull: true, references: ['profiles', 'id', 'cascade'] },
      question: { type: 'text', notNull: true },
      answer: { type: 'text' },
      created_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['id'],
    unique: [],
  },
  mock_exams: {
    columns: {
      id: { type: 'uuid', default: 'uuid' },
      group_code: { type: 'text', notNull: true },
      title: { type: 'text', notNull: true },
      question_ids: { type: 'jsonb', notNull: true },
      duration_min: { type: 'int', notNull: true, default: 60 },
      starts_at: { type: 'timestamptz', default: 'now' },
      created_by: { type: 'uuid', references: ['profiles', 'id', 'set null'] },
      created_at: { type: 'timestamptz', default: 'now' },
    },
    primaryKey: ['id'],
    unique: [],
  },
}

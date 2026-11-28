// IA opcional, "traga sua chave": a chave fica só no navegador de quem a informou.
// Provedor inicial: Google Gemini (API chamada direto do navegador).
const KEY_LS = 'sdestudo_ai_key'
const MODEL_LS = 'sdestudo_ai_model'
export const DEFAULT_MODEL = 'gemini-2.5-flash'

export function getAIConfig() {
  return {
    key: localStorage.getItem(KEY_LS) || '',
    model: localStorage.getItem(MODEL_LS) || DEFAULT_MODEL,
  }
}
export function setAIConfig({ key, model }) {
  if (key) localStorage.setItem(KEY_LS, key.trim()); else localStorage.removeItem(KEY_LS)
  localStorage.setItem(MODEL_LS, (model || DEFAULT_MODEL).trim())
}
export const hasAI = () => Boolean(getAIConfig().key)

async function callGemini(prompt, { json = true } = {}) {
  const { key, model } = getAIConfig()
  if (!key) throw new Error('Tu ainda não colocou uma chave de IA.')
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }),
    }
  )
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg = body?.error?.message || `HTTP ${res.status}`
    if (res.status === 429) throw new Error('Tua chave bateu o limite de uso (plano gratuito?). Tenta de novo daqui a uns minutos. Detalhe: ' + msg)
    throw new Error(msg)
  }
  const text = body?.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || ''
  if (!json) return text
  try { return JSON.parse(text) } catch { throw new Error('A IA respondeu num formato estranho. Tenta de novo.') }
}

export async function testKey() {
  const r = await callGemini('Responda apenas com o JSON {"ok": true}')
  return r?.ok === true
}

export async function gradeAnswer(question, answer) {
  const rubric = question.rubric.map((r, i) => `${i}. ${r}`).join('\n')
  const prompt = `Você é um professor exigente de Sistemas Distribuídos corrigindo uma questão DISCURSIVA de prova.
Avalie a resposta do aluno comparando com a rubrica e a resposta-modelo. Seja rigoroso com precisão técnica: um ponto só conta como coberto se estiver correto e explícito. Escreva em português do Brasil.

QUESTÃO:
${question.prompt}

RESPOSTA-MODELO (referência, não exija as mesmas palavras):
${question.model_answer}

RUBRICA (pontos obrigatórios, numerados):
${rubric}

RESPOSTA DO ALUNO:
${answer}

Devolva SOMENTE um JSON com este formato:
{
  "covered": [índices da rubrica cobertos corretamente],
  "partial": [índices mencionados de forma vaga ou incompleta],
  "errors": ["afirmações tecnicamente erradas presentes na resposta, citando o trecho"],
  "feedback": "2 a 4 frases: o que falta para a resposta valer nota máxima, começando pelo mais importante",
  "score": número de 0 a 10,
  "followup": "uma pergunta de aprofundamento (por quê / e se) que ataque a principal lacuna do aluno"
}`
  const r = await callGemini(prompt)
  const n = question.rubric.length
  const clean = arr => (Array.isArray(arr) ? arr.map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < n) : [])
  return {
    covered: clean(r.covered),
    partial: clean(r.partial),
    errors: Array.isArray(r.errors) ? r.errors.map(String) : [],
    feedback: String(r.feedback || ''),
    score: Number(r.score ?? 0),
    followup: String(r.followup || ''),
  }
}

export async function reviewElaboration(question, followup, answer) {
  const prompt = `Você é um professor de Sistemas Distribuídos. Um aluno respondeu a uma pergunta de aprofundamento.
Contexto da questão: ${question.prompt}
Resposta-modelo da questão: ${question.model_answer}
Pergunta de aprofundamento: ${followup}
Resposta do aluno: ${answer}
Devolva SOMENTE um JSON {"feedback": "2 a 3 frases em português: está correto? o que corrigir ou completar?"}`
  const r = await callGemini(prompt)
  return String(r.feedback || '')
}

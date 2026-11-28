import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MODEL, getAIConfig, gradeAnswer, hasAI, reviewElaboration, setAIConfig, testKey } from '../../src/lib/ai'
import { qById } from '../../src/lib/bank'

const q = qById['mutex-01']

function mockGemini(body, { ok = true, status = 200 } = {}) {
  const fn = vi.fn(async () => ({ ok, status, json: async () => body }))
  vi.stubGlobal('fetch', fn)
  return fn
}
const geminiText = text => ({ candidates: [{ content: { parts: [{ text }] } }] })

describe('IA (Gemini, chave do próprio usuário)', () => {
  beforeEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

  it('sem chave: hasAI é falso e as chamadas falham com mensagem clara', async () => {
    expect(hasAI()).toBe(false)
    expect(getAIConfig()).toEqual({ key: '', model: DEFAULT_MODEL })
    await expect(gradeAnswer(q, 'x')).rejects.toThrow(/chave de IA/)
  })

  it('guarda a chave só no localStorage, sem espaços; apagar a chave remove', () => {
    setAIConfig({ key: '  AIzaTESTE  ', model: '' })
    expect(localStorage.getItem('sdestudo_ai_key')).toBe('AIzaTESTE')
    expect(getAIConfig().model).toBe(DEFAULT_MODEL)
    setAIConfig({ key: '', model: 'outro-modelo' })
    expect(hasAI()).toBe(false)
    expect(getAIConfig().model).toBe('outro-modelo')
  })

  it('envia a chave no cabeçalho (não na URL) e pede JSON', async () => {
    setAIConfig({ key: 'AIzaTESTE', model: 'gemini-x' })
    const fetch = mockGemini(geminiText('{"ok": true}'))
    expect(await testKey()).toBe(true)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toContain('/models/gemini-x:generateContent')
    expect(url).not.toContain('AIzaTESTE')
    expect(init.headers['x-goog-api-key']).toBe('AIzaTESTE')
    expect(JSON.parse(init.body).generationConfig.responseMimeType).toBe('application/json')
  })

  it('gradeAnswer manda questão, rubrica e resposta, e limpa índices inválidos', async () => {
    setAIConfig({ key: 'k' })
    const fetch = mockGemini(geminiText(JSON.stringify({
      covered: [0, '2', 99, -1, 1.5], partial: [3, 'x'], errors: ['erro A'], feedback: 'Faltou X', score: 6, followup: 'E se?',
    })))
    const r = await gradeAnswer(q, 'MINHA RESPOSTA')
    expect(r).toEqual({ covered: [0, 2], partial: [3], errors: ['erro A'], feedback: 'Faltou X', score: 6, followup: 'E se?' })
    const prompt = JSON.parse(fetch.mock.calls[0][1].body).contents[0].parts[0].text
    expect(prompt).toContain('MINHA RESPOSTA')
    expect(prompt).toContain(q.prompt)
    q.rubric.forEach((item, i) => expect(prompt).toContain(`${i}. ${item}`))
  })

  it('gradeAnswer tolera campos faltando', async () => {
    setAIConfig({ key: 'k' })
    mockGemini(geminiText('{}'))
    expect(await gradeAnswer(q, 'r')).toEqual({ covered: [], partial: [], errors: [], feedback: '', score: 0, followup: '' })
  })

  it('erro 429 vira mensagem amigável de limite', async () => {
    setAIConfig({ key: 'k' })
    mockGemini({ error: { message: 'quota' } }, { ok: false, status: 429 })
    await expect(gradeAnswer(q, 'r')).rejects.toThrow(/limite de uso/)
  })

  it('outros erros HTTP repassam a mensagem da API', async () => {
    setAIConfig({ key: 'k' })
    mockGemini({ error: { message: 'API key not valid' } }, { ok: false, status: 400 })
    await expect(testKey()).rejects.toThrow('API key not valid')
  })

  it('resposta que não é JSON gera erro claro', async () => {
    setAIConfig({ key: 'k' })
    mockGemini(geminiText('isso não é json'))
    await expect(gradeAnswer(q, 'r')).rejects.toThrow(/formato estranho/)
  })

  it('reviewElaboration devolve o feedback em texto', async () => {
    setAIConfig({ key: 'k' })
    mockGemini(geminiText('{"feedback": "Quase lá"}'))
    expect(await reviewElaboration(q, 'E se?', 'resposta')).toBe('Quase lá')
  })
})

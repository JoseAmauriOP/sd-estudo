// Operações usadas pelas telas. Cada uma chama uma função do banco (supabase/schema.sql),
// passando o token da sessão; o banco identifica a pessoa e aplica as regras.
import { rpc } from './db'
import { nextReview } from './srs'

export const TOKEN_KEY = 'sdestudo_token'
export const SESSION_EVENT = 'sdestudo:sessao-expirada'

export const getToken = () => localStorage.getItem(TOKEN_KEY)

const MENSAGENS = {
  SESSAO_INVALIDA: 'Tua sessão expirou. Entra de novo com teu nome e PIN.',
  NOME_INVALIDO: 'O nome precisa ter entre 2 e 60 letras.',
  GRUPO_INVALIDO: 'Informa o código do grupo.',
  PIN_INVALIDO: 'O PIN tem que ter de 4 a 6 números.',
  PIN_INCORRETO: 'PIN errado.',
  BLOQUEADO: 'Muitas tentativas com PIN errado. Espera 15 minutos e tenta de novo.',
  QUESTAO_INVALIDA: 'Questão inválida.',
  RUBRICA_INVALIDA: 'Marcação da rubrica inválida.',
  SIMULADO_INVALIDO: 'Simulado não encontrado.',
  RESPOSTA_INVALIDA: 'A resposta está vazia ou longa demais.',
  REVISAO_INVALIDA: 'Data de revisão inválida. Confere o relógio do aparelho.',
  NAO_ENCONTRADO: 'Não encontrei isso. Recarrega a página.',
  PROPRIA_RESPOSTA: 'Tu não pode corrigir tua própria resposta.',
  RESPONDA_PRIMEIRO: 'Responde essa questão antes de corrigir a do colega.',
  JA_CORRIGIU: 'Tu já corrigiu essa resposta.',
  TEXTO_INVALIDO: 'O texto está vazio, curto ou longo demais.',
  TOPICO_INVALIDO: 'Tópico inválido.',
  DURACAO_INVALIDA: 'A duração tem que ser entre 10 e 180 minutos.',
  ITEM_INVALIDO: 'Bloco ou pergunta inválida.',
}

export class AppError extends Error {
  constructor(code, extra = {}) {
    let msg = MENSAGENS[code] || code
    if (code === 'PIN_INCORRETO' && extra.restantes != null)
      msg += ` Tu ainda tem ${extra.restantes} ${extra.restantes === 1 ? 'tentativa' : 'tentativas'} antes de bloquear por 15 minutos.`
    super(msg)
    this.code = code
    Object.assign(this, extra)
  }
}

function traduzir(e) {
  const code = String(e?.message || '').trim()
  return MENSAGENS[code] ? new AppError(code) : e
}

// Chamada autenticada: sessão inválida avisa o app para voltar ao login
async function call(fn, args = {}) {
  try {
    return await rpc(fn, { p_token: getToken(), ...args })
  } catch (e) {
    const err = traduzir(e)
    if (err.code === 'SESSAO_INVALIDA') {
      localStorage.removeItem(TOKEN_KEY)
      window.dispatchEvent(new CustomEvent(SESSION_EVENT))
    }
    throw err
  }
}

// ---------- sessão ----------
export async function entrar(name, groupCode, pin) {
  const r = await rpc('entrar', { p_nome: name, p_grupo: groupCode, p_pin: pin })
  if (!r?.ok) throw new AppError(r?.erro || 'ERRO', { restantes: r?.restantes, ate: r?.ate })
  localStorage.setItem(TOKEN_KEY, r.token)
  return { ...r.perfil, pinCriado: r.pin_criado }
}

// Perfil da sessão salva neste navegador, ou null se não houver sessão válida
export async function sessaoAtual() {
  if (!getToken()) return null
  try {
    return await rpc('minha_sessao', { p_token: getToken() })
  } catch (e) {
    if (traduzir(e).code === 'SESSAO_INVALIDA') { localStorage.removeItem(TOKEN_KEY); return null }
    throw e
  }
}

export async function sair() {
  const token = getToken()
  localStorage.removeItem(TOKEN_KEY)
  if (token) await rpc('sair', { p_token: token }).catch(() => {})
}

export async function trocarPin(atual, novo) {
  const r = await call('trocar_pin', { p_atual: atual, p_novo: novo })
  if (!r?.ok) throw new AppError(r?.erro || 'ERRO')
}

// ---------- respostas e revisões ----------
export function saveAttempt(data) {
  const review = data.self_rating && data.mode !== 'simulado' ? nextReview(data.self_rating) : null
  return call('salvar_resposta', { p_resposta: { ...data, review } })
}

export function rateSimuladoAttempt(attempt, rating, rubricHits) {
  return call('avaliar_simulado', {
    p_tentativa: attempt.id, p_avaliacao: rating, p_rubrica: rubricHits, p_revisao: nextReview(rating),
  })
}

export const myAttempts = () => call('minhas_respostas')
export const myReviews = () => call('minhas_revisoes')
export const resetProgress = () => call('zerar_progresso')

// ---------- aba Aprender ----------
export const meuAprender = () => call('meu_aprender')
export const marcarAprender = (item, valor) => call('marcar_aprender', { p_item: item, p_valor: valor ?? null })

// ---------- grupo ----------
export const groupMembers = () => call('membros_grupo')
export const crossReview = () => call('correcao_cruzada')
export const addPeerReview = (attemptId, rubricHits, comment) =>
  call('corrigir', { p_tentativa: attemptId, p_rubrica: rubricHits, p_comentario: comment })
export const groupGaps = () => call('lacunas_do_grupo')
export const whoCanHelp = () => call('quem_pode_ajudar')

// ---------- explicações (Feynman) ----------
export const listExplanations = () => call('explicacoes_do_grupo')
export const addExplanation = (topicId, content) => call('explicar', { p_topico: topicId, p_conteudo: content })
export const addExplanationQuestion = (explanationId, question) =>
  call('perguntar', { p_explicacao: explanationId, p_pergunta: question })
export const answerExplanationQuestion = (questionId, answer) =>
  call('responder_pergunta', { p_pergunta: questionId, p_resposta: answer })

// ---------- simulados ----------
export const listMocks = () => call('simulados_do_grupo')
export const createMock = (title, questionIds, durationMin) =>
  call('criar_simulado', { p_titulo: title, p_questoes: questionIds, p_minutos: durationMin })

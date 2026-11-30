// Testes ponta a ponta: sobem o site (build em modo "e2e", que usa banco local — nunca os dados reais)
// e simulam pessoas usando o app num navegador de verdade.
//
// Uso:  npm run test:e2e
// Primeira vez na tua máquina:  npx playwright install chromium
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const require = createRequire(import.meta.url)
let chromium
try { ({ chromium } = require('playwright')) } catch {
  console.error('Playwright não encontrado. Rode: npm install && npx playwright install chromium')
  process.exit(1)
}

const PORT = 4179
const BASE = `http://localhost:${PORT}/`
const SHOTS = 'tests/e2e/screenshots'
mkdirSync(SHOTS, { recursive: true })

// ---------- mini executor ----------
const tests = []
const test = (name, fn) => tests.push({ name, fn })
function assert(cond, msg) { if (!cond) throw new Error('Falhou: ' + msg) }

// ---------- servidor ----------
function startServer() {
  // Usa o mesmo runtime que roda este script (node ou bun) e evita npx, que no Windows é npx.cmd
  const proc = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' })
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('vite preview não subiu')), 20000)
    proc.stdout.on('data', d => { if (String(d).includes(String(PORT))) { clearTimeout(timer); resolve(proc) } })
    proc.on('exit', code => reject(new Error('vite preview saiu com código ' + code)))
  })
}

// ---------- helpers de uso ----------
let openPages = [] // páginas abertas pelo cenário atual (para checar erros e fotografar falhas)
async function newPage(browser, viewport = { width: 1280, height: 900 }) {
  const ctx = await browser.newContext({ viewport })
  const page = await ctx.newPage()
  page.errors = []
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) page.errors.push(m.text()) })
  page.on('pageerror', e => page.errors.push(String(e)))
  page.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) page.errors.push('request failed: ' + r.url()) })
  // Garante que o build de teste nunca fala com o Supabase real
  page.on('request', r => { if (r.url().includes('supabase.co')) page.errors.push('acessou o Supabase real: ' + r.url()) })
  openPages.push(page)
  await page.goto(BASE)
  return page
}
async function login(page, name, pin = '1234') {
  await page.getByLabel(/Como tu te chama/).fill(name)
  await page.getByLabel(/PIN/).fill(pin)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByText(`E aí, ${name}!`).waitFor()
}
async function logout(page) {
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Sair' }).click()
  await page.getByRole('button', { name: 'Entrar' }).waitFor()
}
async function answerCurrent(page, { text = 'Resposta escrita de cabeça, com mais de vinte caracteres.', hits = [0], rating = 'Acertei' } = {}) {
  await page.getByPlaceholder(/Tua resposta/).fill(text)
  await page.getByRole('button', { name: /Terminei, quero conferir/ }).click()
  for (const i of hits) await page.locator('.rubric input').nth(i).check()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: new RegExp('^' + rating) }).click()
}
const nav = (page, label) => page.locator('nav').getByRole('button', { name: label }).click()

// ---------- cenários ----------
test('primeiro acesso: login, guia e uma questão completa', async browser => {
  const page = await newPage(browser)
  await page.screenshot({ path: `${SHOTS}/01-login.png` })
  await login(page, 'Ana')
  assert(await page.getByText(/PIN criado!/).isVisible(), 'aviso de PIN criado')
  assert(await page.getByText(/Primeira vez por aqui/).isVisible(), 'dica do guia na primeira vez')
  await page.getByRole('link', { name: 'Como usar' }).click()
  await page.getByRole('heading', { name: 'Como usar o SD Estudo' }).waitFor()
  await page.screenshot({ path: `${SHOTS}/02-guia.png`, fullPage: true })
  await page.getByRole('button', { name: 'Bora treinar' }).click()
  await page.getByRole('button', { name: 'Só uma' }).click()
  await answerCurrent(page, { hits: [0, 1, 2, 3], rating: 'Acertei' })
  await page.getByText('Massa, mandou bem!').waitFor()
  await nav(page, 'Início')
  await page.getByText('questões que tu já treinou').waitFor()
  assert((await page.locator('.stat').nth(2).locator('b').textContent()).startsWith('1/'), 'contador de questões treinadas')
  await page.screenshot({ path: `${SHOTS}/03-inicio.png`, fullPage: true })
})

test('grupo: correção às cegas entre duas pessoas e privacidade da tabela', async browser => {
  const page = await newPage(browser)
  await login(page, 'Ana')
  await nav(page, 'Praticar')
  await page.getByRole('button', { name: '👥 Grupo' }).click()
  await page.getByLabel('Qual tópico?').selectOption('dead')
  await page.getByRole('button', { name: 'Só uma' }).click()
  const prompt = await page.locator('.prompt').textContent()
  await answerCurrent(page, { text: 'Resposta da Ana sobre deadlock, bem completa.', hits: [0], rating: 'Parcial' })
  await logout(page)

  await login(page, 'Bia')
  await nav(page, 'Grupo')
  await page.getByText('Trancadas: responde primeiro (1)').waitFor()
  assert(!(await page.getByText('Resposta da Ana sobre deadlock').count()), 'resposta da Ana escondida antes da Bia responder')
  await page.locator('.list-item', { hasText: '🔒' }).getByRole('button', { name: 'Responder' }).click()
  assert((await page.locator('.prompt').textContent()) === prompt, 'abre a mesma questão da Ana')
  await answerCurrent(page, { text: 'Resposta da Bia sobre deadlock, escrita antes de ver.', hits: [], rating: 'Errei' })
  await page.getByText('Pra tu corrigir (1)').waitFor()
  await page.getByRole('button', { name: 'Corrigir', exact: true }).click()
  await page.getByText('Resposta da Ana sobre deadlock').waitFor()
  await page.locator('.rubric input').nth(1).check()
  await page.getByLabel(/Comentário/).fill('Faltou falar da espera circular')
  await page.getByRole('button', { name: 'Mandar correção' }).click()
  await page.getByText('Pra tu corrigir (0)').waitFor()

  await page.getByRole('button', { name: 'Onde a galera erra' }).click()
  await page.getByText('Quem pode ajudar em quê').waitFor()
  const deadRow = page.locator('tr', { hasText: 'Deadlock' })
  const cells = await deadRow.locator('td').allTextContents()
  assert(cells[1] === '—', `nota de 50% da Ana deve ficar escondida (veio "${cells[1]}")`)
  assert(cells[2] === '0%', `a Bia vê a própria nota (veio "${cells[2]}")`)
  await page.screenshot({ path: `${SHOTS}/04-lacunas.png`, fullPage: true })
  await logout(page)

  await login(page, 'Ana')
  await nav(page, 'Grupo')
  await page.locator('.list-block summary').first().click()
  await page.getByText(/Faltou falar da espera circular/).waitFor()
})

test('explicar pra galera e simulado', async browser => {
  const page = await newPage(browser)
  await login(page, 'Ana')
  await nav(page, 'Grupo')
  await page.getByRole('button', { name: 'Explicar pra galera' }).click()
  await page.getByPlaceholder(/Explica com tuas palavras/).fill('Deadlock precisa de quatro condições ao mesmo tempo: exclusão mútua, posse e espera, sem preempção e espera circular.')
  await page.getByRole('button', { name: 'Publicar pro grupo' }).click()
  await page.getByText(/Explicação de/).waitFor()

  await page.getByRole('button', { name: 'Simulado' }).click()
  await page.getByLabel('Nº de questões').fill('2')
  await page.getByRole('button', { name: 'Criar' }).click()
  await page.getByRole('button', { name: 'Fazer' }).click()
  await page.getByRole('button', { name: 'Começar agora' }).click()
  await page.getByText(/restantes/).waitFor()
  const boxes = page.locator('textarea')
  assert((await boxes.count()) === 2, 'simulado com 2 questões')
  await boxes.nth(0).fill('Resposta do simulado 1')
  await boxes.nth(1).fill('Resposta do simulado 2')
  await page.getByRole('button', { name: 'Entregar a prova' }).click()
  await page.getByText(/— correção/).waitFor()
  await page.getByRole('button', { name: 'Acertei' }).first().click()
  await page.getByText('Tu marcou:').first().waitFor()
})

test('zerar progresso pede confirmação e apaga só o que é da pessoa', async browser => {
  const page = await newPage(browser)
  await login(page, 'Caio')
  await nav(page, 'Praticar')
  await page.getByRole('button', { name: 'Só uma' }).click()
  await answerCurrent(page, { rating: 'Errei' })
  await nav(page, 'Ajustes')
  await page.getByRole('button', { name: 'Zerar meu progresso' }).click()
  assert(await page.getByRole('button', { name: 'Sim, apagar tudo' }).isDisabled(), 'botão bloqueado antes de digitar')
  await page.getByLabel('Confirmação').fill('ZERAR')
  await page.getByRole('button', { name: 'Sim, apagar tudo' }).click()
  await page.getByText(/progresso foi zerado/).waitFor()
  await nav(page, 'Início')
  await page.getByText(/aparecem aqui depois da tua primeira questão/).waitFor()
  assert(!(await page.locator('.stat').count()), 'contadores somem quando o progresso é zerado')
})

test('PIN: errado não entra, certo entra, e o progresso volta noutra sessão', async browser => {
  const page = await newPage(browser)
  await login(page, 'Eva', '4321')
  await nav(page, 'Praticar')
  await page.getByRole('button', { name: 'Só uma' }).click()
  await answerCurrent(page, { rating: 'Acertei' })
  await logout(page)
  await page.getByLabel(/PIN/).fill('1111')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByText(/PIN errado\. Tu ainda tem 4 tentativas/).waitFor()
  assert((await page.getByLabel(/Como tu te chama/).inputValue()) === 'Eva', 'nome continua preenchido')
  await login(page, 'eva', '4321') // maiúscula diferente cai na mesma conta
  assert((await page.locator('.stat').nth(2).locator('b').textContent()).startsWith('1/'), 'progresso preservado')
})

test('celular: navegação cabe na tela e o ciclo funciona', async browser => {
  const page = await newPage(browser, { width: 375, height: 812 })
  await login(page, 'Davi')
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert(overflow <= 0, `sem rolagem horizontal (sobrou ${overflow}px)`)
  const navBox = await page.locator('nav').boundingBox()
  assert(navBox.y + navBox.height >= 812 - 1 && navBox.height < 90, `navegação é uma barra baixa no rodapé (${Math.round(navBox.height)}px)`)
  for (const label of ['Início', 'Aprender', 'Praticar', 'Mais'])
    assert(await page.locator('nav').getByRole('button', { name: label }).isVisible(), `aba ${label} visível na barra`)
  await page.locator('nav').getByRole('button', { name: 'Mais' }).click()
  for (const label of ['Estudar', 'Grupo', 'Como usar', 'Ajustes'])
    assert(await page.locator('nav').getByRole('button', { name: label }).isVisible(), `aba ${label} visível no Mais`)
  await page.locator('nav').getByRole('button', { name: 'Fechar' }).click()
  await nav(page, 'Praticar')
  await page.getByRole('button', { name: 'Só uma' }).click()
  await answerCurrent(page, { rating: 'Parcial' })
  await page.getByText('Sessão concluída!').waitFor()
  await page.screenshot({ path: `${SHOTS}/05-celular.png`, fullPage: true })
})

test('aprender: checagem libera o bloco e o progresso volta noutra sessão', async browser => {
  const page = await newPage(browser)
  await login(page, 'Iris')
  await nav(page, 'Aprender')
  await page.getByRole('button', { name: /Programação MPI/ }).click()
  const slide = page.getByRole('img', { name: /Slide, página 1/ })
  await slide.waitFor()
  await page.waitForFunction(() => document.querySelector('.slides img')?.complete)
  assert(await slide.evaluate(i => i.naturalWidth > 0), 'imagem do slide carregou')
  await page.getByRole('button', { name: 'Pular bloco' }).waitFor()
  for (const card of await page.locator('.check').all()) {
    if (await card.locator('.opcoes').count()) await card.locator('.opcoes button').first().click()
    else { await card.getByRole('button', { name: 'Ver resposta' }).click(); await card.getByRole('button', { name: 'Acertei' }).click() }
  }
  await page.locator('.opcoes button.certa').first().waitFor()
  await page.getByRole('button', { name: 'Entendi este bloco · próximo' }).click()
  await page.getByText(/bloco 2 de/).waitFor()
  await page.screenshot({ path: `${SHOTS}/06-aprender.png`, fullPage: true })
  await page.getByRole('button', { name: '← Roteiro' }).click()
  await page.getByText(/^1\/\d+ blocos entendidos/).waitFor()
  await logout(page)
  await login(page, 'Iris')
  await nav(page, 'Aprender')
  await page.getByText(/^1\/\d+ blocos entendidos/).waitFor()
})

// ---------- execução ----------
const server = await startServer()
const browser = await chromium.launch()
let failed = 0
try {
  for (const t of tests) {
    const started = Date.now()
    openPages = []
    try {
      await t.fn(browser)
      const errors = openPages.flatMap(p => p.errors)
      if (errors.length) throw new Error('Erros no console:\n  ' + errors.join('\n  '))
      console.log(`  ✓ ${t.name} (${Date.now() - started} ms)`)
    } catch (e) {
      failed++
      console.log(`  ✗ ${t.name}\n    ${e.message.split('\n').join('\n    ')}`)
      const last = openPages.at(-1)
      if (last) await last.screenshot({ path: `${SHOTS}/FALHA-${tests.indexOf(t) + 1}.png`, fullPage: true }).catch(() => {})
    } finally {
      for (const p of openPages) await p.context().close().catch(() => {})
    }
  }
} finally {
  await browser.close()
  server.kill()
}
console.log(`\n${tests.length - failed} de ${tests.length} cenários passaram`)
process.exit(failed ? 1 : 0)

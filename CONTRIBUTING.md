# Guia de contribuição

Obrigado pelo interesse em contribuir com o SD Estudo. Este documento descreve como reportar problemas, propor questões e enviar alterações de código.

## Sumário

1. [Reportar problemas e sugerir melhorias](#1-reportar-problemas-e-sugerir-melhorias)
2. [Contribuir com questões](#2-contribuir-com-questões)
3. [Contribuir com código](#3-contribuir-com-código)
4. [Padrões do projeto](#4-padrões-do-projeto)
5. [Estrutura do repositório](#5-estrutura-do-repositório)

---

## 1. Reportar problemas e sugerir melhorias

Não é necessário saber programar. Acesse **Issues → New issue** e selecione o modelo adequado:

| Modelo | Quando usar |
|---|---|
| **Problema no app** | Falhas, travamentos, mensagens de erro ou comportamento inesperado. |
| **Erro numa questão** | Resposta-modelo tecnicamente incorreta, rubrica incompleta ou enunciado ambíguo. |
| **Sugerir questão** | Proposta de questão nova, a ser incorporada por um mantenedor. |

Erros de conteúdo têm prioridade: uma resposta-modelo incorreta compromete o estudo de todos os usuários. Sempre que possível, indique a fonte (slide ou capítulo da bibliografia).

---

## 2. Contribuir com questões

As questões ficam em `src/data/questions.json`, no formato:

```json
{
  "id": "dead-05",
  "topic": "dead",
  "source": "slides",
  "prompt": "Enunciado da questão, no formato em que seria cobrado na prova.",
  "model_answer": "Resposta completa, que corresponderia à nota máxima.",
  "rubric": [
    "Critério obrigatório 1",
    "Critério obrigatório 2",
    "Critério obrigatório 3"
  ],
  "elaboration": "Pergunta de aprofundamento sobre um trade-off ou cenário de falha?",
  "difficulty": 3
}
```

| Campo | Regra |
|---|---|
| `id` | Formato `<tópico>-NN`, usando o próximo número disponível no tópico. **Um `id` existente nunca deve ser alterado nem reutilizado**, pois o histórico de respostas dos usuários referencia esse valor. |
| `topic` | Um dos identificadores definidos em `topics` no início do arquivo (`fund`, `com`, `par`, `alg`, `mutex`, `dead`, `tempo`, `trans`, `cloud`, `iot`). |
| `source` | `slides` quando o conteúdo consta no material do professor; `bibliografia` quando foi extraído de Coulouris ou Tanenbaum. |
| `prompt` | Questão discursiva. Priorize comparações, justificativas e análise de trade-offs. |
| `model_answer` | Resposta completa e tecnicamente precisa. |
| `rubric` | De 3 a 8 critérios **verificáveis**, ou seja, que permitam decidir objetivamente se estão presentes numa resposta. |
| `elaboration` | Pergunta de aprofundamento que explore um trade-off ou um caso de falha. |
| `difficulty` | Inteiro de 1 (básico) a 4 (avançado). |

O teste `tests/unit/bank.test.js` valida automaticamente esses requisitos. Execute `npm test` antes de enviar a alteração.

---

## 3. Contribuir com código

### Pré-requisitos

- [Node.js 22](https://nodejs.org)
- Git

### Configuração do ambiente

```bash
git clone https://github.com/JoseAmauriOP/sd-estudo.git
cd sd-estudo
npm install
npm run dev        # servidor local em http://localhost:5173
```

Contribuidores sem permissão de escrita devem criar um **fork** do repositório e clonar o próprio fork.

### Fluxo de trabalho

1. Abra uma issue para a tarefa, ou escolha uma existente, e atribua-se a ela. Sem permissão de escrita, comente na issue que vai assumir. A issue atribuída mostra a todos o que já está em andamento e evita trabalho em dobro.
2. Crie uma branch a partir da `main` atualizada, com o número da issue no nome:
   ```bash
   git checkout -b 31-questoes-deadlock
   ```
3. Implemente as alterações.
4. Execute as verificações:
   ```bash
   npm run lint
   npm test
   ```
5. Faça o commit e envie a branch:
   ```bash
   git add .
   git commit -m "Adiciona três questões sobre detecção de deadlock"
   git push -u origin 31-questoes-deadlock
   ```
6. Abra um **Pull Request** para a branch `main`, como rascunho enquanto estiver em andamento, com `Closes #31` na descrição, e preencha o checklist do modelo.
7. A integração contínua executa lint, testes, build e testes ponta a ponta. A Vercel publica uma prévia do site com as alterações. O merge ocorre após todas as verificações passarem e a revisão ser aprovada. Depois do merge, a branch é apagada.

A branch `main` é protegida: alterações entram somente por Pull Request, pois tudo o que é integrado nela é publicado imediatamente no site em produção.

### Testes

| Comando | Escopo |
|---|---|
| `npm test` | Testes de unidade, integração e componentes (Vitest + Testing Library). |
| `npm run test:e2e` | Testes ponta a ponta em navegador real (Playwright). Requer, uma única vez: `npx playwright install chromium`. |
| `npm run test:all` | Lint e todas as suítes acima. |

Os testes nunca acessam o banco de produção. Eles executam o próprio `supabase/schema.sql` num **Postgres real em WebAssembly** ([PGlite](https://pglite.dev)), chamando as funções com o papel `anon`, exatamente como a chave pública do Supabase. Assim, regras de segurança, restrições e privacidade são verificadas no mesmo SQL que vai para produção. O build `e2e` usa o mesmo mecanismo dentro do navegador.

---

## 4. Padrões do projeto

- **Linguagem da interface:** os textos exibidos no app usam tom informal, tratando o usuário por "tu" (ex.: "Bora revisar", "Tu acertou"). Um teste automatizado impede o uso de "você" nos componentes. Documentação e mensagens de commit seguem linguagem formal.
- **Segredos:** nunca inclua no código a chave `service_role`/secret do Supabase ou chaves de API de IA. A chave publicável do Supabase em `src/lib/config.js` é pública por natureza.
- **Banco de dados:** o app não acessa tabelas diretamente. Toda leitura e escrita passa por funções (RPC) em `supabase/schema.sql`, que validam a sessão e aplicam as regras de acesso. Novas operações devem ser criadas como funções `security definer`, com `grant execute` explícito para `anon`, e cobertas em `tests/integration/seguranca.test.js`. O arquivo deve continuar idempotente (pode ser executado novamente sobre o banco existente). Informe no Pull Request, pois a migração precisa ser aplicada manualmente no Supabase por um mantenedor.
- **Correção de bugs:** todo bug corrigido deve vir acompanhado de um teste que falharia sem a correção.
- **Privacidade:** o desempenho individual de um usuário só é enviado a outros quando igual ou superior a 60%, regra aplicada no servidor (`quem_pode_ajudar` em `supabase/schema.sql`). Respostas no modo solo nunca saem do servidor para outra pessoa, e a resposta de um colega só é enviada a quem já respondeu a mesma questão.
- **Commits:** mensagens no imperativo, descrevendo o que a alteração faz (ex.: "Corrige filtro vazio na consulta de correções").

---

## 5. Estrutura do repositório

| Caminho | Conteúdo |
|---|---|
| `src/pages/` | Telas da aplicação |
| `src/components/QuestionCycle.jsx` | Ciclo de prática de uma questão |
| `src/lib/api.js` | Regras de negócio |
| `src/lib/db.js` | Chamada das funções do banco (Supabase em produção; PGlite em testes) |
| `src/lib/devdb.js` | Postgres em WebAssembly usado nos testes e no build `e2e` |
| `src/lib/srs.js` | Repetição espaçada |
| `src/lib/ai.js` | Integração opcional com IA |
| `src/lib/config.js` | Configurações públicas (Supabase, links do repositório) |
| `src/data/questions.json` | Banco de questões |
| `supabase/schema.sql` | Schema, funções e permissões do banco |
| `supabase/admin.sql` | Comandos de administração (liberar PIN, desbloquear conta) |
| `tests/` | Testes automatizados (ver `README.md`) |
| `.github/` | Integração contínua e modelos de issue e Pull Request |

Dúvidas podem ser registradas como issue.

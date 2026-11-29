# SD Estudo

Aplicação web de estudo colaborativo para a disciplina de Sistemas Distribuídos (UFC – Campus Itapajé, IT0046), voltada a provas com questões discursivas.

**Acesse:** https://sd-estudo.vercel.app

## Funcionalidades

- **Estudar:** leitura das respostas-modelo e rubricas, organizadas por tópico.
- **Praticar:** ciclo baseado em evidências de aprendizagem: resposta de memória (recuperação ativa) → autoavaliação pela rubrica, com correção opcional por IA (feedback formativo) → pergunta de aprofundamento (interrogação elaborativa) → agendamento da revisão (repetição espaçada de 1, 2 ou 4 dias, limitada à véspera da prova). Modos individual e em grupo.
- **Grupo:** correção cruzada às cegas, painel anônimo das lacunas mais frequentes, explicações entre pares (técnica de Feynman) e simulados cronometrados.
- **Acesso:** nome, código do grupo e PIN de 4 a 6 dígitos (armazenado com bcrypt; bloqueio de 15 minutos após 5 tentativas erradas).
- **Privacidade:** respostas individuais são privadas; a resposta de um colega só é liberada a quem respondeu a mesma questão; o desempenho individual só é exibido a outros membros quando igual ou superior a 60%. Essas regras são aplicadas no banco.
- **IA opcional:** cada usuário pode informar sua própria chave da API do Google Gemini, armazenada apenas no navegador.

## Arquitetura

| Camada | Tecnologia |
|---|---|
| Front-end | React + Vite (SPA) |
| Dados | Supabase (Postgres). A chave publicável não tem acesso às tabelas: o navegador só executa funções RPC (`security definer`) que validam a sessão e aplicam as regras de acesso |
| Hospedagem | Vercel, com deploy automático a cada push na `main` e prévias por Pull Request |
| Testes | Vitest, Testing Library, Playwright e GitHub Actions |

## Execução local

```bash
npm install
npm run dev
```

A URL e a chave publicável do Supabase estão em `src/lib/config.js` e podem ser sobrescritas pelas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. A chave publicável é exposta ao navegador por definição; a chave `service_role`/secret nunca deve ser incluída no repositório.

## Testes

| Comando | Escopo |
|---|---|
| `npm test` | Unidade, integração e componentes (Vitest + Testing Library) |
| `npm run test:e2e` | Ponta a ponta em navegador real (Playwright): autenticação, ciclo de questão, correção cruzada entre dois usuários, privacidade, explicações, simulado, redefinição de progresso e layout móvel |
| `npm run test:all` | Lint e todas as suítes acima |

Antes da primeira execução de `test:e2e`: `npx playwright install chromium` (baixa o navegador usado nos testes).

Organização:

- `tests/unit/`: regras puras (repetição espaçada, integração com IA via `fetch` simulado) e validação do banco de questões.
- `tests/integration/`: o `supabase/schema.sql` executado num Postgres real em WebAssembly (PGlite), com chamadas feitas pelo papel `anon`. Cobre bloqueio do acesso direto às tabelas, PIN e bloqueio por tentativas, sessões, isolamento entre pessoas e grupos, correção às cegas, privacidade, validação de entrada e migração idempotente.
- `tests/components/`: telas exercitadas como pelo usuário (cliques, digitação e conteúdo exibido), sobre o mesmo Postgres.
- `tests/e2e/`: aplicação compilada em modo `e2e`, que roda o mesmo Postgres dentro do navegador e nunca acessa dados de produção. Capturas de tela são salvas em `tests/e2e/screenshots/`.

O GitHub Actions (`.github/workflows/testes.yml`) executa todas as verificações a cada Pull Request e a cada push na `main`.

## Banco de dados

Execute `supabase/schema.sql` no SQL Editor do Supabase. O script é idempotente: cria ou atualiza tabelas, funções e permissões, e pode ser executado novamente sobre um banco existente sem perda de dados. Comandos de administração (liberar PIN esquecido, desbloquear conta) estão em `supabase/admin.sql`.

## Contribuição

Contribuições são bem-vindas: questões novas, correções de conteúdo, relatos de problemas e melhorias no código. Consulte o [guia de contribuição](CONTRIBUTING.md). Relatos de problemas e sugestões de questões não exigem conhecimento de programação: basta abrir uma [issue](https://github.com/JoseAmauriOP/sd-estudo/issues/new/choose).

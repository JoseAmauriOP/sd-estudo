# SD Estudo

Aplicação web de estudo colaborativo para a disciplina de Sistemas Distribuídos (UFC – Campus Itapajé, IT0046), voltada a provas com questões discursivas.

**Acesse:** https://sd-estudo.vercel.app

## Funcionalidades

- **Estudar:** leitura das respostas-modelo e rubricas, organizadas por tópico.
- **Praticar:** ciclo baseado em evidências de aprendizagem: resposta de memória (recuperação ativa) → autoavaliação pela rubrica, com correção opcional por IA (feedback formativo) → pergunta de aprofundamento (interrogação elaborativa) → agendamento da revisão (repetição espaçada de 1, 2 ou 4 dias, limitada à véspera da prova). Modos individual e em grupo.
- **Grupo:** correção cruzada às cegas, painel anônimo das lacunas mais frequentes, explicações entre pares (técnica de Feynman) e simulados cronometrados.
- **Privacidade:** o desempenho individual só é exibido a outros membros quando igual ou superior a 60%.
- **IA opcional:** cada usuário pode informar sua própria chave da API do Google Gemini, armazenada apenas no navegador.

## Arquitetura

| Camada | Tecnologia |
|---|---|
| Front-end | React + Vite (SPA) |
| Dados | Supabase (Postgres), acessado diretamente do navegador com a chave publicável e políticas RLS |
| Hospedagem | Vercel, com deploy automático a cada push na `main` e prévias por Pull Request |
| Testes | Vitest, Testing Library, Playwright e GitHub Actions |

Sem Supabase configurado, a aplicação opera em modo local (`localStorage`).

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

Antes da primeira execução de `test:e2e`: `npm i --no-save playwright && npx playwright install chromium`.

Organização:

- `tests/unit/`: regras puras (repetição espaçada, privacidade, integração com IA via `fetch` simulado), validação do banco de questões e verificação de consistência entre o schema SQL e o simulador do Supabase.
- `tests/integration/`: camada de dados e regras de negócio executadas contra dois back-ends: o local e um Supabase simulado em memória que aplica as restrições do Postgres (tipos, chaves estrangeiras, unicidade, `CHECK` e cascatas). Esse simulador reproduziu os defeitos do filtro `"__vazio__"` e da chave estrangeira `attempts_user_id_fkey`, ambos cobertos por testes de regressão.
- `tests/components/`: telas exercitadas como pelo usuário (cliques, digitação e conteúdo exibido).
- `tests/e2e/`: aplicação compilada em modo `e2e`, que utiliza exclusivamente armazenamento local e nunca acessa dados de produção. Capturas de tela são salvas em `tests/e2e/screenshots/`.

O GitHub Actions (`.github/workflows/testes.yml`) executa todas as verificações a cada push e Pull Request.

## Banco de dados

Execute `supabase/schema.sql` uma vez no SQL Editor do Supabase. O script cria as tabelas, as políticas de acesso e as permissões necessárias.

## Contribuição

Contribuições são bem-vindas: questões novas, correções de conteúdo, relatos de problemas e melhorias no código. Consulte o [guia de contribuição](CONTRIBUTING.md). Relatos de problemas e sugestões de questões não exigem conhecimento de programação: basta abrir uma [issue](https://github.com/JoseAmauriOP/sd-estudo/issues/new/choose).

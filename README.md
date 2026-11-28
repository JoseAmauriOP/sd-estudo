# SD Estudo

App de estudo para a P2 de Sistemas Distribuídos (UFC Itapajé, IT0046) — questões abertas com rubrica, repetição espaçada e mecânicas de grupo.

## Como funciona

- **Estudar**: leitura das respostas-modelo e rubricas por tópico (sem quiz).
- **Praticar**: responder de memória → conferir pela rubrica (+ IA opcional) → pergunta de aprofundamento → avaliar (errei/parcial/acertei), o que agenda a próxima revisão (1, 2 ou 4 dias, nunca depois de 06/12).
- **Grupo**: correção cruzada às cegas, painel de lacunas, explicações no estilo Feynman e simulados cronometrados.
- **IA (opcional)**: cada pessoa pode colocar a própria chave do Google Gemini em Config. A chave fica só no navegador dela.

## Stack

React (Vite) · Supabase (Postgres) · Vercel. Sem Supabase configurado, o app funciona em modo local (localStorage).

## Rodar localmente

```bash
npm install
npm run dev
```

A URL e a chave publishable do Supabase estão em `src/lib/db.js` (podem ser sobrescritas pelas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`). A chave publishable é pública por definição (vai para o navegador de qualquer forma). Nunca coloque a chave `service_role`/secret aqui.

## Testes

| Comando | O que roda |
|---|---|
| `npm test` | Unidade, integração e componentes (Vitest + Testing Library, ~170 testes, poucos segundos) |
| `npm run test:e2e` | Ponta a ponta num navegador de verdade (Playwright): login, ciclo de questão, correção às cegas entre duas pessoas, privacidade, Feynman, simulado, zerar progresso e celular |
| `npm run test:all` | Lint + tudo acima |

Antes do primeiro `test:e2e` na tua máquina: `npm i --no-save playwright && npx playwright install chromium`.

Como os testes estão organizados:

- `tests/unit/`: regras puras (repetição espaçada, privacidade, IA com `fetch` simulado), **validação do banco de questões** (toda questão nova passa por ela) e **sincronia entre o schema SQL e o Supabase falso**.
- `tests/integration/`: a camada de dados e as regras de negócio rodando contra **dois back-ends**: o local e um **Supabase falso em memória que aplica as regras do Postgres** (uuid, chave estrangeira, UNIQUE, CHECK, cascata). Foi ele que reproduziu os bugs do `"__vazio__"` e do `attempts_user_id_fkey`; os dois têm teste de regressão.
- `tests/components/`: as telas como a pessoa usa (clicar, digitar, conferir o que aparece).
- `tests/e2e/`: o site compilado em modo `e2e` (sempre banco local, **nunca** toca nos dados reais) num Chromium. Prints ficam em `tests/e2e/screenshots/`.

O GitHub Actions (`.github/workflows/testes.yml`) roda tudo a cada push.

## Banco de dados

Rode `supabase/schema.sql` uma vez no SQL Editor do Supabase.

## Adicionar questões

Edite `src/data/questions.json`. Cada questão tem: `id` único, `topic` (id de um tópico), `source` (`slides` ou `bibliografia`), `prompt`, `model_answer`, `rubric` (lista de pontos obrigatórios), `elaboration` (pergunta de aprofundamento) e `difficulty` (1 a 4). Nunca reutilize ou renomeie um `id` existente, porque o histórico de respostas aponta para ele.

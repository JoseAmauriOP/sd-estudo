# AGENTS.md

Instruções para agentes de IA. Regras completas, escritas para pessoas: [CONTRIBUTING.md](CONTRIBUTING.md).

## Antes de começar

Três pessoas trabalham aqui ao mesmo tempo, cada uma com seu agente. A issue atribuída é a **reserva** do trabalho: é por ela que os outros agentes sabem o que já está em andamento.

1. Veja o que já está reservado:
   ```bash
   git fetch origin --prune
   gh issue list --json number,title,assignees
   gh pr list --json number,title,headRefName,isDraft,author
   ```
2. Ache a issue da tarefa ou abra uma com `gh issue create`. Se ela já tem alguém atribuído, ou um PR aberto cobre o mesmo assunto, pare e pergunte à pessoa que pediu a tarefa.
3. Reserve: `gh issue edit <n> --add-assignee @me`.
4. Crie a branch a partir da `main` atual, com o número da issue: `git switch --no-track -c <n>-<assunto> origin/main` (ex.: `31-favoritar-questoes`).
5. No primeiro push (`git push -u origin HEAD`), abra o PR como rascunho, com `Closes #<n>` na descrição: `gh pr create --draft`. Branch sem PR aberto há mais de um dia conta como abandonada.

No início de cada sessão e antes de cada push, atualize a branch: `git fetch origin && git merge origin/main`. Se desistir, comente na issue, tire a reserva (`gh issue edit <n> --remove-assignee @me`), feche o PR e apague a branch. Depois do merge, apague a branch remota e a local.

## Antes de dar por concluído

- `npm run lint` e `npm test` passam.
- Mudança em tela ou fluxo: `npm run test:e2e` também passa (preparação na seção Testes do README).
- Todo teste novo foi visto **vermelho** antes de passar: quebre o código que ele cobre (desfaça a correção, apague a linha), execute, confirme a falha e restaure. Diga no PR o que foi quebrado.
- Commits, documentação e Pull Request em português formal (só a interface trata por "tu"). Commit no imperativo, dizendo o que a alteração faz ("Corrige filtro vazio na consulta de correções"). O PR segue o modelo em `.github/pull_request_template.md`.

## Testes

Os testes executam o próprio `supabase/schema.sql` num Postgres de verdade (PGlite), chamando as funções com o papel `anon`, como a chave pública do Supabase. Cada teste afirma algo que a pessoa usando o app, ou o contrato do banco, perceberia.

Teste cada comportamento uma vez, na camada mais baixa que o exercita:

| Comportamento | Onde |
|---|---|
| Regra pura (datas, validação do conteúdo) | `tests/unit/` |
| Regra do banco (acesso, privacidade, validação) | `tests/integration/`, chamando as funções RPC |
| Tela | `tests/components/`, com Testing Library sobre o banco real; `people()` e `as()` em `tests/support/render.jsx` criam e alternam pessoas |
| Só existe no navegador (layout no celular, dados que voltam depois de sair e entrar) | `tests/e2e/run.mjs`, executor próprio: `test(nome, fn)` |

- Dublê só para o que está fora do repositório: a API do Gemini (`vi.stubGlobal('fetch', ...)`), o relógio (`vi.setSystemTime`; em teste de tela ou de banco, com `vi.useFakeTimers({ toFake: ['Date'] })`, porque fingir todos os timers trava `findBy`, `waitFor` e o userEvent) e falhas de rede (`vi.spyOn(api, 'resetProgress').mockRejectedValueOnce(...)`, como em `tests/components/Settings.test.jsx`). Fora isso, `src/lib/api.js` e `src/lib/db.js` rodam de verdade.
- A data da prova é fixa (`src/lib/srs.js`) e o deck do dia depende da data: teste que envolve data fixa o relógio.
- Capturas de tela para o PR: `npm run test:e2e` salva as telas principais em `tests/e2e/screenshots/`.

## Banco (`supabase/schema.sql`)

- O arquivo é idempotente: é executado de novo, inteiro, sobre o banco de produção. Use `create ... if not exists`, `create or replace` e `add column if not exists`.
- Função nova da API fica antes da seção "Permissões" e segue o padrão das existentes: `security definer`, `set search_path`, `sd_privado.usuario(p_token)` antes de qualquer outra coisa e uma linha na lista de `grant execute`. Funções auxiliares ficam no schema `sd_privado`.
- Tabela nova também entra no bloqueio de tabelas (`array[...]` em "Bloqueio do acesso direto às tabelas") e em `TABELAS` (`src/lib/devdb.js`).
- Um mantenedor aplica a migração à mão no Supabase **antes** do merge, porque a Vercel publica o front assim que a `main` muda. Abra a descrição do PR com `## ⚠️ Migração do banco: aplicar ANTES do merge` e diga o que muda no banco.
- A chave publicável em `src/lib/config.js` é a única que vai no código. Chave `service_role` e chaves de IA ficam fora do repositório.

## Conteúdo (questões e aba Aprender)

- Fonte: slides da disciplina (os PDFs ficam com a pessoa, fora do repositório) ou Coulouris/Tanenbaum. Sem a fonte em mãos, peça antes de escrever.
- O que vai além do slide é marcado no próprio texto: "Complemento (os slides não detalham): …".
- `id` de questão e de bloco é permanente: o progresso das pessoas aponta para ele.
- Questões (`src/data/questions.json`): formato na seção 2 do CONTRIBUTING.md, validado por `tests/unit/bank.test.js`. Decks da aba Aprender (`src/data/aprender/`): formato validado por `tests/unit/aprender.test.js`.

## Interface

Os textos tratam a pessoa por "tu" ("Tu acertou", "Bora revisar"). Testes barram "você" nos arquivos `.jsx` e nos decks da aba Aprender.

## CI

O job `testes` (`.github/workflows/testes.yml`) é o check obrigatório da `main`, que também exige a branch atualizada com a `main` e uma aprovação. Mantenha o nome do job.

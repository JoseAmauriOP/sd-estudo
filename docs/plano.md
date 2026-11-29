# Especificação e plano de implementação

Este documento reúne as melhorias propostas nas issues #1 a #5 e define a ordem de implementação. Cada etapa corresponde a um Pull Request independente.

## Contexto

O app treina a escrita de respostas discursivas (recuperação ativa e repetição espaçada), mas pressupõe que o aluno já compreendeu o conteúdo. A aba Estudar exibe as respostas-modelo, o que favorece a memorização em vez da compreensão. Além disso, o banco cobre os slides de forma desigual (#2) e quase todas as questões seguem o formato "explique e compare" (#3).

## Especificação 1: aba "Aprender" (#1, #4, #5)

Estudo guiado slide a slide, anterior à prática.

**Conteúdo.** Um arquivo por deck de slides em `src/data/aprender/<deck>.json`, carregado sob demanda (fora do bundle principal). O índice `src/data/aprender/decks.json` define a ordem dos decks, que corresponde ao roteiro sugerido até a prova, e o dia recomendado de cada um. Cada deck é dividido em blocos:

| Campo | Regra |
|---|---|
| `id` | `<deck>-NN`, único e estável (o progresso do aluno referencia esse valor) |
| `title` | Título curto do bloco |
| `pages` | Intervalo `[início, fim]` de páginas do PDF; os blocos cobrem o deck inteiro, sem lacunas nem sobreposição |
| `explain`, `example`, `trap` | Explicação do zero, exemplo resolvido e pegadinha de prova |
| `check` | 2 a 4 perguntas de checagem: múltipla escolha (`mc`, com justificativa) ou aberta (`open`, com resposta-modelo) |

Cada deck termina com 4 a 8 questões discursivas no estilo da prova (`final`).

**Interface.**
- Tela inicial da aba: lista de decks na ordem do roteiro, com dia sugerido e progresso (blocos entendidos / total).
- Tela do bloco: referência às páginas do slide (#4), explicação, exemplo, pegadinha, checagem e botão "Entendi este bloco".
- Prévia do slide: quando as imagens das páginas estiverem publicadas em `public/slides/<deck>/NNN.jpg`, a tela exibe a página ao lado da explicação, com navegação entre as páginas do bloco. Sem as imagens, exibe apenas a referência textual.
- Revisar: lista das perguntas de checagem marcadas como "errei" ou "parcial".

**Persistência.** Progresso salvo apenas no navegador (`localStorage`), sem alteração no schema do Supabase. Ao contrário do desempenho nas questões, esse progresso não é compartilhado com o grupo.

**Validação.** Teste automatizado verifica a estrutura de todos os decks (campos obrigatórios, cobertura das páginas, índices de resposta válidos e ausência de "você").

## Especificação 2: metadados das questões (#3, #4)

Campos opcionais em `questions.json`, validados em `tests/unit/bank.test.js`:

- `ref`: referência ao material, no formato `{ "deck": "alg1", "pages": [8, 12] }`. Exibida na prática e no Estudar como "Slides: Algoritmos Distribuídos I, p. 8–12".
- `type`: formato da questão (`explicar`, `simular`, `codigo`, `cenario`, `vf`). Ausente equivale a `explicar`.

## Especificação 3: novas questões (#2, #3)

Questões que cubram as lacunas listadas em #2, priorizando formatos de aplicação (#3): simulação de algoritmos, leitura de código MPI/Pthreads e cenários de projeto (IoT, Big Data). Os `id`s existentes não são alterados.

## Especificação 4: tópico de hoje (#5)

A tela Início destaca o deck do dia segundo o roteiro de `decks.json`, com link direto para o próximo bloco não concluído na aba Aprender.

## Plano de implementação

| Etapa | Entrega | Issues |
|---|---|---|
| 1 | Este documento | — |
| 2 | Aba Aprender com conteúdo dos 7 decks, roteiro e revisão | #1, #8, #4 (blocos), #5 (parcial) |
| 3 | Campos `ref` e `type` nas questões e exibição na interface | #3, #4 |
| 4 | Tópico de hoje na tela Início | #5 |
| 5 | Novas questões para as lacunas de cobertura | #2, #3 |
| 6 | Prévia das imagens dos slides, condicionada à autorização do professor | #9 |

Cada etapa mantém `npm run test:all` verde e inclui os testes da funcionalidade.

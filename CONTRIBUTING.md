# Como contribuir com o SD Estudo

Valeu por querer ajudar! O app é da turma, então qualquer ajuda conta: uma questão nova, um erro corrigido numa resposta-modelo ou uma melhoria no código.

Tem três jeitos de ajudar, do mais fácil pro mais trabalhoso.

---

## 1. Achou um problema ou tem uma ideia? Abre uma issue

Não precisa saber programar.

1. Vai na aba **Issues** do repositório e clica em **New issue**.
2. Escolhe o modelo:
   - **Problema no app**: algo quebrou, travou ou ficou estranho.
   - **Erro numa questão**: resposta-modelo errada, rubrica incompleta, enunciado confuso.
   - **Sugerir questão**: tu escreve a questão e alguém coloca no app.
3. Preenche e envia. Se puder, manda print.

> Erro de conteúdo é o mais importante de reportar: se uma resposta-modelo estiver errada, a turma inteira aprende errado.

---

## 2. Escrever questões direto no código

As questões ficam em `src/data/questions.json`. Cada uma segue este formato:

```json
{
  "id": "dead-05",
  "topic": "dead",
  "source": "slides",
  "prompt": "Enunciado como cairia na prova, pedindo explicação e trade-offs?",
  "model_answer": "Resposta completa, como valeria nota máxima.",
  "rubric": [
    "Ponto que não pode faltar 1",
    "Ponto que não pode faltar 2",
    "Ponto que não pode faltar 3"
  ],
  "elaboration": "Pergunta de aprofundamento do tipo 'por quê?' ou 'e se...?'",
  "difficulty": 3
}
```

| Campo | Regra |
|---|---|
| `id` | `<tópico>-NN`, com o próximo número livre daquele tópico. **Nunca mude nem reaproveite um id que já existe**: o histórico de respostas da galera aponta pra ele. |
| `topic` | Um dos ids de `topics` no topo do arquivo (`fund`, `com`, `par`, `alg`, `mutex`, `dead`, `tempo`, `trans`, `cloud`, `iot`). |
| `source` | `slides` se o assunto está nos slides do professor; `bibliografia` se veio do Coulouris/Tanenbaum (aparece como "livro" no app). |
| `prompt` | Pergunta aberta, do jeito que o professor cobraria. Prefere "compare", "explique por quê", "o que acontece se". |
| `model_answer` | Resposta completa e tecnicamente precisa (pelo menos uns 3 a 4 períodos). |
| `rubric` | De 3 a 8 pontos **verificáveis**: cada item é algo que dá pra marcar "tem" ou "não tem" na resposta de alguém. |
| `elaboration` | Uma pergunta que puxe um trade-off ou um caso de falha. |
| `difficulty` | 1 (básico) a 4 (bem difícil). |

O teste `tests/unit/bank.test.js` confere tudo isso automaticamente. Se tua questão estiver fora do padrão, o `npm test` avisa o que corrigir.

---

## 3. Mexer no código

### Preparar o ambiente (uma vez só)

Precisa de [Node.js 22](https://nodejs.org) e Git.

```bash
git clone <endereço do repositório>
cd sd-estudo
npm install
npm run dev        # abre o app em http://localhost:5173
```

### Fluxo de trabalho

1. Cria uma branch com um nome que diga o que tu vai fazer:
   ```bash
   git checkout -b questoes-deadlock
   ```
2. Faz tuas mudanças.
3. Roda os testes:
   ```bash
   npm test           # unidade, integração e telas (poucos segundos)
   npm run lint
   ```
   Os testes ponta a ponta num navegador de verdade (`npm run test:e2e`) são opcionais na tua máquina; o GitHub roda eles sozinho. Pra rodar local, antes faz uma vez: `npm i --no-save playwright && npx playwright install chromium`.
4. Commita e manda pro GitHub:
   ```bash
   git add .
   git commit -m "Adiciona 3 questões de deadlock"
   git push -u origin questoes-deadlock
   ```
5. No GitHub, abre um **Pull Request** pra branch `main` e preenche o checklist.
6. O GitHub roda todos os testes no teu PR. Se der tudo verde e alguém revisar, entra no ar.

> **Não dá push direto na `main`.** Tudo que entra na `main` vai pro site da turma na hora.

### Se tu não tem permissão de escrita no repositório

Clica em **Fork** no GitHub, clona o teu fork e segue o mesmo fluxo. No passo 5, o Pull Request vai do teu fork pra `main` do repositório original.

### Regras do código

- **Os textos da interface falam com "tu"**, de forma informal ("Bora revisar", "Tu acertou"). Um teste barra o uso de "você".
- **Nada de dados reais nos testes.** Os testes usam um banco local ou o Supabase falso de `tests/support/`. Nunca coloque no código a chave `service_role`/secret do Supabase nem chaves de IA.
- **Mudou o banco?** Atualiza `supabase/schema.sql` **e** `tests/support/schema.js` juntos; um teste confere se os dois batem. Mudança no banco real precisa ser rodada no Supabase por quem administra o projeto, então avisa no PR.
- **Corrigiu um bug?** Escreve um teste que falharia sem a tua correção.
- **Privacidade:** a nota de um colega só aparece pros outros a partir de 60% (`src/lib/privacy.js`). Não crie telas que exponham desempenho individual abaixo disso.

### Onde fica cada coisa

| Pasta / arquivo | O que tem |
|---|---|
| `src/pages/` | As telas (Início, Estudar, Praticar, Grupo, Como usar, Ajustes) |
| `src/components/QuestionCycle.jsx` | O ciclo de uma questão (responder → conferir → aprofundar → avaliar) |
| `src/lib/api.js` | Regras de negócio (login, salvar resposta, zerar progresso…) |
| `src/lib/db.js` | Acesso ao banco (Supabase ou local) |
| `src/lib/srs.js` | Repetição espaçada |
| `src/lib/ai.js` | Correção com IA (chave de cada pessoa) |
| `src/data/questions.json` | Banco de questões |
| `tests/` | Testes (veja o README) |

---

Dúvida? Pergunta no grupo da turma ou abre uma issue. Bons estudos!

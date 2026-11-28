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

As variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` ficam no arquivo `.env`. A chave publishable é pública por definição (vai para o navegador de qualquer forma). Nunca coloque a chave `service_role`/secret aqui.

## Banco de dados

Rode `supabase/schema.sql` uma vez no SQL Editor do Supabase.

## Adicionar questões

Edite `src/data/questions.json`. Cada questão tem: `id` único, `topic` (id de um tópico), `source` (`slides` ou `bibliografia`), `prompt`, `model_answer`, `rubric` (lista de pontos obrigatórios), `elaboration` (pergunta de aprofundamento) e `difficulty` (1 a 4). Nunca reutilize ou renomeie um `id` existente, porque o histórico de respostas aponta para ele.

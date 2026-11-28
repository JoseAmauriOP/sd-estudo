-- SD Estudo — schema do banco (rode inteiro no SQL Editor do Supabase)
-- Sem login com senha: cada pessoa entra com nome + código da turma.
-- Os dados são de estudo (nada sensível), por isso o acesso anônimo é liberado nas tabelas abaixo.

create extension if not exists pgcrypto;

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  group_code text not null,
  created_at timestamptz not null default now(),
  unique (name, group_code)
);

-- Cada resposta escrita (solo, grupo ou simulado)
create table if not exists attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  group_code text not null,
  question_id text not null,
  answer text not null,
  rubric_hits jsonb not null default '[]',   -- índices dos pontos da rubrica que a pessoa marcou como cobertos
  self_rating text check (self_rating in ('errei','parcial','acertei')),
  elaboration text,                           -- resposta à pergunta de aprofundamento
  ai_feedback text,
  mode text not null default 'solo' check (mode in ('solo','grupo','simulado')),
  mock_exam_id uuid,
  seconds_spent int,
  created_at timestamptz not null default now()
);
create index if not exists attempts_group_q on attempts (group_code, question_id);
create index if not exists attempts_user on attempts (user_id);

-- Repetição espaçada (Leitner) por pessoa e questão
create table if not exists reviews (
  user_id uuid not null references profiles(id) on delete cascade,
  question_id text not null,
  box int not null default 1,
  due_date date not null default current_date,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- Correção cruzada: um colega corrige a resposta de outro pela rubrica
create table if not exists peer_reviews (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references attempts(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  rubric_hits jsonb not null default '[]',
  comment text,
  created_at timestamptz not null default now(),
  unique (attempt_id, reviewer_id)
);

-- Técnica de Feynman: explicação de um tópico para o grupo
create table if not exists explanations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  group_code text not null,
  topic_id text not null,
  content text not null,
  created_at timestamptz not null default now()
);

-- Perguntas dos colegas sobre uma explicação (e a resposta do autor)
create table if not exists explanation_questions (
  id uuid primary key default gen_random_uuid(),
  explanation_id uuid not null references explanations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  question text not null,
  answer text,
  created_at timestamptz not null default now()
);

-- Simulado síncrono
create table if not exists mock_exams (
  id uuid primary key default gen_random_uuid(),
  group_code text not null,
  title text not null,
  question_ids jsonb not null,
  duration_min int not null default 60,
  starts_at timestamptz not null default now(),
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Acesso anônimo (chave pública do app)
do $$
declare t text;
begin
  foreach t in array array['profiles','attempts','reviews','peer_reviews','explanations','explanation_questions','mock_exams']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "acesso_app" on %I', t);
    execute format('create policy "acesso_app" on %I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Permissões da API para a chave pública (projetos novos do Supabase não concedem automaticamente)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

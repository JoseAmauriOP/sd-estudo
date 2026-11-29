-- =============================================================================
-- SD Estudo — schema completo do banco (Supabase / Postgres 15+)
--
-- IDEMPOTENTE: pode ser executado num banco novo ou por cima da versão anterior.
-- Execute o arquivo inteiro no SQL Editor do Supabase.
--
-- Modelo de segurança (issue #6):
--   * A chave pública (anon) NÃO tem acesso direto a nenhuma tabela.
--     RLS ativado sem políticas + privilégios revogados.
--   * Todo acesso passa por funções RPC (security definer) que:
--       - identificam a pessoa por um token de sessão obtido com nome + PIN;
--       - só deixam ler/alterar o que é da própria pessoa ou do próprio grupo;
--       - aplicam no servidor as regras de privacidade (respostas solo privadas,
--         correção às cegas, desempenho de colegas só a partir de 60%).
--   * PIN guardado com bcrypt; 5 erros seguidos bloqueiam a conta por 15 minutos.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- Funções auxiliares ficam num schema que a API do Supabase não expõe
create schema if not exists sd_privado;
revoke all on schema sd_privado from public;

-- -----------------------------------------------------------------------------
-- Tabelas
-- -----------------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  group_code text not null,
  created_at timestamptz not null default now(),
  unique (name, group_code)
);
alter table profiles add column if not exists pin_hash text;
alter table profiles add column if not exists failed_attempts int not null default 0;
alter table profiles add column if not exists locked_until timestamptz;

create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists sessions_user on sessions (user_id);

create table if not exists attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  group_code text not null,
  question_id text not null,
  answer text not null,
  rubric_hits jsonb not null default '[]',
  self_rating text check (self_rating in ('errei','parcial','acertei')),
  elaboration text,
  ai_feedback text,
  mode text not null default 'solo' check (mode in ('solo','grupo','simulado')),
  mock_exam_id uuid,
  seconds_spent int,
  created_at timestamptz not null default now()
);
create index if not exists attempts_group_q on attempts (group_code, question_id);
create index if not exists attempts_user on attempts (user_id);

create table if not exists reviews (
  user_id uuid not null references profiles(id) on delete cascade,
  question_id text not null,
  box int not null default 1,
  due_date date not null default current_date,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists peer_reviews (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references attempts(id) on delete cascade,
  reviewer_id uuid not null references profiles(id) on delete cascade,
  rubric_hits jsonb not null default '[]',
  comment text,
  created_at timestamptz not null default now(),
  unique (attempt_id, reviewer_id)
);

create table if not exists explanations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  group_code text not null,
  topic_id text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists explanation_questions (
  id uuid primary key default gen_random_uuid(),
  explanation_id uuid not null references explanations(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  question text not null,
  answer text,
  created_at timestamptz not null default now()
);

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

-- Progresso da aba Aprender: um item por bloco entendido ("intro-01" = 'done')
-- ou por pergunta de checagem respondida ("intro-01#0", "intro-final#2" = 'ok' | 'parcial' | 'errei')
create table if not exists learn_progress (
  user_id uuid not null references profiles(id) on delete cascade,
  item text not null check (item ~ '^[a-z0-9]+-([0-9]{2}|final)(#[0-9])?$'),
  value text not null check (value in ('done','ok','parcial','errei')),
  updated_at timestamptz not null default now(),
  primary key (user_id, item)
);

-- -----------------------------------------------------------------------------
-- Bloqueio do acesso direto às tabelas
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','sessions','attempts','reviews','peer_reviews','explanations','explanation_questions','mock_exams','learn_progress']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "acesso_app" on %I', t); -- política aberta da versão anterior
    execute format('revoke all on table %I from anon, authenticated', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Auxiliares (schema privado)
-- -----------------------------------------------------------------------------

-- "Amauri", "amauri", " AMAURÍ " → mesma chave
create or replace function sd_privado.chave_nome(n text) returns text
language sql immutable set search_path = pg_catalog as $$
  select lower(translate(regexp_replace(btrim(coalesce(n, '')), '\s+', ' ', 'g'),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
    'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'))
$$;

create or replace function sd_privado.hash_token(t text) returns text
language sql immutable set search_path = pg_catalog, extensions as $$
  select encode(extensions.digest(coalesce(t, ''), 'sha256'), 'hex')
$$;

-- Pessoa dona do token; erro SESSAO_INVALIDA se o token não existir ou tiver expirado (90 dias)
create or replace function sd_privado.usuario(p_token text) returns profiles
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles;
begin
  select p.* into u
    from sessions s join profiles p on p.id = s.user_id
   where s.token_hash = sd_privado.hash_token(p_token)
     and s.created_at > now() - interval '90 days';
  if not found then raise exception 'SESSAO_INVALIDA'; end if;
  return u;
end $$;

create or replace function sd_privado.perfil_json(u profiles) returns jsonb
language sql immutable as $$
  select jsonb_build_object('id', u.id, 'name', u.name, 'group_code', u.group_code, 'created_at', u.created_at)
$$;

-- Lista de índices da rubrica: array de inteiros distintos entre 0 e 19
create or replace function sd_privado.indices_validos(j jsonb) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select jsonb_typeof(j) = 'array'
     and jsonb_array_length(j) <= 20
     and not exists (select 1 from jsonb_array_elements(j) e
                      where jsonb_typeof(e) <> 'number' or (e::text)::numeric not in (0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19))
     and (select count(distinct e) from jsonb_array_elements(j) e) = jsonb_array_length(j)
$$;

create or replace function sd_privado.questao_valida(q text) returns boolean
language sql immutable as $$ select coalesce(q, '') ~ '^[a-z]+-[0-9]{2}$' $$;

-- Grava o agendamento de revisão calculado no navegador (fuso da pessoa), com limites de sanidade
create or replace function sd_privado.agendar(u uuid, q text, r jsonb) returns void
language plpgsql security definer set search_path = public, pg_catalog as $$
declare v_box int; v_due date;
begin
  if r is null or jsonb_typeof(r) <> 'object' then return; end if;
  v_box := (r->>'box')::int;
  v_due := (r->>'due_date')::date;
  if v_box not between 1 and 3 or v_due not between current_date - 2 and current_date + 30 then
    raise exception 'REVISAO_INVALIDA';
  end if;
  insert into reviews (user_id, question_id, box, due_date, updated_at)
  values (u, q, v_box, v_due, now())
  on conflict (user_id, question_id) do update set box = excluded.box, due_date = excluded.due_date, updated_at = now();
end $$;

create or replace function sd_privado.texto(t text, minimo int, maximo int, erro text) returns text
language plpgsql immutable as $$
begin
  if t is null or char_length(btrim(t)) < minimo or char_length(t) > maximo then raise exception '%', erro; end if;
  return t;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: sessão
-- -----------------------------------------------------------------------------

-- Entra (ou cria a conta). Na primeira entrada de um perfil antigo, sem PIN, o PIN informado é cadastrado.
-- Erros de PIN são DEVOLVIDOS (não lançados) para que o contador de tentativas seja gravado.
create or replace function public.entrar(p_nome text, p_grupo text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_catalog as $$
declare
  v_nome text := regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g');
  v_grupo text := lower(btrim(coalesce(p_grupo, '')));
  u profiles;
  v_token text;
  v_pin_criado boolean := false;
  v_falhas int;
begin
  if char_length(v_nome) < 2 or char_length(v_nome) > 60 then return jsonb_build_object('ok', false, 'erro', 'NOME_INVALIDO'); end if;
  if v_grupo = '' or char_length(v_grupo) > 60 then return jsonb_build_object('ok', false, 'erro', 'GRUPO_INVALIDO'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,6}$' then return jsonb_build_object('ok', false, 'erro', 'PIN_INVALIDO'); end if;

  select * into u from profiles
   where group_code = v_grupo and sd_privado.chave_nome(name) = sd_privado.chave_nome(v_nome)
   order by created_at limit 1
   for update;

  if not found then
    insert into profiles (name, group_code, pin_hash)
    values (v_nome, v_grupo, crypt(p_pin, gen_salt('bf', 8)))
    returning * into u;
    v_pin_criado := true;
  elsif u.pin_hash is null then
    update profiles set pin_hash = crypt(p_pin, gen_salt('bf', 8)), failed_attempts = 0, locked_until = null
     where id = u.id returning * into u;
    v_pin_criado := true;
  else
    if u.locked_until is not null and u.locked_until > now() then
      return jsonb_build_object('ok', false, 'erro', 'BLOQUEADO', 'ate', u.locked_until);
    end if;
    if crypt(p_pin, u.pin_hash) <> u.pin_hash then
      v_falhas := u.failed_attempts + 1;
      if v_falhas >= 5 then
        update profiles set failed_attempts = 0, locked_until = now() + interval '15 minutes' where id = u.id;
        return jsonb_build_object('ok', false, 'erro', 'BLOQUEADO', 'ate', now() + interval '15 minutes');
      end if;
      update profiles set failed_attempts = v_falhas where id = u.id;
      return jsonb_build_object('ok', false, 'erro', 'PIN_INCORRETO', 'restantes', 5 - v_falhas);
    end if;
    update profiles set failed_attempts = 0, locked_until = null where id = u.id;
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into sessions (token_hash, user_id) values (sd_privado.hash_token(v_token), u.id);
  delete from sessions where user_id = u.id and created_at < now() - interval '90 days';

  return jsonb_build_object('ok', true, 'token', v_token, 'pin_criado', v_pin_criado, 'perfil', sd_privado.perfil_json(u));
end $$;

create or replace function public.minha_sessao(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
begin
  return sd_privado.perfil_json(sd_privado.usuario(p_token));
end $$;

create or replace function public.sair(p_token text) returns void
language sql security definer set search_path = public, pg_catalog as $$
  delete from sessions where token_hash = sd_privado.hash_token(p_token)
$$;

create or replace function public.trocar_pin(p_token text, p_atual text, p_novo text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  if coalesce(p_novo, '') !~ '^[0-9]{4,6}$' then return jsonb_build_object('ok', false, 'erro', 'PIN_INVALIDO'); end if;
  if crypt(coalesce(p_atual, ''), u.pin_hash) <> u.pin_hash then return jsonb_build_object('ok', false, 'erro', 'PIN_INCORRETO'); end if;
  update profiles set pin_hash = crypt(p_novo, gen_salt('bf', 8)) where id = u.id;
  -- Encerra as outras sessões (ex.: celular esquecido logado em outro lugar)
  delete from sessions where user_id = u.id and token_hash <> sd_privado.hash_token(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- -----------------------------------------------------------------------------
-- RPC: dados da própria pessoa
-- -----------------------------------------------------------------------------
create or replace function public.salvar_resposta(p_token text, p_resposta jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare
  u profiles := sd_privado.usuario(p_token);
  r jsonb := coalesce(p_resposta, '{}');
  a attempts;
  v_mock uuid := nullif(r->>'mock_exam_id', '')::uuid;
begin
  if not sd_privado.questao_valida(r->>'question_id') then raise exception 'QUESTAO_INVALIDA'; end if;
  if not sd_privado.indices_validos(coalesce(r->'rubric_hits', '[]')) then raise exception 'RUBRICA_INVALIDA'; end if;
  if v_mock is not null and not exists (select 1 from mock_exams m where m.id = v_mock and m.group_code = u.group_code) then
    raise exception 'SIMULADO_INVALIDO';
  end if;
  if coalesce(r->>'mode', 'solo') = 'simulado' and v_mock is null then raise exception 'SIMULADO_INVALIDO'; end if;

  insert into attempts (user_id, group_code, question_id, answer, rubric_hits, self_rating, elaboration, ai_feedback, mode, mock_exam_id, seconds_spent)
  values (
    u.id, u.group_code, r->>'question_id',
    sd_privado.texto(r->>'answer', 1, 20000, 'RESPOSTA_INVALIDA'),
    coalesce(r->'rubric_hits', '[]'),
    nullif(r->>'self_rating', ''),
    left(r->>'elaboration', 20000),
    left(r->>'ai_feedback', 20000),
    coalesce(r->>'mode', 'solo'),
    v_mock,
    least(greatest((r->>'seconds_spent')::int, 0), 86400)
  ) returning * into a;

  if a.self_rating is not null and a.mode <> 'simulado' then
    perform sd_privado.agendar(u.id, a.question_id, r->'review');
  end if;
  return to_jsonb(a);
end $$;

create or replace function public.avaliar_simulado(p_token text, p_tentativa uuid, p_avaliacao text, p_rubrica jsonb, p_revisao jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token); a attempts;
begin
  if not sd_privado.indices_validos(coalesce(p_rubrica, '[]')) then raise exception 'RUBRICA_INVALIDA'; end if;
  update attempts set self_rating = p_avaliacao, rubric_hits = coalesce(p_rubrica, '[]')
   where id = p_tentativa and user_id = u.id and mode = 'simulado'
  returning * into a;
  if not found then raise exception 'NAO_ENCONTRADO'; end if;
  perform sd_privado.agendar(u.id, a.question_id, p_revisao);
  return to_jsonb(a);
end $$;

create or replace function public.minhas_respostas(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at, a.id), '[]') from attempts a where a.user_id = u.id);
end $$;

create or replace function public.minhas_revisoes(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (select coalesce(jsonb_agg(to_jsonb(r) order by r.due_date, r.question_id), '[]') from reviews r where r.user_id = u.id);
end $$;

-- Apaga respostas (as correções recebidas vão junto, em cascata), revisões e o progresso do Aprender. Explicações ficam.
create or replace function public.zerar_progresso(p_token text) returns void
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  delete from learn_progress where user_id = u.id;
  delete from reviews where user_id = u.id;
  delete from attempts where user_id = u.id;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: aba Aprender (progresso só da própria pessoa)
-- -----------------------------------------------------------------------------
create or replace function public.meu_aprender(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return jsonb_build_object(
    'done', coalesce((select jsonb_object_agg(item, true) from learn_progress where user_id = u.id and value = 'done'), '{}'),
    'q', coalesce((select jsonb_object_agg(item, value) from learn_progress where user_id = u.id and value <> 'done'), '{}'));
end $$;

-- Grava (ou apaga, com p_valor nulo) um item. 'done' só vale pra bloco; nota só pra pergunta ("#n").
create or replace function public.marcar_aprender(p_token text, p_item text, p_valor text) returns void
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  if p_item is null or p_item !~ '^[a-z0-9]+-([0-9]{2}|final)(#[0-9])?$'
     or (p_valor = 'done' and p_item ~ '#') or (p_valor in ('ok','parcial','errei') and p_item !~ '#')
     or (p_valor is not null and p_valor not in ('done','ok','parcial','errei')) then
    raise exception 'ITEM_INVALIDO';
  end if;
  if p_valor is null then
    delete from learn_progress where user_id = u.id and item = p_item;
  else
    insert into learn_progress (user_id, item, value) values (u.id, p_item, p_valor)
    on conflict (user_id, item) do update set value = excluded.value, updated_at = now();
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- RPC: grupo
-- -----------------------------------------------------------------------------
create or replace function public.membros_grupo(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.created_at, p.id), '[]')
            from profiles p where p.group_code = u.group_code);
end $$;

-- Correção cruzada às cegas: a resposta de um colega só vem se a pessoa já respondeu a mesma questão.
-- Autoavaliação dos colegas nunca é enviada.
create or replace function public.correcao_cruzada(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return jsonb_build_object(
    'colegas', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'id', a.id, 'user_id', a.user_id, 'question_id', a.question_id, 'mode', a.mode, 'created_at', a.created_at,
          'liberada', l.liberada,
          'answer', case when l.liberada then a.answer end,
          'ja_corrigi', exists (select 1 from peer_reviews p where p.attempt_id = a.id and p.reviewer_id = u.id)
        ) order by a.created_at, a.id), '[]')
        from attempts a
        cross join lateral (select exists (select 1 from attempts m where m.user_id = u.id and m.question_id = a.question_id) as liberada) l
       where a.group_code = u.group_code and a.user_id <> u.id and a.mode in ('grupo', 'simulado')),
    'minhas', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'id', a.id, 'question_id', a.question_id, 'answer', a.answer, 'rubric_hits', a.rubric_hits, 'mode', a.mode, 'created_at', a.created_at
        ) order by a.created_at, a.id), '[]')
        from attempts a where a.user_id = u.id and a.mode in ('grupo', 'simulado')),
    'recebidas', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'id', p.id, 'attempt_id', p.attempt_id, 'reviewer_id', p.reviewer_id, 'rubric_hits', p.rubric_hits, 'comment', p.comment, 'created_at', p.created_at
        ) order by p.created_at, p.id), '[]')
        from peer_reviews p join attempts a on a.id = p.attempt_id where a.user_id = u.id)
  );
end $$;

create or replace function public.corrigir(p_token text, p_tentativa uuid, p_rubrica jsonb, p_comentario text) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token); a attempts; pr peer_reviews;
begin
  select * into a from attempts where id = p_tentativa;
  if not found or a.group_code <> u.group_code or a.mode not in ('grupo', 'simulado') then raise exception 'NAO_ENCONTRADO'; end if;
  if a.user_id = u.id then raise exception 'PROPRIA_RESPOSTA'; end if;
  if not exists (select 1 from attempts m where m.user_id = u.id and m.question_id = a.question_id) then raise exception 'RESPONDA_PRIMEIRO'; end if;
  if not sd_privado.indices_validos(coalesce(p_rubrica, '[]')) then raise exception 'RUBRICA_INVALIDA'; end if;
  if char_length(coalesce(p_comentario, '')) > 5000 then raise exception 'TEXTO_INVALIDO'; end if;
  begin
    insert into peer_reviews (attempt_id, reviewer_id, rubric_hits, comment)
    values (a.id, u.id, coalesce(p_rubrica, '[]'), nullif(btrim(coalesce(p_comentario, '')), ''))
    returning * into pr;
  exception when unique_violation then raise exception 'JA_CORRIGIU';
  end;
  return to_jsonb(pr);
end $$;

-- Lacunas do grupo, anônimas: por questão, quantas avaliações e quantas marcaram cada ponto da rubrica
create or replace function public.lacunas_do_grupo(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (
  with ev as (
    select a.question_id, a.rubric_hits as h from attempts a
     where a.group_code = u.group_code and a.mode in ('grupo', 'simulado') and a.self_rating is not null
    union all
    select a.question_id, p.rubric_hits from peer_reviews p join attempts a on a.id = p.attempt_id
     where a.group_code = u.group_code
  ),
  por_q as (select question_id, count(*) as n from ev group by question_id),
  marc as (
    select question_id, x as idx, count(*) as c from ev, jsonb_array_elements_text(h) x group by question_id, x
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'question_id', q.question_id, 'n', q.n,
      'hits', coalesce((select jsonb_object_agg(m.idx, m.c) from marc m where m.question_id = q.question_id), '{}')
    ) order by q.question_id), '[]')
    from por_q q
  );
end $$;

-- Domínio por pessoa e tópico (média da última avaliação de cada questão, só atividades em grupo).
-- Regra de privacidade aplicada AQUI: colegas só aparecem com 60% ou mais; a própria pessoa vê tudo.
create or replace function public.quem_pode_ajudar(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (
    with ultima as (
      select distinct on (a.user_id, a.question_id) a.user_id, a.question_id, a.self_rating
        from attempts a
       where a.group_code = u.group_code and a.mode in ('grupo', 'simulado') and a.self_rating is not null
       order by a.user_id, a.question_id, a.created_at desc, a.id desc
    ),
    por_topico as (
      select user_id, split_part(question_id, '-', 1) as topic,
             round(avg(case self_rating when 'acertei' then 1 when 'parcial' then 0.5 else 0 end) * 100)::int as score
        from ultima group by user_id, split_part(question_id, '-', 1)
    )
    select coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'topic', topic, 'score', score) order by topic, user_id), '[]')
      from por_topico
     where user_id = u.id or score >= 60
  );
end $$;

-- -----------------------------------------------------------------------------
-- RPC: explicações (Feynman)
-- -----------------------------------------------------------------------------
create or replace function public.explicacoes_do_grupo(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', e.id, 'user_id', e.user_id, 'topic_id', e.topic_id, 'content', e.content, 'created_at', e.created_at,
      'perguntas', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', q.id, 'user_id', q.user_id, 'question', q.question, 'answer', q.answer, 'created_at', q.created_at
        ) order by q.created_at, q.id), '[]') from explanation_questions q where q.explanation_id = e.id)
    ) order by e.created_at, e.id), '[]')
    from explanations e where e.group_code = u.group_code);
end $$;

create or replace function public.explicar(p_token text, p_topico text, p_conteudo text) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token); e explanations;
begin
  if coalesce(p_topico, '') !~ '^[a-z]{2,20}$' then raise exception 'TOPICO_INVALIDO'; end if;
  insert into explanations (user_id, group_code, topic_id, content)
  values (u.id, u.group_code, p_topico, sd_privado.texto(p_conteudo, 80, 10000, 'TEXTO_INVALIDO'))
  returning * into e;
  return to_jsonb(e);
end $$;

create or replace function public.perguntar(p_token text, p_explicacao uuid, p_pergunta text) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token); q explanation_questions;
begin
  if not exists (select 1 from explanations e where e.id = p_explicacao and e.group_code = u.group_code) then raise exception 'NAO_ENCONTRADO'; end if;
  insert into explanation_questions (explanation_id, user_id, question)
  values (p_explicacao, u.id, sd_privado.texto(p_pergunta, 10, 2000, 'TEXTO_INVALIDO'))
  returning * into q;
  return to_jsonb(q);
end $$;

create or replace function public.responder_pergunta(p_token text, p_pergunta uuid, p_resposta text) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token); q explanation_questions;
begin
  update explanation_questions q2 set answer = sd_privado.texto(p_resposta, 1, 5000, 'TEXTO_INVALIDO')
   where q2.id = p_pergunta
     and exists (select 1 from explanations e where e.id = q2.explanation_id and e.user_id = u.id)
  returning * into q;
  if not found then raise exception 'NAO_ENCONTRADO'; end if;
  return to_jsonb(q);
end $$;

-- -----------------------------------------------------------------------------
-- RPC: simulados
-- -----------------------------------------------------------------------------
create or replace function public.simulados_do_grupo(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token);
begin
  return (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc, m.id), '[]') from mock_exams m where m.group_code = u.group_code);
end $$;

create or replace function public.criar_simulado(p_token text, p_titulo text, p_questoes jsonb, p_minutos int) returns jsonb
language plpgsql security definer set search_path = public, pg_catalog as $$
declare u profiles := sd_privado.usuario(p_token); m mock_exams;
begin
  if jsonb_typeof(p_questoes) <> 'array' or jsonb_array_length(p_questoes) not between 1 and 10
     or exists (select 1 from jsonb_array_elements_text(p_questoes) x where not sd_privado.questao_valida(x)) then
    raise exception 'QUESTAO_INVALIDA';
  end if;
  if coalesce(p_minutos, 0) not between 10 and 180 then raise exception 'DURACAO_INVALIDA'; end if;
  insert into mock_exams (group_code, title, question_ids, duration_min, created_by)
  values (u.group_code, sd_privado.texto(p_titulo, 1, 100, 'TEXTO_INVALIDO'), p_questoes, p_minutos, u.id)
  returning * into m;
  return to_jsonb(m);
end $$;

-- -----------------------------------------------------------------------------
-- Permissões: a chave pública só pode executar as funções acima
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema sd_privado from public, anon, authenticated;

grant execute on function
  public.entrar(text, text, text),
  public.minha_sessao(text),
  public.sair(text),
  public.trocar_pin(text, text, text),
  public.salvar_resposta(text, jsonb),
  public.avaliar_simulado(text, uuid, text, jsonb, jsonb),
  public.minhas_respostas(text),
  public.minhas_revisoes(text),
  public.zerar_progresso(text),
  public.meu_aprender(text),
  public.marcar_aprender(text, text, text),
  public.membros_grupo(text),
  public.correcao_cruzada(text),
  public.corrigir(text, uuid, jsonb, text),
  public.lacunas_do_grupo(text),
  public.quem_pode_ajudar(text),
  public.explicacoes_do_grupo(text),
  public.explicar(text, text, text),
  public.perguntar(text, uuid, text),
  public.responder_pergunta(text, uuid, text),
  public.simulados_do_grupo(text),
  public.criar_simulado(text, text, jsonb, int)
to anon, authenticated;

-- Faz a API do Supabase (PostgREST) recarregar a lista de funções
notify pgrst, 'reload schema';

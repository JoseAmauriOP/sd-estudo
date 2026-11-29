-- =============================================================================
-- SD Estudo — comandos de administração (rodar no SQL Editor do Supabase)
-- Rode SÓ o bloco que precisar, trocando os valores entre aspas.
-- =============================================================================

-- 1) Liberar uma pessoa que esqueceu o PIN.
--    Na próxima entrada, o PIN que ela digitar vira o PIN novo. O progresso é mantido.
--    Todas as sessões dela são encerradas.
update profiles set pin_hash = null, failed_attempts = 0, locked_until = null
 where group_code = 'sd-ufc-2026' and lower(name) = lower('Nome da Pessoa');
delete from sessions where user_id in (
  select id from profiles where group_code = 'sd-ufc-2026' and lower(name) = lower('Nome da Pessoa'));

-- 2) Desbloquear antes dos 15 minutos (após 5 PINs errados)
update profiles set failed_attempts = 0, locked_until = null
 where group_code = 'sd-ufc-2026' and lower(name) = lower('Nome da Pessoa');

-- 3) Ver quem está no grupo (sem mostrar o hash do PIN)
select name, created_at, pin_hash is not null as tem_pin, locked_until
  from profiles where group_code = 'sd-ufc-2026' order by created_at;

-- 4) Conferir que a chave pública NÃO tem acesso direto às tabelas (deve voltar 0 linhas)
select table_name, privilege_type from information_schema.role_table_grants
 where grantee = 'anon' and table_schema = 'public';

-- Rode no SQL Editor se o app mostrar "permission denied" (erro 42501)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

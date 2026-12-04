-- Migração incremental: execute depois de supabase-v010.sql, que já está instalado.
-- Não altera nem recria nenhuma política RLS, biblioteca, review ou conta.
begin;
alter table public.gv_profiles add column if not exists avatar text not null default ''
  check (avatar = '' or (octet_length(avatar) <= 24000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'));
-- A leitura continua subordinada à policy profile_read; escrita apenas pelo dono.
grant insert(avatar), update(avatar) on public.gv_profiles to authenticated;
-- Limita a frequência de alteração do perfil (inclusive imagem).
drop trigger if exists gv_limit_profile_updates on public.gv_profiles;
create trigger gv_limit_profile_updates before update on public.gv_profiles
  for each row execute function public.gv_limit_write();
notify pgrst, 'reload schema';
commit;

-- Migração incremental após V0.10 e Social Improvement. Não altera tabelas anteriores.
begin;
create table public.gv_shared_lists (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.gv_profiles(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 1 and 80),
 games jsonb not null check(jsonb_typeof(games)='array' and jsonb_array_length(games) between 1 and 100 and octet_length(games::text)<=60000),
 created_at timestamptz not null default now()
);
create index on public.gv_shared_lists(owner,created_at desc);
create table public.gv_feedback (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.gv_profiles(id) on delete cascade,
 category text not null check(category in ('bug','suggestion','other')),
 body text not null check(char_length(btrim(body)) between 1 and 1000),
 created_at timestamptz not null default now()
);
alter table public.gv_shared_lists enable row level security;
alter table public.gv_feedback enable row level security;
revoke all on public.gv_shared_lists,public.gv_feedback from public,anon,authenticated;
grant select,delete on public.gv_shared_lists to authenticated;
grant insert(owner,title,games) on public.gv_shared_lists to authenticated;
grant insert(owner,category,body) on public.gv_feedback to authenticated;
create policy shared_list_read on public.gv_shared_lists for select to authenticated using(public.gv_visible(owner));
create policy shared_list_insert on public.gv_shared_lists for insert to authenticated with check(owner=auth.uid() and public.gv_approved() and exists(select 1 from public.gv_profiles p where p.id=auth.uid() and p.discoverable));
create policy shared_list_delete on public.gv_shared_lists for delete to authenticated using(owner=auth.uid() and public.gv_approved());
create policy feedback_insert on public.gv_feedback for insert to authenticated with check(owner=auth.uid() and public.gv_approved());
create trigger gv_limit_shared_lists before insert on public.gv_shared_lists for each row execute function public.gv_limit_write();
create trigger gv_limit_feedback before insert on public.gv_feedback for each row execute function public.gv_limit_write();
notify pgrst, 'reload schema';
commit;

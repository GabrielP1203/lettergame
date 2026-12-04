-- Execute uma vez em um projeto Supabase dedicado ao GameVault beta.
begin;
create table public.gv_members (user_id uuid primary key references auth.users(id) on delete cascade, approved boolean not null default false);
create table public.gv_profiles (id uuid primary key references auth.users(id) on delete cascade, username text not null unique check(username ~ '^[a-z0-9_]{3,24}$'), bio text not null default '' check(char_length(bio)<=250), discoverable boolean not null default false);
create table public.gv_library (owner uuid primary key references auth.users(id) on delete cascade, payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=2000000), revision uuid not null default gen_random_uuid(), updated_at timestamptz not null default now());
create table public.gv_blocks (owner uuid references public.gv_profiles(id) on delete cascade, target uuid references public.gv_profiles(id) on delete cascade, primary key(owner,target), check(owner<>target));
create table public.gv_reviews (id uuid primary key default gen_random_uuid(), author uuid not null references public.gv_profiles(id) on delete cascade, game_id bigint not null check(game_id>0 and game_id<=9007199254740991), game_name text not null check(char_length(game_name) between 1 and 200), rating numeric not null check(rating between 0.5 and 5 and mod(rating*2,1)=0), body text not null check(char_length(btrim(body)) between 1 and 2500), spoiler boolean not null default false, created_at timestamptz not null default now());
create table public.gv_follows (follower uuid references public.gv_profiles(id) on delete cascade, target uuid references public.gv_profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key(follower,target), check(follower<>target));
create table public.gv_likes (review_id uuid references public.gv_reviews(id) on delete cascade, actor uuid references public.gv_profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key(review_id,actor));
create table public.gv_comments (id uuid primary key default gen_random_uuid(), review_id uuid not null references public.gv_reviews(id) on delete cascade, author uuid not null references public.gv_profiles(id) on delete cascade, body text not null check(char_length(btrim(body)) between 1 and 500), created_at timestamptz not null default now());
create table public.gv_reports (id uuid primary key default gen_random_uuid(), reporter uuid not null references public.gv_profiles(id) on delete cascade, target_type text not null check(target_type in ('review','comment','profile')), target_id uuid not null, reason text not null check(reason in ('assédio','spam','dados pessoais','conteúdo inadequado','outro')), created_at timestamptz not null default now(), unique(reporter,target_type,target_id));
create index on public.gv_reviews(author,created_at desc); create index on public.gv_reviews(game_id,created_at desc); create index on public.gv_reviews(created_at desc); create index on public.gv_comments(review_id,created_at); create index on public.gv_follows(target); create index on public.gv_likes(actor);
-- Helpers consultam apenas as tabelas de autorização, sem RLS recursiva.
create function public.gv_approved() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.gv_members m where m.user_id=auth.uid() and m.approved) $$;
create function public.gv_visible(who uuid) returns boolean language sql stable security definer set search_path='' as $$ select public.gv_approved() and (who=auth.uid() or (exists(select 1 from public.gv_members m join public.gv_profiles p on p.id=m.user_id where m.user_id=who and m.approved and p.discoverable) and not exists(select 1 from public.gv_blocks b where (b.owner=auth.uid() and b.target=who) or (b.target=auth.uid() and b.owner=who)))) $$;
create function public.gv_review_visible(rid uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.gv_reviews r where r.id=rid and public.gv_visible(r.author)) $$;
revoke all on function public.gv_approved(),public.gv_visible(uuid),public.gv_review_visible(uuid) from public,anon,authenticated;
grant execute on function public.gv_approved(),public.gv_visible(uuid),public.gv_review_visible(uuid) to authenticated;
alter table public.gv_members enable row level security; alter table public.gv_profiles enable row level security; alter table public.gv_library enable row level security; alter table public.gv_blocks enable row level security; alter table public.gv_reviews enable row level security; alter table public.gv_follows enable row level security; alter table public.gv_likes enable row level security; alter table public.gv_comments enable row level security; alter table public.gv_reports enable row level security;
revoke all on public.gv_members,public.gv_profiles,public.gv_library,public.gv_blocks,public.gv_reviews,public.gv_follows,public.gv_likes,public.gv_comments,public.gv_reports from public,anon,authenticated;
grant select on public.gv_members to authenticated;
grant select on public.gv_profiles,public.gv_library to authenticated;
grant insert(id,username,bio,discoverable),update(username,bio,discoverable) on public.gv_profiles to authenticated;
grant insert(owner,payload),update(payload) on public.gv_library to authenticated;
grant select,delete on public.gv_blocks,public.gv_follows,public.gv_likes,public.gv_comments to authenticated;
grant insert(owner,target) on public.gv_blocks to authenticated;
grant insert(follower,target) on public.gv_follows to authenticated;
grant insert(review_id,actor) on public.gv_likes to authenticated;
grant insert(review_id,author,body) on public.gv_comments to authenticated;
grant select,delete on public.gv_reviews to authenticated;
grant insert(author,game_id,game_name,rating,body,spoiler),update(rating,body,spoiler) on public.gv_reviews to authenticated;
grant insert(reporter,target_type,target_id,reason) on public.gv_reports to authenticated;
create policy member_self on public.gv_members for select to authenticated using(user_id=auth.uid());
create policy profile_read on public.gv_profiles for select to authenticated using(public.gv_visible(id));
create policy profile_insert on public.gv_profiles for insert to authenticated with check(id=auth.uid() and public.gv_approved());
create policy profile_update on public.gv_profiles for update to authenticated using(id=auth.uid() and public.gv_approved()) with check(id=auth.uid() and public.gv_approved());
create policy library_self on public.gv_library for all to authenticated using(owner=auth.uid() and public.gv_approved()) with check(owner=auth.uid() and public.gv_approved());
create policy block_read on public.gv_blocks for select to authenticated using(owner=auth.uid() and public.gv_approved());
create policy block_add on public.gv_blocks for insert to authenticated with check(owner=auth.uid() and public.gv_approved() and public.gv_visible(target));
create policy block_remove on public.gv_blocks for delete to authenticated using(owner=auth.uid() and public.gv_approved());
create policy review_read on public.gv_reviews for select to authenticated using(public.gv_visible(author));
create policy review_add on public.gv_reviews for insert to authenticated with check(author=auth.uid() and public.gv_approved());
create policy review_edit on public.gv_reviews for update to authenticated using(author=auth.uid() and public.gv_approved()) with check(author=auth.uid() and public.gv_approved());
create policy review_remove on public.gv_reviews for delete to authenticated using(author=auth.uid() and public.gv_approved());
create policy follow_read on public.gv_follows for select to authenticated using(public.gv_visible(follower) and public.gv_visible(target));
create policy follow_add on public.gv_follows for insert to authenticated with check(follower=auth.uid() and public.gv_visible(target));
create policy follow_remove on public.gv_follows for delete to authenticated using(follower=auth.uid() and public.gv_approved());
create policy like_read on public.gv_likes for select to authenticated using(public.gv_visible(actor) and public.gv_review_visible(review_id));
create policy like_add on public.gv_likes for insert to authenticated with check(actor=auth.uid() and public.gv_approved() and public.gv_review_visible(review_id));
create policy like_remove on public.gv_likes for delete to authenticated using(actor=auth.uid() and public.gv_approved());
create policy comment_read on public.gv_comments for select to authenticated using(public.gv_visible(author) and public.gv_review_visible(review_id));
create policy comment_add on public.gv_comments for insert to authenticated with check(author=auth.uid() and public.gv_approved() and public.gv_review_visible(review_id));
create policy comment_remove on public.gv_comments for delete to authenticated using(author=auth.uid() and public.gv_approved());
create policy report_add on public.gv_reports for insert to authenticated with check(reporter=auth.uid() and public.gv_approved() and ((target_type='review' and public.gv_review_visible(target_id)) or (target_type='profile' and public.gv_visible(target_id)) or (target_type='comment' and exists(select 1 from public.gv_comments c where c.id=target_id))));
-- Bloqueio remove relações de acompanhamento em ambas as direções.
create function public.gv_after_block() returns trigger language plpgsql security definer set search_path='' as $$ begin delete from public.gv_follows where (follower=new.owner and target=new.target) or (follower=new.target and target=new.owner); return new; end $$;
revoke all on function public.gv_after_block() from public,anon,authenticated;
create trigger gv_block_cleanup after insert on public.gv_blocks for each row execute function public.gv_after_block();
-- Atualização de revisão a cada gravação, para evitar sobrescrever outro dispositivo sem aviso.
create function public.gv_library_version() returns trigger language plpgsql set search_path='' as $$ begin new.revision=gen_random_uuid(); new.updated_at=now(); return new; end $$;
create trigger gv_library_version_trigger before update on public.gv_library for each row execute function public.gv_library_version();
-- Limite básico de escrita persistente por usuário/janela; não é um sistema antispam completo.
create table public.gv_write_limits(owner uuid references auth.users(id) on delete cascade, kind text, window_start timestamptz, hits integer not null, primary key(owner,kind,window_start));
alter table public.gv_write_limits enable row level security;
revoke all on public.gv_write_limits from public,anon,authenticated;
create function public.gv_limit_write() returns trigger language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); bucket timestamptz:=date_trunc('hour',now()); maximum integer:=30; count_now integer;
begin
 if actor is null then return new; end if;
 if TG_TABLE_NAME='gv_reviews' then maximum:=12; elsif TG_TABLE_NAME='gv_reports' then maximum:=8; elsif TG_TABLE_NAME='gv_comments' then maximum:=30; elsif TG_TABLE_NAME='gv_likes' then maximum:=80; elsif TG_TABLE_NAME='gv_follows' then maximum:=30; end if;
 insert into public.gv_write_limits as lim(owner,kind,window_start,hits) values(actor,TG_TABLE_NAME,bucket,1)
 on conflict(owner,kind,window_start) do update set hits=lim.hits+1 returning hits into count_now;
 if count_now>maximum then raise exception 'Limite temporário de publicação atingido' using errcode='P0001'; end if;
 return new;
end $$;
revoke all on function public.gv_limit_write() from public,anon,authenticated;
create trigger gv_limit_reviews before insert on public.gv_reviews for each row execute function public.gv_limit_write();
create trigger gv_limit_comments before insert on public.gv_comments for each row execute function public.gv_limit_write();
create trigger gv_limit_reports before insert on public.gv_reports for each row execute function public.gv_limit_write();
create trigger gv_limit_likes before insert on public.gv_likes for each row execute function public.gv_limit_write();
create trigger gv_limit_follows before insert on public.gv_follows for each row execute function public.gv_limit_write();
commit;
-- Administração: após o cadastro confirmado, um administrador aprova o UUID do usuário:
-- insert into public.gv_members(user_id,approved) values ('UUID-DO-USUARIO',true) on conflict(user_id) do update set approved=true;
-- Suspender: update public.gv_members set approved=false where user_id='UUID-DO-USUARIO';

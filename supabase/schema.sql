-- Aligner Tracker 서버 저장. Supabase 프로젝트에 한 번 실행합니다.
-- 로그인한 사람은 자기 기록만 읽고 쓸 수 있고, 앱에서는 서버 기록을 지울 수 없습니다.

-- 지금 기록: 한 사람에 한 줄. data는 앱의 localStorage aligner.v1과 같은 내용입니다.
create table public.aligner_records (
  user_id uuid primary key default auth.uid() references auth.users (id),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) < 5000000),
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- 예전 기록: 바뀌기 전 내용을 남깁니다. 7일이 지나면 날마다 마지막 것만 남깁니다.
create table public.aligner_history (
  user_id uuid not null references auth.users (id),
  rev bigint not null,
  data jsonb not null,
  saved_at timestamptz not null,
  primary key (user_id, rev)
);

alter table public.aligner_records enable row level security;
alter table public.aligner_history enable row level security;

revoke all on public.aligner_records, public.aligner_history from anon, authenticated;
grant select, insert (data), update (data) on public.aligner_records to authenticated;
grant select on public.aligner_history to authenticated;

create policy "read own" on public.aligner_records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "insert own" on public.aligner_records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "update own" on public.aligner_records for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "read own" on public.aligner_history for select to authenticated
  using ((select auth.uid()) = user_id);

-- rev는 서버만 올립니다. 앱은 마지막으로 본 rev와 같을 때만 덮어씁니다.
create function public.aligner_keep_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.rev := old.rev + 1;
  new.updated_at := now();
  insert into public.aligner_history (user_id, rev, data, saved_at)
    values (old.user_id, old.rev, old.data, old.updated_at);
  delete from public.aligner_history h
    where h.user_id = old.user_id
      and h.saved_at < now() - interval '7 days'
      and exists (
        select 1 from public.aligner_history l
        where l.user_id = h.user_id and l.rev > h.rev
          and (l.saved_at at time zone 'Asia/Seoul')::date = (h.saved_at at time zone 'Asia/Seoul')::date
      );
  return new;
end $$;
revoke execute on function public.aligner_keep_history() from public, anon, authenticated;

create trigger aligner_keep_history before update on public.aligner_records
  for each row execute function public.aligner_keep_history();

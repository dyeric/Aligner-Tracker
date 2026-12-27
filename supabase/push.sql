-- Aligner Tracker 알림. schema.sql을 실행한 프로젝트에서 실행합니다. 다시 실행해도 괜찮습니다.
-- 1분마다 뺀 지 정해 둔 시간이 된 사람이 있는지 보고, 있을 때만 Edge Function(aligner-push)을 부릅니다.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- 알림에 서명하는 키. 비밀 키는 함수가 처음 불릴 때 만들어 여기에만 둡니다. 앱에서는 읽을 수 없습니다.
create table if not exists public.aligner_push_keys (
  id boolean primary key default true check (id),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  pub text,
  priv jsonb
);
insert into public.aligner_push_keys default values on conflict do nothing;

-- 알림을 켠 기기: 한 대에 한 줄. sent_at은 마지막으로 알림을 보낸 시각입니다.
create table if not exists public.aligner_push (
  endpoint text primary key check (octet_length(endpoint) < 2000 and endpoint ~
    '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  after_min int not null default 60 check (after_min between 10 and 720),
  sent_at timestamptz
);
create index if not exists aligner_push_user on public.aligner_push (user_id);

alter table public.aligner_push_keys enable row level security;
alter table public.aligner_push enable row level security;
revoke all on public.aligner_push_keys, public.aligner_push from anon, authenticated;

-- 앱이 부르는 함수 셋. 로그인한 사람만 부를 수 있습니다.
create or replace function public.aligner_push_key() returns text
language sql stable security definer set search_path = '' as $$
  select pub from public.aligner_push_keys
$$;

-- 같은 기기에서 계정을 바꾸면 새 계정의 것이 됩니다. 시간만 바꿀 때는 sent_at을 두어 같은 알림이 또 가지 않습니다.
create or replace function public.aligner_push_on(p_endpoint text, p_p256dh text, p_auth text, p_min int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  insert into public.aligner_push as p (endpoint, user_id, p256dh, auth, after_min)
    values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_min)
    on conflict (endpoint) do update set
      sent_at = case when p.user_id = excluded.user_id then p.sent_at end,
      user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, after_min = excluded.after_min;
  return true;
end $$;

create or replace function public.aligner_push_off(p_endpoint text) returns boolean
language sql security definer set search_path = '' as $$
  delete from public.aligner_push where endpoint = p_endpoint and user_id = auth.uid();
  select true;
$$;

-- 지금 알림을 보낼 기기. 빼고 있는 기록(e가 null)의 뺀 시각에서 after_min이 지났고, 뺀 뒤로 아직 보내지 않은 기기만 고릅니다.
-- 30분 넘게 늦었으면 보내지 않습니다(오래 빼고 있다가 알림을 켰거나, 인터넷이 끊겼다가 늦게 저장된 경우).
create or replace function public.aligner_push_due() returns table (endpoint text, out_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.endpoint, x.out_at from (
    select p.endpoint, p.after_min, p.sent_at, to_timestamp((jsonb_path_query_first(r.data,
      '$.outs[*] ? (@.e == null && @.s.type() == "number" && @.s > 0 && @.s < 4000000000000).s') #>> '{}')::float8 / 1000) as out_at
    from public.aligner_push p join public.aligner_records r on r.user_id = p.user_id
  ) x
  where now() >= x.out_at + make_interval(mins => x.after_min)
    and now() < x.out_at + make_interval(mins => x.after_min + 30)
    and (x.sent_at is null or x.sent_at < x.out_at)
$$;

-- Edge Function이 부르는 함수 셋. 보낼 기기를 가져가면서 바로 보낸 것으로 적어 두 번 보내지 않습니다.
create or replace function public.aligner_push_take(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k public.aligner_push_keys; items jsonb := '[]';
begin
  select * into k from public.aligner_push_keys where secret = p_secret;
  if not found then return null; end if;
  if k.pub is not null then
    with t as (
      update public.aligner_push p set sent_at = now() from public.aligner_push_due() d
      where p.endpoint = d.endpoint and (p.sent_at is null or p.sent_at < d.out_at)
      returning p.endpoint, p.p256dh, p.auth, floor(extract(epoch from now() - d.out_at) / 60)::int as mins
    ) select coalesce(jsonb_agg(to_jsonb(t)), '[]') into items from t;
  end if;
  return jsonb_build_object('pub', k.pub, 'priv', k.priv, 'items', items);
end $$;

create or replace function public.aligner_push_init(p_secret text, p_pub text, p_priv jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.aligner_push_keys set pub = p_pub, priv = p_priv where secret = p_secret and pub is null
$$;

-- 보내지 못한 기기: 없어진 기기(gone)는 지우고, 잠깐 실패했으면 다음 1분에 다시 보냅니다.
create or replace function public.aligner_push_fail(p_endpoint text, p_gone boolean) returns void
language sql security definer set search_path = '' as $$
  delete from public.aligner_push where endpoint = p_endpoint and p_gone;
  update public.aligner_push set sent_at = null where endpoint = p_endpoint and not p_gone;
$$;

-- 1분마다: 서명 키가 아직 없거나 보낼 기기가 있을 때만 함수를 부릅니다.
create or replace function public.aligner_push_tick() returns void
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://utvituoheatjrxdmrole.supabase.co/functions/v1/aligner-push',
    headers := jsonb_build_object('content-type', 'application/json', 'x-aligner-secret', k.secret),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
  from public.aligner_push_keys k
  where k.pub is null or exists (select 1 from public.aligner_push_due())
$$;

revoke execute on function public.aligner_push_key(), public.aligner_push_on(text, text, text, int), public.aligner_push_off(text),
  public.aligner_push_due(), public.aligner_push_take(text), public.aligner_push_init(text, text, jsonb),
  public.aligner_push_fail(text, boolean), public.aligner_push_tick() from public, anon, authenticated;
grant execute on function public.aligner_push_key(), public.aligner_push_on(text, text, text, int), public.aligner_push_off(text) to authenticated;
grant execute on function public.aligner_push_take(text), public.aligner_push_init(text, text, jsonb), public.aligner_push_fail(text, boolean) to service_role;

select cron.schedule('aligner-push', '* * * * *', 'select public.aligner_push_tick()');
-- 1분마다 도는 기록이 쌓이지 않게 이틀이 지난 것은 지웁니다.
select cron.schedule('aligner-push-clean', '17 18 * * *', $$delete from cron.job_run_details where end_time < now() - interval '2 days'$$);

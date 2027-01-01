-- Aligner Tracker 워치 기록. schema.sql을 실행한 프로젝트에서 실행합니다. 다시 실행해도 괜찮습니다.
-- 애플 워치의 단축어가 연결 코드를 보내면 빼기와 끼기를 번갈아 기록합니다. 코드로는 이것만 할 수 있고 기록을 읽거나 지울 수 없습니다.

-- 한 사람에 코드 하나. 코드는 만들 때 한 번만 알려 주고 여기에는 해시만 둡니다.
create table if not exists public.aligner_watch_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  hash bytea not null unique,
  used_at timestamptz,
  said text
);
alter table public.aligner_watch_codes enable row level security;
revoke all on public.aligner_watch_codes from anon, authenticated;

-- 앱이 부르는 함수 셋. 로그인한 사람만 부를 수 있습니다. info의 mine은 이 폰에 있는 코드가 지금 쓰는 코드인지입니다. 새로 만들면 전에 쓰던 코드는 바로 막힙니다.
create or replace function public.aligner_watch_on() returns text
language plpgsql security definer set search_path = '' as $$
declare c text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'login required'; end if;
  insert into public.aligner_watch_codes (user_id, hash) values (auth.uid(), sha256(convert_to(c, 'UTF8')))
    on conflict (user_id) do update set hash = excluded.hash, used_at = null, said = null;
  return c;
end $$;

create or replace function public.aligner_watch_off() returns boolean
language sql security definer set search_path = '' as $$
  delete from public.aligner_watch_codes where user_id = auth.uid();
  select true;
$$;

create or replace function public.aligner_watch_info(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('on', count(*) > 0,
    'mine', coalesce(bool_or(hash = sha256(convert_to(p_code, 'UTF8'))), false), 'used', floor(extract(epoch from max(used_at)) * 1000))
  from public.aligner_watch_codes where user_id = auth.uid()
$$;

-- 단축어가 부르는 함수. 빼고 있으면 낀 것으로, 끼고 있으면 뺀 것으로 기록하고 워치에 보여 줄 말(msg)을 돌려줍니다.
-- 답이 늦어 이어서 또 누른 경우를 위해, 10초 안에 다시 오면 기록하지 않고 앞의 말을 그대로 돌려줍니다.
create or replace function public.aligner_watch(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  w public.aligner_watch_codes; d jsonb; i int; s bigint; m bigint; t text;
  n bigint := floor(extract(epoch from clock_timestamp()) * 1000);
begin
  select * into w from public.aligner_watch_codes where hash = sha256(convert_to(trim(code), 'UTF8')) for update;
  if not found then return jsonb_build_object('msg', '연결 코드가 맞지 않아요. 앱 설정에서 워치를 다시 연결해 주세요.'); end if;
  if w.used_at > clock_timestamp() - interval '10 seconds' then return jsonb_build_object('msg', w.said); end if;
  select data into d from public.aligner_records where user_id = w.user_id for update;
  if d is null or jsonb_typeof(d -> 'outs') is distinct from 'array' then
    return jsonb_build_object('msg', '서버에 기록이 없어요. 앱에서 먼저 시작해 주세요.');
  end if;
  select o.k - 1, (o.v ->> 's')::numeric into i, s
    from jsonb_array_elements(d -> 'outs') with ordinality o (v, k) where o.v -> 'e' = 'null' order by o.k limit 1;
  if i is null then
    -- 폰 시계가 조금 빨라도 앞 기록과 겹치지 않게 합니다.
    select greatest(n, max((v ->> 'e')::numeric)) into n from jsonb_array_elements(d -> 'outs') v;
    d := jsonb_set(d, '{outs}', (d -> 'outs') || jsonb_build_object('s', n, 'e', null));
    t := to_char(to_timestamp(n / 1000) at time zone 'Asia/Seoul', 'HH24:MI') || '에 뺐어요';
  else
    n := greatest(n, s + 1000);
    d := jsonb_set(d, array['outs', i::text, 'e'], to_jsonb(n));
    m := (n - s) / 60000;
    t := to_char(to_timestamp(n / 1000) at time zone 'Asia/Seoul', 'HH24:MI') || '에 꼈어요. '
      || case when m < 1 then (n - s) / 1000 || '초' when m < 60 then m || '분'
         else m / 60 || '시간' || case when m % 60 > 0 then ' ' || m % 60 || '분' else '' end end || ' 뺐어요';
  end if;
  update public.aligner_records set data = d where user_id = w.user_id;
  update public.aligner_watch_codes c set used_at = clock_timestamp(), said = t where c.user_id = w.user_id;
  return jsonb_build_object('msg', t);
end $$;

revoke execute on function public.aligner_watch_on(), public.aligner_watch_off(), public.aligner_watch_info(text), public.aligner_watch(text)
  from public, anon, authenticated;
grant execute on function public.aligner_watch_on(), public.aligner_watch_off(), public.aligner_watch_info(text) to authenticated;
grant execute on function public.aligner_watch(text) to anon;

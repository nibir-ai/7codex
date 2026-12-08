-- Self-contained backend helpers for 7codex.
-- Replaces the Margin-project RPCs (margin_reserve, margin_cache_get/set,
-- margin_delete_begin) that the Edge functions previously depended on.

create table if not exists public.codex_cache (
  cache_key text primary key,
  value jsonb not null,
  expires_at timestamptz not null
);
alter table public.codex_cache enable row level security;
revoke all on public.codex_cache from anon, authenticated;

create table if not exists public.codex_quota (
  owner_key text not null,
  category text not null,
  day date not null,
  month date not null,
  day_count integer not null default 0,
  month_count integer not null default 0,
  primary key (owner_key, category, day, month)
);
alter table public.codex_quota enable row level security;
revoke all on public.codex_quota from anon, authenticated;

-- Reserve one unit against per-owner day/month caps plus a shared day cap.
-- Returns true when allowed. day_cap is the shared (all owners) daily ceiling.
create or replace function public.codex_reserve(
  p_owner_key text, p_category text, p_day_cap integer, p_month_cap integer, p_owner_cap integer
) returns boolean language plpgsql security definer set search_path = '' as $body$
declare
  today date := (now() at time zone 'utc')::date;
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
  q public.codex_quota%rowtype;
  shared_today integer;
begin
  if p_owner_key is null or p_category is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner_key || ':' || p_category, 7412));
  select * into q from public.codex_quota
   where public.codex_quota.owner_key = p_owner_key
     and public.codex_quota.category = p_category
     and public.codex_quota.day = today and public.codex_quota.month = this_month;
  if found then
    if q.day_count >= p_owner_cap or q.month_count >= p_month_cap then return false; end if;
  end if;
  select coalesce(sum(public.codex_quota.day_count), 0) into shared_today from public.codex_quota
   where public.codex_quota.category = p_category and public.codex_quota.day = today;
  if shared_today >= p_day_cap then return false; end if;
  insert into public.codex_quota (owner_key, category, day, month, day_count, month_count)
  values (p_owner_key, p_category, today, this_month, 1, 1)
  on conflict (owner_key, category, day, month)
  do update set day_count = public.codex_quota.day_count + 1,
                month_count = public.codex_quota.month_count + 1;
  return true;
end $body$;
revoke all on function public.codex_reserve(text, text, integer, integer, integer) from public, anon, authenticated;

create or replace function public.codex_cache_get(cache_key text)
returns jsonb language plpgsql security definer set search_path = '' as $body$
#variable_conflict use_column
declare v jsonb;
begin
  select value into v from public.codex_cache
   where codex_cache.cache_key = cache_key and expires_at > now();
  return v;
end $body$;
revoke all on function public.codex_cache_get(text) from public, anon, authenticated;

create or replace function public.codex_cache_set(cache_key text, value jsonb, ttl integer)
returns void language plpgsql security definer set search_path = '' as $body$
#variable_conflict use_column
begin
  insert into public.codex_cache (cache_key, value, expires_at)
  values (cache_key, value, now() + make_interval(secs => greatest(ttl, 0)))
  on conflict (cache_key) do update
    set value = excluded.value, expires_at = excluded.expires_at;
end $body$;
revoke all on function public.codex_cache_set(text, jsonb, integer) from public, anon, authenticated;

-- Account deletion gate: the caller's newest auth session must have been
-- authenticated within the last 10 minutes (requires a recent sign-in).
create or replace function public.codex_delete_begin(owner_id uuid, session_uuid uuid)
returns boolean language plpgsql security definer set search_path = '' as $body$
#variable_conflict use_column
declare last_auth timestamptz;
begin
  if owner_id is null or session_uuid is null then return false; end if;
  select max(created_at) into last_auth from auth.sessions
   where auth.sessions.id = session_uuid and auth.sessions.user_id = owner_id;
  if last_auth is null then
    select max(created_at) into last_auth from auth.sessions where auth.sessions.user_id = owner_id;
  end if;
  return last_auth is not null and last_auth > now() - interval '10 minutes';
end $body$;
revoke all on function public.codex_delete_begin(uuid, uuid) from public, anon, authenticated;

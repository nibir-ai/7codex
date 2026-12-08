-- Each changed book, note, reading day or preference travels independently.
create sequence if not exists public.codex_revision;
create table if not exists public.codex_items (
  owner uuid not null references auth.users(id) on delete cascade,
  entity text not null check (length(entity) between 1 and 180),
  value jsonb,
  revision bigint not null default nextval('public.codex_revision'),
  primary key (owner, entity),
  check (value is null or pg_column_size(value) <= 4194304)
);
create index if not exists codex_incremental_sync on public.codex_items(owner, revision);
alter table public.codex_items enable row level security;
revoke all on public.codex_items from anon, authenticated;
grant select on public.codex_items to authenticated;
revoke all on sequence public.codex_revision from public, anon, authenticated;

do $policy$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='codex_items' and policyname='Readers see their own items') then
    create policy "Readers see their own items" on public.codex_items for select to authenticated using (owner=(select auth.uid()));
  end if;
end $policy$;

create or replace function public.codex_write_item(item text, previous bigint, content jsonb)
returns jsonb language plpgsql security definer set search_path='' as $body$
declare
  reader uuid := auth.uid();
  existing public.codex_items%rowtype;
begin
  if reader is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if previous is null or previous<0 or item is null or
     item !~ '^(book:97(8|9[1-9])[0-9]{10}|note:[a-fA-F0-9-]{36}|day:[0-9]{4}-[0-9]{2}-[0-9]{2}:97(8|9[1-9])[0-9]{10}|prefs:(goal|accent|motion|haptics|market|tasteGenres|tastePace|tasteMood|tasteAuthors|tasteAvoid|tasteAt)|profile:name)$'
     or octet_length(content::text)>4194304 then
    raise exception 'Invalid library item' using errcode='22023';
  end if;
  -- Serialize writes per reader, including the first write to a new key.
  perform pg_advisory_xact_lock(hashtextextended(reader::text, 7411));
  select * into existing from public.codex_items where owner=reader and entity=item;
  if existing.revision is not null and existing.value is not distinct from content then
    return jsonb_build_object('revision',existing.revision,'conflict',false);
  end if;
  if coalesce(existing.revision,0)<>previous then
    return jsonb_build_object('revision',coalesce(existing.revision,0),'conflict',true,'value',existing.value);
  end if;
  insert into public.codex_items(owner,entity,value) values(reader,item,content)
    on conflict (owner,entity) do update set value=excluded.value, revision=excluded.revision
    returning * into existing;
  return jsonb_build_object('revision',existing.revision,'conflict',false);
end $body$;
revoke all on function public.codex_write_item(text,bigint,jsonb) from public, anon;
grant execute on function public.codex_write_item(text,bigint,jsonb) to authenticated;


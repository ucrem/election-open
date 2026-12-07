create schema editorial_programs;
revoke all on schema editorial_programs from public, anon, authenticated;

create table editorial_programs.revisions (
  record_id text not null,
  revision integer not null check (revision > 0),
  state text not null check (state in ('draft', 'verified', 'published')),
  record jsonb not null check (jsonb_typeof(record) = 'object' and record ? 'id' and record ->> 'id' = record_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (record_id, revision)
);
alter table editorial_programs.revisions enable row level security;
create index program_published_revision
  on editorial_programs.revisions (record_id, revision desc) where state = 'published';

create table editorial_programs.source_checks (
  id text primary key,
  label text not null,
  url text not null,
  digest text,
  checked_at timestamptz not null default now(),
  outstanding text check (outstanding in ('changed', 'unavailable')),
  detail text not null default ''
);
alter table editorial_programs.source_checks enable row level security;

create function public.program_catalog()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('schemaVersion', 1, 'country', 'IT', 'records',
    coalesce(jsonb_agg(item.record order by item.record_id), '[]'::jsonb))
  from (
    select distinct on (record_id) record_id, record
    from editorial_programs.revisions where state = 'published'
    order by record_id, revision desc
  ) item;
$$;

create function public.program_editorial_workspace()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'revisions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'record', record, 'revision', revision, 'status', state, 'updatedAt', updated_at
      ) order by record_id, revision desc) from editorial_programs.revisions
    ), '[]'::jsonb),
    'signals', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'label', label, 'url', url, 'status', outstanding, 'checkedAt', checked_at, 'detail', detail
      ) order by checked_at desc) from editorial_programs.source_checks where outstanding is not null
    ), '[]'::jsonb)
  );
$$;

create function public.seed_program_catalog(p_catalog jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  changes integer;
begin
  if jsonb_typeof(p_catalog -> 'records') is distinct from 'array' or p_catalog ->> 'country' is distinct from 'IT' then
    raise exception 'Invalid catalog' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('program-catalog-seed', 0));
  insert into editorial_programs.revisions (record_id, revision, state, record)
  select item ->> 'id', 1, 'published', item
  from jsonb_array_elements(p_catalog -> 'records') item
  on conflict (record_id, revision) do nothing;
  get diagnostics changes = row_count;
  return changes;
end;
$$;

create function public.edit_program_record(p_action text, p_id text, p_revision integer, p_record jsonb default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  latest editorial_programs.revisions;
  next_revision integer;
begin
  if p_id is null or p_id !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_id) > 80 then
    raise exception 'Invalid record ID' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('program-record:' || p_id, 0));
  select * into latest from editorial_programs.revisions
  where record_id = p_id order by revision desc limit 1;
  if coalesce(latest.revision, 0) is distinct from p_revision then
    raise exception 'The current revision has changed' using errcode = '40001';
  end if;

  if p_action = 'save' then
    if p_record ->> 'id' is distinct from p_id then
      raise exception 'Invalid record contents' using errcode = '22023';
    end if;
    if latest.state = 'draft' and latest.record = p_record then
      return latest.revision;
    end if;
    next_revision := coalesce(latest.revision, 0) + 1;
    insert into editorial_programs.revisions(record_id, revision, state, record)
    values (p_id, next_revision, 'draft', p_record);
    return next_revision;
  elsif (p_action = 'verify' and latest.state = 'draft') or
        (p_action = 'publish' and latest.state = 'verified') then
    update editorial_programs.revisions set
      state = case when p_action = 'verify' then 'verified' else 'published' end,
      updated_at = clock_timestamp()
    where record_id = p_id and revision = p_revision;
    return p_revision;
  end if;
  raise exception 'Invalid editorial transition' using errcode = '22023';
end;
$$;

create function public.report_program_source(p_id text, p_label text, p_url text, p_digest text, p_failure text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into editorial_programs.source_checks as previous (id, label, url, digest, outstanding, detail)
  values (p_id, p_label, p_url, p_digest, case when p_failure is not null then 'unavailable' end, coalesce(p_failure, ''))
  on conflict (id) do update set
    label = excluded.label,
    url = excluded.url,
    digest = coalesce(excluded.digest, previous.digest),
    checked_at = clock_timestamp(),
    outstanding = case
      when excluded.outstanding = 'unavailable' and previous.outstanding = 'changed' then 'changed'
      when excluded.outstanding = 'unavailable' then 'unavailable'
      when previous.digest is not null and excluded.digest <> previous.digest then 'changed'
      when previous.outstanding = 'changed' then 'changed'
      else null
    end,
    detail = case
      when excluded.outstanding = 'unavailable' and previous.outstanding = 'changed' then previous.detail
      when excluded.outstanding = 'unavailable' then excluded.detail
      when previous.digest is not null and excluded.digest <> previous.digest then 'Il contenuto della fonte è cambiato.'
      when previous.outstanding = 'changed' then previous.detail
      else ''
    end;
end;
$$;

create function public.resolve_program_source(p_id text, p_checked_at timestamptz)
returns boolean language sql security definer set search_path = '' as $$
  with updated as (
    update editorial_programs.source_checks set outstanding = null, detail = ''
    where id = p_id and checked_at = p_checked_at and outstanding is not null
    returning 1
  ) select exists (select from updated);
$$;

revoke all on function public.program_catalog(), public.program_editorial_workspace(),
  public.seed_program_catalog(jsonb), public.edit_program_record(text, text, integer, jsonb),
  public.report_program_source(text, text, text, text, text),
  public.resolve_program_source(text, timestamptz) from public, anon, authenticated;
grant execute on function public.program_catalog(), public.program_editorial_workspace(),
  public.seed_program_catalog(jsonb), public.edit_program_record(text, text, integer, jsonb),
  public.report_program_source(text, text, text, text, text),
  public.resolve_program_source(text, timestamptz) to service_role;

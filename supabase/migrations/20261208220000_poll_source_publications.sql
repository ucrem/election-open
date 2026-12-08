create table poll_data.source_publications (
  source text not null check (source in ('swg', 'la7')),
  survey_date date not null,
  first_seen_at timestamptz not null default now(),
  checked_at timestamptz not null,
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  primary key (source, survey_date)
);

create table poll_data.source_checks (
  source text primary key check (source in ('swg', 'la7')),
  checked_at timestamptz not null,
  error text
);

alter table poll_data.source_publications enable row level security;
alter table poll_data.source_checks enable row level security;

create function public.save_poll_source_check(
  p_source text, p_checked_at timestamptz, p_reports jsonb, p_error text default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into poll_data.source_publications as previous (source, survey_date, checked_at, record)
  select p_source, (item ->> 'surveyDate')::date, p_checked_at, jsonb_strip_nulls(item)
  from jsonb_array_elements(p_reports) item
  on conflict (source, survey_date) do update
    set checked_at = excluded.checked_at, record = previous.record || excluded.record
    where excluded.checked_at >= previous.checked_at;

  insert into poll_data.source_checks as previous (source, checked_at, error)
  values (p_source, p_checked_at, p_error)
  on conflict (source) do update
    set checked_at = excluded.checked_at, error = excluded.error
    where excluded.checked_at >= previous.checked_at;
end;
$$;

create function public.admin_poll_sources()
returns jsonb language sql stable security definer set search_path = '' as $$
  with workspace as (select public.admin_poll_datasets() as data),
  review as (select data -> 'review' as data from workspace),
  published as (
    select item
    from workspace, jsonb_array_elements(
      coalesce(data #> '{current,polls}', '[]'::jsonb) ||
      coalesce(data #> '{history,polls}', '[]'::jsonb)
    ) item
  ),
  deposits as (
    select (item ->> 'documentId')::bigint as id, item ->> 'fieldworkEnd' as fieldwork_end, true as published
    from published
    where item ->> 'pollster' = 'SWG' and item ->> 'commissioner' = 'La7'
      and item ->> 'questionType' = 'party-vote-in-coalition-scenario'
    union
    select (item ->> 'documentId')::bigint, item ->> 'fieldworkEnd',
      exists (select 1 from poll_data.local_poll_history as h
              where h.document_id = (item ->> 'documentId')::bigint)
    from review, jsonb_array_elements(coalesce(data -> 'deposits', '[]'::jsonb)) item
    where item ->> 'sourceSeries' = 'swg-la7-national'
  ),
  waves as (
    select survey_date, jsonb_agg(record || jsonb_build_object(
      'source', source, 'firstSeenAt', first_seen_at
    ) order by first_seen_at, source) as publications
    from poll_data.source_publications
    group by survey_date
    order by survey_date desc limit 60
  )
  select jsonb_build_object(
    'checks', coalesce((select jsonb_agg(jsonb_build_object(
      'source', source, 'checkedAt', checked_at, 'error', error
    ) order by source) from poll_data.source_checks), '[]'::jsonb),
    'archive', (select coalesce(data -> 'sourceArchiveCheck', jsonb_build_object(
      'checkedAt', null, 'latestDepositOn', null, 'complete', null
    )) from review),
    'waves', coalesce((select jsonb_agg(jsonb_build_object(
      'surveyDate', wave.survey_date, 'publications', wave.publications,
      'deposits', coalesce((select jsonb_agg(jsonb_build_object(
        'id', matched.id, 'published', matched.published
      ) order by matched.id) from (
        select id, bool_or(published) as published from deposits
        where fieldwork_end = wave.survey_date::text group by id
      ) matched), '[]'::jsonb)
    ) order by wave.survey_date desc) from waves wave), '[]'::jsonb)
  );
$$;

revoke all on function public.save_poll_source_check(text, timestamptz, jsonb, text), public.admin_poll_sources()
  from public, anon, authenticated;
grant execute on function public.save_poll_source_check(text, timestamptz, jsonb, text), public.admin_poll_sources()
  to service_role;

create table poll_data.source_series (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  author text not null,
  commissioner text not null,
  media text
);
alter table poll_data.source_series enable row level security;

insert into poll_data.source_series (id, author, commissioner)
values ('swg-la7-national', 'SWG(SPA)?', 'LA7');

alter table poll_data.source_publications
  drop constraint source_publications_source_check,
  add constraint source_publications_source_check check (source ~ '^[a-z0-9-]+$');
alter table poll_data.source_checks
  drop constraint source_checks_source_check,
  add constraint source_checks_source_check check (source ~ '^[a-z0-9-]+$');

update poll_data.source_publications
set record = record || '{"series":"swg-la7-national"}'
where source in ('swg', 'la7') and not record ? 'series';

create function public.configure_poll_source_series(p_series jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into poll_data.source_series (id, author, commissioner, media)
  select id, author, commissioner, media
  from jsonb_to_recordset(p_series) as config(id text, author text, commissioner text, media text)
  on conflict (id) do update
  set author = excluded.author, commissioner = excluded.commissioner, media = excluded.media;
$$;

revoke all on function public.configure_poll_source_series(jsonb) from public, anon, authenticated;
grant execute on function public.configure_poll_source_series(jsonb) to service_role;

create function poll_data.source_archive_key(value text)
returns text language sql immutable strict as $$
  select regexp_replace(
    upper(translate(value, 'àáèéìíòóùúÿÀÁÈÉÌÍÒÓÙÚŸ', 'aaeeiioouuyAAEEIIOOUUY')),
    '[^A-Z0-9]', '', 'g'
  );
$$;

create function poll_data.poll_source_deposits()
returns table (id bigint, series text, fieldwork_end text, published_on text, published boolean)
language sql stable set search_path = '' as $$
  with workspace as (select public.admin_poll_datasets() as data),
  review as (select data -> 'review' as data from workspace),
  published as (
    select item from workspace, jsonb_array_elements(
      coalesce(data #> '{current,polls}', '[]'::jsonb) ||
      coalesce(data #> '{history,polls}', '[]'::jsonb)
    ) item
    union
    select extraction.payload -> 'poll'
    from poll_data.local_poll_history history
    join poll_data.national_vote_extractions extraction
      using (document_id, pdf_digest)
  ),
  documents as (
    select (item ->> 'documentId')::bigint as id, config.id as series,
      item ->> 'fieldworkEnd' as fieldwork_end, item ->> 'publishedAt' as published_on, true as published
    from published join poll_data.source_series config
      on poll_data.source_archive_key(item ->> 'pollster') ~ ('^(' || config.author || ')$')
      and poll_data.source_archive_key(item ->> 'commissioner') ~ ('^(' || config.commissioner || ')$')
      and (config.media is null or poll_data.source_archive_key(item ->> 'commissioner') ~ config.media)
    where item ->> 'questionType' in ('party-vote', 'party-vote-in-coalition-scenario')
    union all
    select (item ->> 'documentId')::bigint, item ->> 'sourceSeries',
      item ->> 'fieldworkEnd', item ->> 'publishedAt',
      exists (select 1 from poll_data.local_poll_history as h
              where h.document_id = (item ->> 'documentId')::bigint)
    from review
    cross join lateral jsonb_array_elements(coalesce(data -> 'deposits', '[]'::jsonb)) item
    join poll_data.source_series config on config.id = item ->> 'sourceSeries'
      and poll_data.source_archive_key(item ->> 'pollster') ~ ('^(' || config.author || ')$')
      and poll_data.source_archive_key(item ->> 'commissioner') ~ ('^(' || config.commissioner || ')$')
  )
  select d.id, d.series, d.fieldwork_end, d.published_on, bool_or(d.published)
  from documents d
  group by d.id, d.series, d.fieldwork_end, d.published_on;
$$;

revoke all on function poll_data.poll_source_deposits() from public, anon, authenticated;

create or replace function public.admin_poll_sources()
returns jsonb language sql stable security definer set search_path = '' as $$
  with review as (select public.admin_poll_datasets()->'review' as data),
  deposits as (select * from poll_data.poll_source_deposits()),
  observed as (
    select source, first_seen_at, record, record ->> 'series' as series,
      coalesce(record ->> 'publishedOn', left(record ->> 'publishedAt', 10)) as published_on,
      coalesce(record ->> 'fieldworkEnd',
        case when source in ('swg', 'la7') then survey_date::text end) as fieldwork_end,
      survey_date, checked_at
    from poll_data.source_publications
  ),
  observations as (
    select distinct on (source, record ->> 'url', published_on) *
    from observed
    order by source, record ->> 'url', published_on, checked_at desc, (fieldwork_end is not null) desc
  ),
  candidates as (
    select observation.*,
      coalesce(matched.wave_date::date, observation.survey_date) as wave_date,
      coalesce(matched.deposits, '[]'::jsonb) as deposits
    from observations observation
    left join lateral (
      select case when count(distinct deposit.id) = 1 then min(deposit.fieldwork_end) end as wave_date,
        jsonb_agg(distinct jsonb_build_object('id', deposit.id, 'published', deposit.published)) as deposits
      from deposits deposit
      where deposit.series = observation.series
        and (deposit.fieldwork_end = observation.fieldwork_end
          or (observation.fieldwork_end is null and deposit.published_on = observation.published_on))
    ) matched on true
  ),
  deduplicated as (
    select distinct on (series, wave_date, source) *
    from candidates
    order by series, wave_date, source, (record ? 'results') desc, first_seen_at
  ),
  waves as (
    select series, wave_date, jsonb_agg(record || jsonb_build_object(
      'source', source, 'firstSeenAt', first_seen_at
    ) order by first_seen_at, source) as publications
    from deduplicated
    group by series, wave_date
    order by wave_date desc, series limit 200
  ),
  wave_deposits as (
    select series, wave_date, (item ->> 'id')::bigint as id, bool_or((item ->> 'published')::boolean) as published
    from candidates, jsonb_array_elements(deposits) item
    group by series, wave_date, id
  )
  select jsonb_build_object(
    'checks', coalesce((select jsonb_agg(jsonb_build_object(
      'source', source, 'checkedAt', checked_at, 'error', error
    ) order by source) from poll_data.source_checks), '[]'::jsonb),
    'archive', (select coalesce(data -> 'sourceArchiveCheck', jsonb_build_object(
      'checkedAt', null, 'latestDepositOn', null, 'complete', null
    )) from review),
    'waves', coalesce((select jsonb_agg(jsonb_build_object(
      'series', wave.series,
      'surveyDate', wave.wave_date,
      'publications', wave.publications,
      'deposits', coalesce((select jsonb_agg(jsonb_build_object(
        'id', matched.id, 'published', matched.published
      ) order by matched.id) from wave_deposits matched
      where matched.series = wave.series and matched.wave_date = wave.wave_date), '[]'::jsonb)
    ) order by wave.wave_date desc, wave.series) from waves wave), '[]'::jsonb)
  );
$$;

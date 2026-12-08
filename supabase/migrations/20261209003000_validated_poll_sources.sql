create table poll_data.validated_source_polls (
  id bigint generated always as identity primary key,
  series text not null references poll_data.source_series(id),
  survey_date date not null,
  publication jsonb not null check (jsonb_typeof(publication) = 'object'),
  poll jsonb not null check (jsonb_typeof(poll) = 'object'),
  validated_at timestamptz not null default now(),
  validated_by uuid not null,
  unique (series, survey_date)
);
alter table poll_data.validated_source_polls enable row level security;

create function public.validate_poll_source(
  p_series text, p_survey_date date, p_publication jsonb, p_poll jsonb, p_actor uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from survey_data.administrators where user_id = p_actor)
    or p_poll ->> 'fieldworkEnd' is distinct from p_survey_date::text
    or p_poll ? 'documentId' or p_poll ? 'pdfSha256' or p_poll ? 'sourcePublication'
    or p_poll -> 'results' is distinct from p_publication -> 'results'
    or p_poll ->> 'publicationUrl' is distinct from p_publication ->> 'url'
    or not exists (
      select 1
      from jsonb_array_elements(public.admin_poll_sources()->'waves') wave
      cross join lateral jsonb_array_elements(wave->'publications') candidate
      where wave->>'series' = p_series and wave->>'surveyDate' = p_survey_date::text
        and candidate @> p_publication
    ) then
    return false;
  end if;

  insert into poll_data.validated_source_polls (series, survey_date, publication, poll, validated_by)
  values (p_series, p_survey_date, p_publication, p_poll, p_actor)
  on conflict (series, survey_date) do update
  set publication = excluded.publication, poll = excluded.poll, validated_by = excluded.validated_by,
      validated_at = excluded.validated_at
  where validated_source_polls.publication is distinct from excluded.publication
     or validated_source_polls.poll is distinct from excluded.poll;
  return true;
end;
$$;

create function public.validated_source_polls()
returns jsonb language sql stable security definer set search_path = '' as $$
  with deposits as (select * from poll_data.poll_source_deposits())
  select coalesce(jsonb_agg(approval.poll || jsonb_build_object(
    'documentId', -approval.id,
    'sourcePublication', jsonb_strip_nulls(jsonb_build_object(
      'series', approval.series, 'channel', approval.publication->>'source',
      'validatedAt', approval.validated_at, 'depositId', matched.deposit_id
    ))
  ) order by approval.survey_date, approval.id), '[]'::jsonb)
  from poll_data.validated_source_polls approval
  left join lateral (
    select case when count(distinct deposit.id) = 1 then min(deposit.id) end as deposit_id
    from deposits deposit
    where deposit.series = approval.series and deposit.fieldwork_end = approval.survey_date::text
  ) matched on true;
$$;

create function public.site_polling_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select public.published_polling_data() || jsonb_build_object('sources', public.validated_source_polls());
$$;

revoke all on function public.validate_poll_source(text, date, jsonb, jsonb, uuid),
  public.validated_source_polls(), public.site_polling_data() from public, anon, authenticated;
grant execute on function public.validate_poll_source(text, date, jsonb, jsonb, uuid),
  public.validated_source_polls(), public.site_polling_data() to service_role;

alter table poll_data.validated_source_polls add column revoked_at timestamptz;

create table poll_data.source_approval_revocations (
  id bigint generated always as identity primary key,
  approval_id bigint not null references poll_data.validated_source_polls(id),
  validated_at timestamptz not null,
  revoked_at timestamptz not null,
  revoked_by uuid not null,
  reason text not null check (length(btrim(reason)) between 1 and 500)
);
alter table poll_data.source_approval_revocations enable row level security;

create or replace function public.validate_poll_source(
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

  insert into poll_data.validated_source_polls as approval (series, survey_date, publication, poll, validated_by)
  values (p_series, p_survey_date, p_publication, p_poll, p_actor)
  on conflict (series, survey_date) do update
  set publication = excluded.publication, poll = excluded.poll, validated_by = excluded.validated_by,
      validated_at = excluded.validated_at, revoked_at = null
  where approval.revoked_at is not null or approval.publication is distinct from excluded.publication
    or approval.poll is distinct from excluded.poll;
  return true;
end;
$$;

create function public.revoke_poll_source(
  p_series text, p_survey_date date, p_validated_at timestamptz, p_reason text, p_actor uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare approval poll_data.validated_source_polls;
begin
  if p_reason is null or length(btrim(p_reason)) not between 1 and 500
    or not exists (select 1 from survey_data.administrators where user_id = p_actor) then
    return false;
  end if;
  update poll_data.validated_source_polls
  set revoked_at = now()
  where series = p_series and survey_date = p_survey_date
    and validated_at = p_validated_at and revoked_at is null
  returning * into approval;
  if not found then return false; end if;
  insert into poll_data.source_approval_revocations (approval_id, validated_at, revoked_at, revoked_by, reason)
  values (approval.id, approval.validated_at, approval.revoked_at, p_actor, btrim(p_reason));
  return true;
end;
$$;

create or replace function public.validated_source_polls()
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
  ) matched on true
  where approval.revoked_at is null;
$$;

create function public.export_poll_source_approvals()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(approval) - 'id' - 'revoked_at' order by survey_date, series), '[]'::jsonb)
  from poll_data.validated_source_polls approval
  where revoked_at is null;
$$;

create function public.transfer_poll_source_approvals(p_approvals jsonb, p_series jsonb, p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  incoming poll_data.validated_source_polls;
  existing poll_data.validated_source_polls;
  new_count integer := 0;
  present_count integer := 0;
begin
  if jsonb_typeof(p_approvals) is distinct from 'array' or jsonb_array_length(p_approvals) = 0
    or jsonb_typeof(p_series) is distinct from 'array' then
    raise exception 'Missing source approval records' using errcode = '22023';
  end if;
  if (select count(distinct (item->>'series', item->>'survey_date')) from jsonb_array_elements(p_approvals) item)
       <> jsonb_array_length(p_approvals) then
    raise exception 'Duplicate source approvals in transfer' using errcode = '22023';
  end if;

  lock table poll_data.validated_source_polls in share row exclusive mode;
  if p_apply then perform public.configure_poll_source_series(p_series); end if;
  for incoming in select * from jsonb_populate_recordset(null::poll_data.validated_source_polls, p_approvals)
  loop
    if incoming.series is null or incoming.survey_date is null or incoming.validated_at is null
      or incoming.validated_by is null or incoming.id is not null or incoming.revoked_at is not null
      or not exists (select 1 from jsonb_array_elements(p_series) config where config->>'id' = incoming.series)
      or jsonb_typeof(incoming.publication) is distinct from 'object'
      or jsonb_typeof(incoming.poll) is distinct from 'object'
      or coalesce(incoming.publication->>'source', '') !~ '^[a-z0-9-]+$'
      or (incoming.publication->>'firstSeenAt')::timestamptz is null
      or incoming.poll ->> 'fieldworkEnd' is distinct from incoming.survey_date::text
      or incoming.poll ? 'documentId' or incoming.poll ? 'pdfSha256' or incoming.poll ? 'sourcePublication'
      or coalesce(incoming.poll->>'publicationUrl', '') !~ '^https://'
      or incoming.poll->>'publicationUrl' is distinct from incoming.publication->>'url'
      or jsonb_typeof(incoming.poll->'results') is distinct from 'array'
      or jsonb_array_length(incoming.poll->'results') = 0
      or incoming.poll->'results' is distinct from incoming.publication->'results' then
      raise exception 'Invalid approval for % on %', incoming.series, incoming.survey_date using errcode = '22023';
    end if;

    select * into existing from poll_data.validated_source_polls
    where series = incoming.series and survey_date = incoming.survey_date;
    if found then
      if existing.revoked_at is not null or
        (existing.publication, existing.poll, existing.validated_at, existing.validated_by) is distinct from
        (incoming.publication, incoming.poll, incoming.validated_at, incoming.validated_by) then
        raise exception 'Conflicting approval for % on %', incoming.series, incoming.survey_date using errcode = '23505';
      end if;
      present_count := present_count + 1;
    else
      new_count := new_count + 1;
      if p_apply then
        insert into poll_data.validated_source_polls (series, survey_date, publication, poll, validated_at, validated_by)
        values (incoming.series, incoming.survey_date, incoming.publication, incoming.poll,
          incoming.validated_at, incoming.validated_by);
      end if;
    end if;
    if p_apply then
      insert into poll_data.source_publications (source, survey_date, first_seen_at, checked_at, record)
      values (incoming.publication->>'source', incoming.survey_date,
        (incoming.publication->>'firstSeenAt')::timestamptz, incoming.validated_at,
        (incoming.publication - 'source' - 'firstSeenAt') ||
        jsonb_build_object('series', incoming.series, 'surveyDate', incoming.survey_date))
      on conflict (source, survey_date) do nothing;
    end if;
  end loop;

  return jsonb_build_object('new', new_count, 'alreadyPresent', present_count, 'applied', coalesce(p_apply, false));
end;
$$;

revoke all on function public.revoke_poll_source(text, date, timestamptz, text, uuid),
  public.export_poll_source_approvals(), public.transfer_poll_source_approvals(jsonb, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.revoke_poll_source(text, date, timestamptz, text, uuid),
  public.export_poll_source_approvals(), public.transfer_poll_source_approvals(jsonb, jsonb, boolean)
  to service_role;

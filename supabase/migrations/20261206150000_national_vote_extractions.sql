create table poll_data.national_vote_extractions (
  document_id bigint not null,
  pdf_digest text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  prepared_at timestamptz not null default clock_timestamp(),
  primary key (document_id, pdf_digest),
  foreign key (document_id, pdf_digest)
    references poll_data.review_decisions (document_id, pdf_digest),
  check (coalesce(payload ->> 'documentId' = document_id::text, false)),
  check (coalesce(payload ->> 'pdfSha256' = pdf_digest, false)),
  check (coalesce(payload ->> 'status' in ('ready', 'duplicate', 'incomplete'), false)),
  check (case when payload ->> 'status' = 'ready' then coalesce(
    payload #>> '{poll,documentId}' = document_id::text
    and payload #>> '{poll,pdfSha256}' = pdf_digest
    and payload #>> '{poll,questionType}' = 'party-vote'
    and jsonb_typeof(payload #> '{poll,results}') = 'array'
    and payload ->> 'averagePolicy' in ('eligible', 'requires-review', 'excluded'),
    false
  ) else not (payload ? 'poll') end)
);

alter table poll_data.national_vote_extractions enable row level security;

create function public.save_admin_national_vote_extractions(p_entries jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_entries) is distinct from 'array' then
    return false;
  end if;

  lock table poll_data.datasets in share row exclusive mode;

  if exists (
    select 1
    from jsonb_array_elements(p_entries) as candidate
    where not exists (
      select 1
      from jsonb_array_elements(poll_data.workspace_review() -> 'deposits') as deposit
      join poll_data.review_decisions as decision
        on decision.document_id = (deposit ->> 'documentId')::bigint
        and decision.pdf_digest = deposit ->> 'pdfSha256'
      where decision.document_id::text = candidate ->> 'documentId'
        and decision.pdf_digest = candidate ->> 'pdfSha256'
        and decision.decision = 'approved'
        and not poll_data.is_published_document(decision.document_id)
    )
  ) then
    return false;
  end if;

  insert into poll_data.national_vote_extractions (document_id, pdf_digest, payload)
  select (candidate ->> 'documentId')::bigint, candidate ->> 'pdfSha256', candidate
  from jsonb_array_elements(p_entries) as candidate
  on conflict (document_id, pdf_digest) do update
    set payload = excluded.payload,
        prepared_at = excluded.prepared_at
    where national_vote_extractions.payload is distinct from excluded.payload;

  return true;
end;
$$;

create or replace function public.admin_poll_workspace()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with workspace as (select poll_data.workspace_review() as review),
  decisions as (
    select decision.*
    from workspace
    cross join lateral jsonb_array_elements(workspace.review -> 'deposits') as deposit
    join poll_data.review_decisions as decision
      on decision.document_id = (deposit ->> 'documentId')::bigint
      and decision.pdf_digest = deposit ->> 'pdfSha256'
  )
  select public.admin_poll_datasets() || jsonb_build_object(
    'review', workspace.review,
    'decisions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'documentId', document_id, 'pdfSha256', pdf_digest,
        'decision', decision, 'decidedAt', decided_at
      ))
      from decisions
    ), '[]'::jsonb),
    'extractions', coalesce((
      select jsonb_agg(extraction.payload order by extraction.document_id)
      from poll_data.national_vote_extractions as extraction
      join decisions as decision using (document_id, pdf_digest)
      where decision.decision = 'approved'
        and not poll_data.is_published_document(extraction.document_id)
    ), '[]'::jsonb)
  )
  from workspace;
$$;

revoke all on function public.save_admin_national_vote_extractions(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_admin_national_vote_extractions(jsonb) to service_role;

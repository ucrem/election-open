create table poll_data.local_poll_history (
  document_id bigint primary key,
  pdf_digest text not null unique,
  foreign key (document_id, pdf_digest)
    references poll_data.national_vote_extractions (document_id, pdf_digest)
);

alter table poll_data.local_poll_history enable row level security;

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
  ), extractions as (
    select extraction.document_id, extraction.pdf_digest, extraction.payload
    from poll_data.national_vote_extractions as extraction
    join decisions as decision using (document_id, pdf_digest)
    where decision.decision = 'approved'
      and not poll_data.is_published_document(extraction.document_id)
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
      select jsonb_agg(payload order by document_id) from extractions
    ), '[]'::jsonb),
    'archivedDocumentIds', coalesce((
      select jsonb_agg(extraction.document_id order by extraction.document_id)
      from extractions as extraction
      join poll_data.local_poll_history using (document_id, pdf_digest)
      where extraction.payload ->> 'status' = 'ready'
    ), '[]'::jsonb)
  )
  from workspace;
$$;

create function public.archive_admin_national_vote_extractions(p_document_ids bigint[])
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  extractions jsonb;
begin
  lock table poll_data.datasets in share row exclusive mode;

  extractions := public.admin_poll_workspace() -> 'extractions';
  if exists (
    select 1 from unnest(p_document_ids) as requested(id)
    where not exists (
      select 1 from jsonb_array_elements(extractions) as candidate
      where candidate ->> 'documentId' = requested.id::text
        and candidate ->> 'status' = 'ready'
    )
  ) then
    return false;
  end if;

  insert into poll_data.local_poll_history (document_id, pdf_digest)
  select (candidate ->> 'documentId')::bigint, candidate ->> 'pdfSha256'
  from jsonb_array_elements(extractions) as candidate
  where (candidate ->> 'documentId')::bigint = any(p_document_ids)
  on conflict (document_id) do update set pdf_digest = excluded.pdf_digest
    where local_poll_history.pdf_digest is distinct from excluded.pdf_digest;

  return true;
end;
$$;

revoke all on function public.archive_admin_national_vote_extractions(bigint[]) from public, anon, authenticated, service_role;
grant execute on function public.archive_admin_national_vote_extractions(bigint[]) to service_role;

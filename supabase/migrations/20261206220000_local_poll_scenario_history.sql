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
  ), archived as (
    select extraction.document_id, extraction.payload ->> 'status' as status
    from extractions as extraction
    join poll_data.local_poll_history using (document_id, pdf_digest)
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
      select jsonb_agg(document_id order by document_id)
      from archived where status = 'ready'
    ), '[]'::jsonb),
    'archivedScenarioDocumentIds', coalesce((
      select jsonb_agg(document_id order by document_id)
      from archived where status = 'scenarios'
    ), '[]'::jsonb)
  )
  from workspace;
$$;

create or replace function public.review_and_archive_admin_national_vote_extraction(
  p_document_id bigint, p_pdf_digest text, p_data_version text, p_confirmed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  workspace jsonb;
  entry jsonb;
  duplicate_id bigint;
begin
  lock table poll_data.datasets in share row exclusive mode;

  workspace := public.admin_poll_workspace();
  select candidate into entry
  from jsonb_array_elements(workspace -> 'extractions') as candidate
  where candidate ->> 'documentId' = p_document_id::text
    and candidate ->> 'pdfSha256' = p_pdf_digest;

  if entry ->> 'status' in ('ready', 'scenarios') and (
    (entry ->> 'dataVersion') is distinct from p_data_version
    or ((entry ->> 'origin' = 'pdf' or entry ->> 'status' = 'scenarios')
      and not coalesce(p_confirmed, false))
  ) then
    return jsonb_build_object('status', 'not-ready');
  end if;

  if entry ->> 'status' = 'scenarios' then
    if (workspace -> 'archivedScenarioDocumentIds') @> jsonb_build_array(p_document_id) then
      return jsonb_build_object('status', 'already-archived');
    end if;

    select min(document_id) into duplicate_id
    from (
      select document_id from poll_data.local_poll_history where pdf_digest = p_pdf_digest
      union all
      select (poll ->> 'documentId')::bigint
      from jsonb_array_elements(
        coalesce(workspace #> '{current,polls}', '[]'::jsonb) ||
        coalesce(workspace #> '{history,polls}', '[]'::jsonb)
      ) as poll
      where poll ->> 'pdfSha256' = p_pdf_digest
    ) as published
    where document_id <> p_document_id;
    if duplicate_id is not null then
      return jsonb_build_object('status', 'duplicate', 'duplicateOf', duplicate_id);
    end if;

    insert into poll_data.local_poll_history (document_id, pdf_digest)
    values (p_document_id, p_pdf_digest)
    on conflict (document_id) do update set pdf_digest = excluded.pdf_digest;
    return jsonb_build_object('status', 'archived');
  end if;

  return public.archive_admin_national_vote_extraction(p_document_id, p_pdf_digest);
end;
$$;

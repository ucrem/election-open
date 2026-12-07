create or replace function public.save_admin_national_vote_extractions(p_entries jsonb)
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
        and (deposit ->> 'pollKind' is distinct from 'scenarios' or candidate ->> 'status' <> 'ready')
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

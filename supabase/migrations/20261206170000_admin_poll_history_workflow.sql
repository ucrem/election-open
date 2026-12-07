create function poll_data.pollster_key(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(regexp_replace(lower(p_name), '[^[:alnum:]]', '', 'g'), '(spa|srl)$', '');
$$;

create function public.prepare_admin_national_vote_extraction(p_entry jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  lock table poll_data.datasets in share row exclusive mode;

  if exists (
    select 1 from poll_data.national_vote_extractions
    where document_id::text = p_entry ->> 'documentId'
      and pdf_digest = p_entry ->> 'pdfSha256'
      and payload ->> 'status' <> 'incomplete'
  ) then
    return false;
  end if;

  return public.save_admin_national_vote_extractions(jsonb_build_array(p_entry));
end;
$$;

create function public.archive_admin_national_vote_extraction(p_document_id bigint, p_pdf_digest text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  workspace jsonb;
  entry jsonb;
  survey jsonb;
  duplicate_id bigint;
begin
  lock table poll_data.datasets in share row exclusive mode;

  workspace := public.admin_poll_workspace();
  select candidate into entry
  from jsonb_array_elements(workspace -> 'extractions') as candidate
  where candidate ->> 'documentId' = p_document_id::text
    and candidate ->> 'pdfSha256' = p_pdf_digest;

  if poll_data.is_published_document(p_document_id) then
    return jsonb_build_object('status', 'duplicate', 'duplicateOf', p_document_id);
  end if;
  if entry ->> 'status' = 'duplicate' then
    return jsonb_build_object('status', 'duplicate', 'duplicateOf', entry -> 'duplicateOf');
  end if;
  if entry ->> 'status' is distinct from 'ready' then
    return jsonb_build_object('status', 'not-ready');
  end if;
  if (workspace -> 'archivedDocumentIds') @> jsonb_build_array(p_document_id) then
    return jsonb_build_object('status', 'already-archived');
  end if;

  survey := entry -> 'poll';
  with archived as (
    select value as poll from jsonb_array_elements(
      coalesce(workspace #> '{current,polls}', '[]'::jsonb) ||
      coalesce(workspace #> '{history,polls}', '[]'::jsonb)
    )
    union all
    select candidate -> 'poll'
    from jsonb_array_elements(workspace -> 'extractions') as candidate
    where (workspace -> 'archivedDocumentIds') @> jsonb_build_array(candidate -> 'documentId')
  )
  select (poll ->> 'documentId')::bigint into duplicate_id
  from archived
  where poll ->> 'pdfSha256' = p_pdf_digest
    or (
      poll_data.pollster_key(poll ->> 'pollster') = poll_data.pollster_key(survey ->> 'pollster')
      and poll ->> 'fieldworkStart' = survey ->> 'fieldworkStart'
      and poll ->> 'fieldworkEnd' = survey ->> 'fieldworkEnd'
      and poll ->> 'sampleSize' = survey ->> 'sampleSize'
    )
  order by 1
  limit 1;

  if duplicate_id is null then
    select document_id into duplicate_id from poll_data.local_poll_history
    where pdf_digest = p_pdf_digest and document_id <> p_document_id;
  end if;
  if duplicate_id is not null then
    return jsonb_build_object('status', 'duplicate', 'duplicateOf', duplicate_id);
  end if;

  if not public.archive_admin_national_vote_extractions(array[p_document_id]) then
    return jsonb_build_object('status', 'not-ready');
  end if;
  return jsonb_build_object('status', 'archived');
end;
$$;

revoke all on function public.prepare_admin_national_vote_extraction(jsonb) from public, anon, authenticated, service_role;
revoke all on function public.archive_admin_national_vote_extraction(bigint, text) from public, anon, authenticated, service_role;
grant execute on function public.prepare_admin_national_vote_extraction(jsonb) to service_role;
grant execute on function public.archive_admin_national_vote_extraction(bigint, text) to service_role;

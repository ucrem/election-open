create or replace function public.prepare_admin_national_vote_extraction(p_entry jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  lock table poll_data.datasets in share row exclusive mode;

  if exists (
    select 1 from poll_data.local_poll_history
    where document_id::text = p_entry ->> 'documentId'
      and pdf_digest = p_entry ->> 'pdfSha256'
  ) or exists (
    select 1 from poll_data.national_vote_extractions
    where document_id::text = p_entry ->> 'documentId'
      and pdf_digest = p_entry ->> 'pdfSha256'
      and payload ->> 'status' <> 'incomplete'
      and not (
        payload ->> 'origin' is not distinct from 'pdf'
        and p_entry ->> 'origin' is not distinct from 'manual'
        and p_entry ->> 'dataVersion' is distinct from payload ->> 'dataVersion'
        and p_entry ->> 'previousDataVersion' is not distinct from payload ->> 'dataVersion'
      )
  ) then
    return false;
  end if;

  return public.save_admin_national_vote_extractions(jsonb_build_array(p_entry - 'previousDataVersion'));
end;
$$;

create function public.review_and_archive_admin_national_vote_extraction(
  p_document_id bigint, p_pdf_digest text, p_data_version text, p_confirmed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry jsonb;
begin
  lock table poll_data.datasets in share row exclusive mode;

  select candidate into entry
  from jsonb_array_elements(public.admin_poll_workspace() -> 'extractions') as candidate
  where candidate ->> 'documentId' = p_document_id::text
    and candidate ->> 'pdfSha256' = p_pdf_digest;

  if entry ->> 'status' = 'ready' and (
    (entry ->> 'dataVersion') is distinct from p_data_version
    or (entry ->> 'origin' = 'pdf' and not coalesce(p_confirmed, false))
  ) then
    return jsonb_build_object('status', 'not-ready');
  end if;

  return public.archive_admin_national_vote_extraction(p_document_id, p_pdf_digest);
end;
$$;

revoke all on function public.review_and_archive_admin_national_vote_extraction(bigint, text, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.review_and_archive_admin_national_vote_extraction(bigint, text, text, boolean) to service_role;

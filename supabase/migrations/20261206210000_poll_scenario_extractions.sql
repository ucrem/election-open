alter table poll_data.national_vote_extractions
  drop constraint national_vote_extractions_payload_check1,
  add constraint national_vote_extractions_status_check
    check (coalesce(payload ->> 'status' in ('ready', 'duplicate', 'incomplete', 'scenarios'), false)),
  add constraint national_vote_extractions_scenarios_check
    check (case when payload ->> 'status' = 'scenarios' then
      not (payload ? 'averagePolicy')
      and case when jsonb_typeof(payload -> 'scenarios') = 'array'
        then jsonb_array_length(payload -> 'scenarios') >= 2 else false end
      else not (payload ? 'scenarios') end);

alter table poll_data.extraction_jobs
  drop constraint extraction_jobs_result_check,
  add constraint extraction_jobs_result_check
    check (result is null or coalesce(result ->> 'status' in ('ready', 'incomplete', 'scenarios'), false));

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
        payload ->> 'status' = 'ready'
        and payload ->> 'origin' is not distinct from 'pdf'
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

create or replace function public.finish_admin_poll_extraction(
  p_document_id bigint, p_pdf_digest text, p_lease_token uuid, p_entry jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  job poll_data.extraction_jobs;
  next_status text;
begin
  lock table poll_data.datasets in share row exclusive mode;
  select * into job from poll_data.extraction_jobs
  where document_id = p_document_id and pdf_digest = p_pdf_digest
    and status = 'running' and lease_token = p_lease_token and lease_until > clock_timestamp()
  for update;
  if not found then return false; end if;

  if poll_data.approved_extraction_deposit(p_document_id, p_pdf_digest) is null then
    next_status := 'cancelled';
  elsif p_entry is null then
    next_status := case when job.attempts >= 3 then 'failed' else 'queued' end;
  elsif p_entry ->> 'documentId' is distinct from p_document_id::text
    or p_entry ->> 'pdfSha256' is distinct from p_pdf_digest
    or p_entry ->> 'origin' is distinct from 'pdf'
    or coalesce(p_entry ->> 'status', '') not in ('ready', 'incomplete', 'scenarios') then
    return false;
  elsif public.prepare_admin_national_vote_extraction(p_entry) or exists (
    select 1 from poll_data.national_vote_extractions
    where document_id = p_document_id and pdf_digest = p_pdf_digest
      and payload ->> 'status' in ('ready', 'duplicate', 'scenarios')
  ) then
    next_status := 'completed';
  else
    next_status := 'cancelled';
  end if;

  update poll_data.extraction_jobs
  set status = next_status, lease_token = null, lease_until = null,
      available_at = clock_timestamp() + job.attempts * interval '5 seconds',
      result = case when next_status = 'completed' then p_entry else result end
  where document_id = p_document_id and pdf_digest = p_pdf_digest;
  return true;
end;
$$;

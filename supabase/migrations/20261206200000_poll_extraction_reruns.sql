alter table poll_data.extraction_jobs add column result jsonb
  check (result is null or coalesce(result ->> 'status' in ('ready', 'incomplete'), false));

create function public.reprocess_approved_admin_poll_extractions()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  scheduled jsonb;
begin
  lock table poll_data.datasets in share row exclusive mode;

  with jobs as (
    insert into poll_data.extraction_jobs (document_id, pdf_digest, status)
    select (decision ->> 'documentId')::bigint, decision ->> 'pdfSha256', 'queued'
    from jsonb_array_elements(public.admin_poll_workspace() -> 'decisions') as decision
    where decision ->> 'decision' = 'approved'
      and not poll_data.is_published_document((decision ->> 'documentId')::bigint)
    on conflict (document_id, pdf_digest) do update
    set status = 'queued', attempts = 0, available_at = clock_timestamp(),
        lease_token = null, lease_until = null
    where extraction_jobs.status in ('completed', 'failed', 'cancelled')
    returning document_id, pdf_digest
  )
  select coalesce(jsonb_agg(jsonb_build_object('documentId', document_id, 'pdfSha256', pdf_digest)
    order by document_id), '[]'::jsonb) into scheduled
  from jobs;
  return scheduled;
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
    or coalesce(p_entry ->> 'status', '') not in ('ready', 'incomplete') then
    return false;
  elsif public.prepare_admin_national_vote_extraction(p_entry) or exists (
    select 1 from poll_data.national_vote_extractions
    where document_id = p_document_id and pdf_digest = p_pdf_digest
      and payload ->> 'status' in ('ready', 'duplicate')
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

create or replace function public.admin_poll_workspace_with_jobs()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with workspace as (select public.admin_poll_workspace() as data)
  select data || jsonb_build_object('extractionJobs', coalesce((
    select jsonb_agg(jsonb_build_object(
      'documentId', job.document_id, 'pdfSha256', job.pdf_digest,
      'status', job.status, 'result', job.result
    ) order by job.document_id)
    from poll_data.extraction_jobs as job
    join lateral jsonb_array_elements(workspace.data -> 'decisions') as decision
      on decision ->> 'documentId' = job.document_id::text
      and decision ->> 'pdfSha256' = job.pdf_digest
      and decision ->> 'decision' = 'approved'
  ), '[]'::jsonb)) from workspace;
$$;

revoke all on function public.reprocess_approved_admin_poll_extractions()
  from public, anon, authenticated, service_role;
grant execute on function public.reprocess_approved_admin_poll_extractions() to service_role;

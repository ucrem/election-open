create table poll_data.extraction_jobs (
  document_id bigint not null,
  pdf_digest text not null,
  status text not null check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  attempts integer not null default 0,
  available_at timestamptz not null default clock_timestamp(),
  lease_token uuid,
  lease_until timestamptz,
  primary key (document_id, pdf_digest),
  foreign key (document_id, pdf_digest)
    references poll_data.review_decisions(document_id, pdf_digest) on delete cascade
);
alter table poll_data.extraction_jobs enable row level security;

create function poll_data.approved_extraction_deposit(p_document_id bigint, p_pdf_digest text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select deposit
  from poll_data.review_decisions as decision
  cross join lateral jsonb_array_elements(poll_data.workspace_review() -> 'deposits') as deposit
  where decision.document_id = p_document_id and decision.pdf_digest = p_pdf_digest
    and decision.decision = 'approved'
    and deposit ->> 'documentId' = p_document_id::text
    and deposit ->> 'pdfSha256' = p_pdf_digest
    and not poll_data.is_published_document(p_document_id);
$$;

create function public.queue_admin_poll_extraction(p_document_id bigint, p_pdf_digest text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  lock table poll_data.datasets in share row exclusive mode;
  if poll_data.approved_extraction_deposit(p_document_id, p_pdf_digest) is null then
    return 'not-ready';
  end if;
  if exists (
    select 1 from poll_data.national_vote_extractions
    where document_id = p_document_id and pdf_digest = p_pdf_digest
      and payload ->> 'status' in ('ready', 'duplicate')
  ) then
    return 'unchanged';
  end if;
  insert into poll_data.extraction_jobs (document_id, pdf_digest, status)
  values (p_document_id, p_pdf_digest, 'queued')
  on conflict (document_id, pdf_digest) do update
  set status = 'queued', attempts = 0, available_at = clock_timestamp(),
      lease_token = null, lease_until = null
  where extraction_jobs.status in ('completed', 'failed', 'cancelled');
  return 'queued';
end;
$$;

create function poll_data.queue_extraction_after_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.decision = 'approved' then
    perform public.queue_admin_poll_extraction(new.document_id, new.pdf_digest);
  else
    update poll_data.extraction_jobs set status = 'cancelled', lease_token = null, lease_until = null
    where document_id = new.document_id and pdf_digest = new.pdf_digest
      and status in ('queued', 'running');
  end if;
  return new;
end;
$$;

create trigger queue_extraction_after_decision
after insert or update of decision on poll_data.review_decisions
for each row execute function poll_data.queue_extraction_after_decision();

create function public.claim_admin_poll_extraction()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  job poll_data.extraction_jobs;
  deposit jsonb;
begin
  select * into job from poll_data.extraction_jobs
  where (status = 'queued' and available_at <= clock_timestamp())
     or (status = 'running' and lease_until <= clock_timestamp())
  order by available_at, document_id
  limit 1 for update skip locked;
  if not found then return null; end if;

  deposit := poll_data.approved_extraction_deposit(job.document_id, job.pdf_digest);
  if deposit is null or job.attempts >= 3 then
    update poll_data.extraction_jobs
    set status = case when deposit is null then 'cancelled' else 'failed' end,
        lease_token = null, lease_until = null
    where document_id = job.document_id and pdf_digest = job.pdf_digest;
    return null;
  end if;

  update poll_data.extraction_jobs
  set status = 'running', attempts = attempts + 1,
      lease_token = gen_random_uuid(), lease_until = clock_timestamp() + interval '90 seconds'
  where document_id = job.document_id and pdf_digest = job.pdf_digest
  returning * into job;

  return jsonb_build_object('deposit', deposit, 'leaseToken', job.lease_token);
end;
$$;

create function public.finish_admin_poll_extraction(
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
      available_at = clock_timestamp() + job.attempts * interval '5 seconds'
  where document_id = p_document_id and pdf_digest = p_pdf_digest;
  return true;
end;
$$;

create function public.admin_poll_workspace_with_jobs()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with workspace as (select public.admin_poll_workspace() as data)
  select data || jsonb_build_object('extractionJobs', coalesce((
    select jsonb_agg(jsonb_build_object(
      'documentId', job.document_id, 'pdfSha256', job.pdf_digest, 'status', job.status
    ) order by job.document_id)
    from poll_data.extraction_jobs as job
    join lateral jsonb_array_elements(workspace.data -> 'decisions') as decision
      on decision ->> 'documentId' = job.document_id::text
      and decision ->> 'pdfSha256' = job.pdf_digest
      and decision ->> 'decision' = 'approved'
  ), '[]'::jsonb)) from workspace;
$$;

revoke all on function public.queue_admin_poll_extraction(bigint,text),
  public.claim_admin_poll_extraction(),
  public.finish_admin_poll_extraction(bigint,text,uuid,jsonb),
  public.admin_poll_workspace_with_jobs() from public, anon, authenticated, service_role;
grant execute on function public.queue_admin_poll_extraction(bigint,text),
  public.claim_admin_poll_extraction(),
  public.finish_admin_poll_extraction(bigint,text,uuid,jsonb),
  public.admin_poll_workspace_with_jobs() to service_role;

create table poll_data.review_decisions (
  document_id bigint not null check (document_id > 0),
  pdf_digest text not null references poll_data.review_pdfs (digest),
  decision text not null check (decision in ('approved', 'discarded')),
  decided_at timestamptz not null default clock_timestamp(),
  decided_by uuid references auth.users (id) on delete set null,
  primary key (document_id, pdf_digest)
);

alter table poll_data.review_decisions enable row level security;

create function public.admin_poll_workspace()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_poll_datasets() || jsonb_build_object('decisions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'documentId', decision.document_id,
      'pdfSha256', decision.pdf_digest,
      'decision', decision.decision,
      'decidedAt', decision.decided_at
    ))
    from poll_data.datasets as review
    cross join lateral jsonb_array_elements(review.payload -> 'deposits') as deposit
    join poll_data.review_decisions as decision
      on decision.document_id = (deposit ->> 'documentId')::bigint
      and decision.pdf_digest = deposit ->> 'pdfSha256'
    where review.kind = 'review'
  ), '[]'::jsonb));
$$;

create function public.set_admin_poll_decision(
  p_document_id bigint,
  p_pdf_digest text,
  p_decision text,
  p_previous_decided_at timestamptz,
  p_actor uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_decision is null or p_decision not in ('approved', 'discarded') or not exists (
    select 1 from survey_data.administrators where user_id = p_actor
  ) then
    return false;
  end if;

  lock table poll_data.datasets in share row exclusive mode;

  if not exists (
    select 1
    from poll_data.datasets as review
    cross join lateral jsonb_array_elements(review.payload -> 'deposits') as deposit
    where review.kind = 'review'
      and deposit ->> 'documentId' = p_document_id::text
      and deposit ->> 'pdfSha256' = p_pdf_digest
  ) or (
    select decided_at from poll_data.review_decisions
    where document_id = p_document_id and pdf_digest = p_pdf_digest
  ) is distinct from p_previous_decided_at then
    return false;
  end if;

  insert into poll_data.review_decisions (document_id, pdf_digest, decision, decided_by)
  values (p_document_id, p_pdf_digest, p_decision, p_actor)
  on conflict (document_id, pdf_digest) do update
    set decision = excluded.decision,
        decided_at = excluded.decided_at,
        decided_by = excluded.decided_by;
  return true;
end;
$$;

revoke all on function public.admin_poll_workspace() from public, anon, authenticated, service_role;
revoke all on function public.set_admin_poll_decision(bigint, text, text, timestamptz, uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_poll_workspace() to service_role;
grant execute on function public.set_admin_poll_decision(bigint, text, text, timestamptz, uuid) to service_role;

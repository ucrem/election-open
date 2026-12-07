create table poll_data.manual_drafts (
  document_id bigint primary key check (document_id > 0),
  payload jsonb not null,
  pdf_digest text not null references poll_data.review_pdfs (digest),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid references auth.users (id) on delete set null
);

alter table poll_data.manual_drafts enable row level security;

create function poll_data.is_published_document(p_document_id bigint)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from poll_data.datasets as dataset
    cross join lateral jsonb_array_elements(dataset.payload -> 'polls') as poll
    where dataset.kind in ('current', 'history') and poll ->> 'documentId' = p_document_id::text
  );
$$;

create function poll_data.workspace_review()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with archive as (
    select (select payload from poll_data.datasets where kind = 'review') as payload
  ), combined as (
    select payload, (
      select jsonb_agg(draft.payload order by draft.created_at desc)
      from poll_data.manual_drafts as draft
      where not poll_data.is_published_document(draft.document_id)
        and not exists (
          select 1 from jsonb_array_elements(archive.payload -> 'deposits') as deposit
          where deposit ->> 'documentId' = draft.document_id::text
        )
    ) as manual
    from archive
  )
  select case when payload is null and manual is null then null else
    coalesce(payload, '{"checkedAt":null,"since":null,"sourceUrl":"https://www.sondaggipoliticoelettorali.it/","complete":false,"polls":[],"unavailable":[],"warnings":[]}'::jsonb)
    || jsonb_build_object('deposits', coalesce(manual, '[]'::jsonb) || coalesce(payload -> 'deposits', '[]'::jsonb))
  end from combined;
$$;

create or replace function public.admin_poll_workspace()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with workspace as (select poll_data.workspace_review() as review)
  select public.admin_poll_datasets() || jsonb_build_object('review', review, 'decisions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'documentId', decision.document_id,
      'pdfSha256', decision.pdf_digest,
      'decision', decision.decision,
      'decidedAt', decision.decided_at
    ))
    from jsonb_array_elements(workspace.review -> 'deposits') as deposit
    join poll_data.review_decisions as decision
      on decision.document_id = (deposit ->> 'documentId')::bigint
      and decision.pdf_digest = deposit ->> 'pdfSha256'
  ), '[]'::jsonb)) from workspace;
$$;

create function public.add_admin_poll_draft(p_deposit jsonb, p_pdf_base64 text, p_actor uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  id bigint := (p_deposit ->> 'documentId')::bigint;
  digest text := p_deposit ->> 'pdfSha256';
begin
  if not exists (select 1 from survey_data.administrators where user_id = p_actor) then
    return false;
  end if;

  lock table poll_data.datasets in share row exclusive mode;

  if poll_data.is_published_document(id) or exists (
    select 1 from jsonb_array_elements(poll_data.workspace_review() -> 'deposits') as deposit
    where deposit ->> 'documentId' = id::text
  ) then
    return false;
  end if;

  insert into poll_data.review_pdfs (digest, content)
  values (digest, decode(p_pdf_base64, 'base64'))
  on conflict do nothing;

  insert into poll_data.manual_drafts (document_id, payload, pdf_digest, created_by)
  values (id, p_deposit || '{"origin":"manual"}'::jsonb, digest, p_actor);
  return true;
end;
$$;

create or replace function public.set_admin_poll_decision(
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
    select 1 from jsonb_array_elements(poll_data.workspace_review() -> 'deposits') as deposit
    where deposit ->> 'documentId' = p_document_id::text and deposit ->> 'pdfSha256' = p_pdf_digest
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

revoke all on function public.add_admin_poll_draft(jsonb, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.add_admin_poll_draft(jsonb, text, uuid) to service_role;

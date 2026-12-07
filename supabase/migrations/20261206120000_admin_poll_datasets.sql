create schema poll_data;
revoke all on schema poll_data from public, anon, authenticated;

create table poll_data.datasets (
  kind text primary key check (kind in ('current', 'history', 'review')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

create table poll_data.review_pdfs (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  content bytea not null check (
    octet_length(content) <= 16777216
    and substring(content from 1 for 5) = convert_to('%PDF-', 'UTF8')
    and encode(sha256(content), 'hex') = digest
  )
);

alter table poll_data.datasets enable row level security;
alter table poll_data.review_pdfs enable row level security;

create function public.admin_poll_datasets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(kind, payload), '{}'::jsonb) from poll_data.datasets;
$$;

create function public.seed_admin_poll_archive(p_current jsonb, p_history jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into poll_data.datasets (kind, payload)
  values ('current', p_current), ('history', p_history)
  on conflict (kind) do nothing;
$$;

create function public.admin_poll_review_pdf(p_digest text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(content, 'base64') from poll_data.review_pdfs where digest = p_digest;
$$;

create function public.save_admin_poll_review(p_review jsonb, p_pdfs jsonb, p_previous_checked_at text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  lock table poll_data.datasets in share row exclusive mode;

  if (select payload ->> 'checkedAt' from poll_data.datasets where kind = 'review')
    is distinct from p_previous_checked_at then
    return false;
  end if;

  insert into poll_data.review_pdfs (digest, content)
  select document.key, decode(document.value, 'base64')
  from jsonb_each_text(p_pdfs) as document
  on conflict (digest) do nothing;

  if exists (
    select 1
    from jsonb_array_elements(p_review -> 'deposits') as deposit
    where not exists (
      select 1 from poll_data.review_pdfs where digest = deposit ->> 'pdfSha256'
    )
  ) then
    raise exception 'An official PDF is missing from this review';
  end if;

  insert into poll_data.datasets (kind, payload) values ('review', p_review)
  on conflict (kind) do update set payload = excluded.payload;
  return true;
end;
$$;

revoke all on function public.admin_poll_datasets() from public, anon, authenticated, service_role;
revoke all on function public.seed_admin_poll_archive(jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.admin_poll_review_pdf(text) from public, anon, authenticated, service_role;
revoke all on function public.save_admin_poll_review(jsonb, jsonb, text) from public, anon, authenticated, service_role;

grant execute on function public.admin_poll_datasets() to service_role;
grant execute on function public.seed_admin_poll_archive(jsonb, jsonb) to service_role;
grant execute on function public.admin_poll_review_pdf(text) to service_role;
grant execute on function public.save_admin_poll_review(jsonb, jsonb, text) to service_role;

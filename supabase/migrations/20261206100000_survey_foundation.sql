create schema survey_data;
revoke all on schema survey_data from public, anon, authenticated;

create table survey_data.administrators (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table survey_data.surveys (
  id uuid primary key default gen_random_uuid(),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  title text not null check (btrim(title) <> ''),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed'))
);

create table survey_data.invitations (
  survey_id uuid not null references survey_data.surveys (id),
  code_hash bytea not null check (octet_length(code_hash) = 32),
  expires_at timestamptz not null,
  used boolean not null default false,
  primary key (survey_id, code_hash)
);

create table survey_data.responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references survey_data.surveys (id),
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and answers <> '{}'::jsonb)
);

alter table survey_data.administrators enable row level security;
alter table survey_data.surveys enable row level security;
alter table survey_data.invitations enable row level security;
alter table survey_data.responses enable row level security;

create function public.is_survey_administrator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
    and exists (
      select 1
      from survey_data.administrators as administrator
      where administrator.user_id = auth.uid()
    );
$$;

revoke all on function public.is_survey_administrator() from public, anon, authenticated, service_role;
grant execute on function public.is_survey_administrator() to authenticated;

-- The calling server validates the answers and hashes the invitation before submitting.
create function public.submit_survey_response(
  p_survey_id uuid,
  p_code_hash bytea,
  p_answers jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Prevent the survey from closing midway through a submission.
  perform 1
  from survey_data.surveys as survey
  where survey.id = p_survey_id and survey.status = 'open'
  for share;

  if not found then
    return false;
  end if;

  update survey_data.invitations as invitation
  set used = true
  where invitation.survey_id = p_survey_id
    and invitation.code_hash = p_code_hash
    and invitation.expires_at > statement_timestamp()
    and not invitation.used;

  if not found then
    return false;
  end if;

  insert into survey_data.responses (survey_id, answers)
  values (p_survey_id, p_answers);

  return true;
end;
$$;

revoke all on function public.submit_survey_response(uuid, bytea, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.submit_survey_response(uuid, bytea, jsonb) to service_role;

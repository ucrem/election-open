create function public.survey_administrator_access()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not exists (
      select 1
      from survey_data.administrators as administrator
      where administrator.user_id = auth.uid()
    ) then 'denied'
    when auth.jwt() ->> 'aal' = 'aal2' then 'allowed'
    else 'mfa_required'
  end;
$$;

revoke all on function public.survey_administrator_access() from public, anon, authenticated, service_role;
grant execute on function public.survey_administrator_access() to authenticated;

create or replace function public.is_survey_administrator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.survey_administrator_access() = 'allowed';
$$;

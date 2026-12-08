create function public.admin_poll_source_history_checks()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(public.admin_poll_datasets() #> '{review,sourceHistoricalChecks}', '{}'::jsonb);
$$;

revoke all on function public.admin_poll_source_history_checks() from public, anon, authenticated;
grant execute on function public.admin_poll_source_history_checks() to service_role;

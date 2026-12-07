create or replace function public.published_polling_data()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with workspace as (select public.admin_poll_workspace() as data)
  select jsonb_build_object(
    'current', data -> 'current',
    'history', data -> 'history',
    'additions', coalesce((
      select jsonb_agg(entry -> 'poll' || jsonb_build_object('averagePolicy', entry ->> 'averagePolicy'))
      from jsonb_array_elements(data -> 'extractions') as entry
      where entry ->> 'status' = 'ready'
        and (data -> 'archivedDocumentIds') @> jsonb_build_array(entry -> 'documentId')
    ), '[]'::jsonb)
  ) from workspace;
$$;

revoke all on function public.published_polling_data() from public, anon, authenticated;
grant execute on function public.published_polling_data() to service_role;

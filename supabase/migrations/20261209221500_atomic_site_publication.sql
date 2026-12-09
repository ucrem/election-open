create table poll_data.site_publications (
  publication_id text primary key check (publication_id ~ '^[0-9a-f]{64}$'),
  manifest jsonb not null check (jsonb_typeof(manifest) = 'object'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  check (manifest ->> 'publicationId' is not distinct from publication_id)
);

create table poll_data.site_publication_pointer (
  country text not null check (country = 'IT'),
  bundle_id text not null check (bundle_id ~ '^[0-9a-f]{64}$'),
  publication_id text references poll_data.site_publications(publication_id),
  primary key (country, bundle_id)
);

alter table poll_data.site_publications enable row level security;
alter table poll_data.site_publication_pointer enable row level security;

create function public.site_publication_candidate()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('polling', public.site_polling_data(), 'programs', public.program_catalog());
$$;

create function public.read_site_publication(p_bundle_id text, p_publication_id text default null)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('manifest', publication.manifest, 'payload', publication.payload)
  from poll_data.site_publications publication
  where publication.publication_id = coalesce(p_publication_id, (
    select publication_id from poll_data.site_publication_pointer
    where country = 'IT' and bundle_id = p_bundle_id
  ));
$$;

create function public.site_publication_ready(p_bundle_id text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not exists (
    select 1 from poll_data.site_publication_pointer where country = 'IT' and publication_id is not null
  ) or exists (
    select 1 from poll_data.site_publication_pointer
    where country = 'IT' and bundle_id = p_bundle_id and publication_id is not null
  );
$$;

create function public.activate_site_publication(
  p_expected text, p_manifest jsonb, p_payload jsonb
)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  previous text;
  requested text := p_manifest ->> 'publicationId';
  bundle text := p_manifest ->> 'staticBundleId';
begin
  if requested is null or p_manifest ->> 'country' is distinct from 'IT'
    or p_manifest ->> 'schemaVersion' is distinct from '1' or bundle is null then
    raise exception 'Invalid publication manifest';
  end if;
  insert into poll_data.site_publication_pointer (country, bundle_id)
    values ('IT', bundle) on conflict (country, bundle_id) do nothing;
  select publication_id into previous from poll_data.site_publication_pointer
    where country = 'IT' and bundle_id = bundle for update;
  if previous is distinct from p_expected then
    return false;
  end if;

  insert into poll_data.site_publications (publication_id, manifest, payload)
    values (requested, p_manifest, p_payload) on conflict (publication_id) do nothing;
  if not exists (
    select 1 from poll_data.site_publications
    where publication_id = requested and payload = p_payload and manifest ->> 'staticBundleId' = bundle
  ) then
    raise exception 'An immutable publication ID already describes different data';
  end if;
  update poll_data.site_publication_pointer set publication_id = requested
    where country = 'IT' and bundle_id = bundle;
  return true;
end;
$$;

revoke all on function public.site_publication_candidate(), public.read_site_publication(text, text),
  public.site_publication_ready(text), public.activate_site_publication(text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.site_publication_candidate(), public.read_site_publication(text, text),
  public.site_publication_ready(text), public.activate_site_publication(text, jsonb, jsonb) to service_role;

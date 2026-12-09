begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(13);

select is(public.read_site_publication(repeat('0',64)), null::jsonb, 'initial pointer is empty');
select ok(public.site_publication_ready(repeat('0',64)), 'first deployment can migrate from legacy');
select ok(public.activate_site_publication(null,
  jsonb_build_object('publicationId', repeat('a',64), 'staticBundleId', repeat('0',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[1]}'), 'activate validated publication');
select is(public.read_site_publication(repeat('0',64)) #>> '{payload,currentIds,0}', '1', 'read active immutable bundle');
select ok(not public.activate_site_publication(null,
  jsonb_build_object('publicationId', repeat('b',64), 'staticBundleId', repeat('0',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[2]}'), 'stale expected pointer prevents concurrent publication');
select ok(public.activate_site_publication(repeat('a',64),
  jsonb_build_object('publicationId', repeat('b',64), 'staticBundleId', repeat('0',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[2]}'), 'publish after revalidation');
select is(public.read_site_publication(repeat('0',64), repeat('a',64)) #>> '{payload,currentIds,0}', '1', 'prior release remains addressable');
select ok(not public.site_publication_ready(repeat('1',64)), 'new static bundle requires staging');
select ok(public.activate_site_publication(null,
  jsonb_build_object('publicationId', repeat('c',64), 'staticBundleId', repeat('1',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[3]}'), 'stage independently for a second deployment');
select ok(public.site_publication_ready(repeat('1',64)), 'staged bundle passes deployment preflight');
select is(public.read_site_publication(repeat('0',64)) #>> '{payload,currentIds,0}', '2', 'staging leaves existing deployment intact');
select ok(public.activate_site_publication(repeat('b',64),
  public.read_site_publication(repeat('0',64), repeat('a',64)) -> 'manifest',
  public.read_site_publication(repeat('0',64), repeat('a',64)) -> 'payload'), 'rollback reactivates immutable prior snapshot');
select is(public.read_site_publication(repeat('0',64)) #>> '{payload,currentIds,0}', '1', 'rollback restores prior artifact');
select * from finish();
rollback;

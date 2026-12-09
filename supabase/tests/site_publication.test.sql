begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(8);

select is(public.read_site_publication(), null::jsonb, 'initial pointer is empty');
select ok(public.activate_site_publication(null,
  jsonb_build_object('publicationId', repeat('a',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[1]}'), 'activate validated publication');
select is(public.read_site_publication() #>> '{payload,currentIds,0}', '1', 'read active immutable bundle');
select ok(not public.activate_site_publication(null,
  jsonb_build_object('publicationId', repeat('b',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[2]}'), 'stale expected pointer prevents concurrent publication');
select ok(public.activate_site_publication(repeat('a',64),
  jsonb_build_object('publicationId', repeat('b',64), 'country','IT','schemaVersion',1),
  '{"currentIds":[2]}'), 'publish after revalidation');
select is(public.read_site_publication(repeat('a',64)) #>> '{payload,currentIds,0}', '1', 'prior release remains addressable');
select ok(public.activate_site_publication(repeat('b',64),
  public.read_site_publication(repeat('a',64)) -> 'manifest',
  public.read_site_publication(repeat('a',64)) -> 'payload'), 'rollback reactivates immutable prior snapshot');
select is(public.read_site_publication() #>> '{payload,currentIds,0}', '1', 'rollback restores prior artifact');
select * from finish();
rollback;

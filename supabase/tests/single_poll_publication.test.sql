begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

insert into auth.users (id) values ('5cfc0d95-fa17-4304-b837-6d3bb6de986a');
insert into survey_data.administrators (user_id) values ('5cfc0d95-fa17-4304-b837-6d3bb6de986a');

create temporary table selected_poll_fixture as
select *,
  encode(sha256(pdf_content::bytea), 'hex') as digest,
  encode(pdf_content::bytea, 'base64') as pdf
from (values
  (990000031, '%PDF-1.4 single publication eligible fixture', 'eligible', '2005-05-01', '80925168-ab43-436c-812b-550ccae07db7'),
  (990000032, '%PDF-1.4 single publication review fixture', 'requires-review', '2005-05-02', '97e31675-faf5-44fd-96e4-3a94a684a5aa')
) row(id, pdf_content, policy, fieldwork, version);

alter table selected_poll_fixture add column poll jsonb;
update selected_poll_fixture
set poll = jsonb_build_object(
  'documentId', id, 'pdfSha256', digest, 'questionType', 'party-vote',
  'pollster', 'Test institute for individually reviewed polls',
  'fieldworkStart', fieldwork, 'fieldworkEnd', fieldwork, 'publishedAt', fieldwork, 'sampleSize', 785,
  'results', '[{"label":"A","share":60},{"label":"B","share":40}]'::jsonb
);

select ok(not has_function_privilege('authenticated',
  'public.publish_admin_poll_extraction(bigint,text,text,text,jsonb,jsonb,jsonb)', 'EXECUTE'),
  'Publishing a selected deposit requires the service role');
select ok(bool_and(public.add_admin_poll_draft(
  jsonb_build_object('documentId', id, 'pdfSha256', digest), pdf, '5cfc0d95-fa17-4304-b837-6d3bb6de986a'
)), 'Creates two test PDF drafts') from selected_poll_fixture;
select ok(bool_and(public.set_admin_poll_decision(
  id, digest, 'approved', null, '5cfc0d95-fa17-4304-b837-6d3bb6de986a'
)), 'Approves the two PDF fixtures') from selected_poll_fixture;
select ok(public.save_admin_national_vote_extractions(jsonb_agg(jsonb_build_object(
  'documentId', id, 'pdfSha256', digest, 'status', 'ready', 'dataVersion', version, 'origin', 'pdf',
  'sourcePage', 2, 'averagePolicy', policy, 'poll', poll
))), 'Stores the prepared vote tables') from selected_poll_fixture;

create function pg_temp.single_poll_manifest(version text)
returns jsonb language sql as $$
  select jsonb_build_object('publicationId', repeat(version, 64),
    'staticBundleId', encode(sha256('single publication test bundle'::bytea), 'hex'),
    'country', 'IT', 'schemaVersion', 1);
$$;
create temporary table single_poll_publication_fixture as
select id, digest, version, policy,
  case when id = 990000031 then
    poll || jsonb_build_object('averagePolicy', policy, 'coalitionComposition',
      '{"source":"https://example.test/coalitions","centreLeft":["B"],"centreRight":["A"]}'::jsonb)
  else poll || jsonb_build_object('averagePolicy', policy) end as poll
from selected_poll_fixture;

select ok(public.activate_site_publication(null, pg_temp.single_poll_manifest('d'),
  '{"history":{"polls":[{"documentId":990000030,"title":"Online"}]},"currentIds":[990000030],"programs":{"version":"Online"}}'),
  'Starts with a published poll and program snapshot');

create function pg_temp.activate_fixture(id_to_publish integer, displayed_version text, expected text, next text, new_payload jsonb)
returns jsonb language sql as $$
  select public.publish_admin_poll_extraction(id, digest, displayed_version, repeat(expected, 64),
    pg_temp.single_poll_manifest(next), new_payload,
    case when id = 990000031 then jsonb_build_object(
      'ballotHash', repeat('0',64), 'composition', poll -> 'coalitionComposition'
    ) else null end
  ) from single_poll_publication_fixture where id = id_to_publish;
$$;

create temporary table one_click_payload as
select id, version, jsonb_build_object(
  'history', jsonb_build_object('polls', jsonb_build_array('{"documentId":990000030,"title":"Online"}'::jsonb, poll)),
  'currentIds', jsonb_build_array(990000030, 990000031),
  'programs', '{"version":"Online"}'::jsonb
) as payload from single_poll_publication_fixture where id = 990000031;

select is(pg_temp.activate_fixture(id, 'stale', 'd', 'e', payload) ->> 'status',
  'not-ready', 'Rejects an extraction changed after the review') from one_click_payload;
select is(pg_temp.activate_fixture(id, version, 'b', 'e', payload) ->> 'status',
  'pointer-changed', 'Rejects publication against a stale online version') from one_click_payload;
select throws_ok(format('select pg_temp.activate_fixture(%s,%L,%L,%L,%L)',
  id, version, 'd', 'e',
  jsonb_set(payload, '{history,polls}', (payload #> '{history,polls}') || '[{"documentId":990000032}]'::jsonb)),
  'P0001', 'The publication must contain only the selected poll and the active data',
  'Rejects mixing a second candidate into a single publication') from one_click_payload;
select throws_ok(format('select pg_temp.activate_fixture(%s,%L,%L,%L,%L)',
  id, version, 'd', 'e', jsonb_set(payload, '{programs,version}', '"Unrelated program edit"')),
  'P0001', 'The publication must contain only the selected poll and the active data',
  'Rejects changing programs when publishing a poll') from one_click_payload;
select throws_ok(format('select pg_temp.activate_fixture(%s,%L,%L,%L,%L)',
  id, version, 'd', 'd', payload),
  'P0001', 'An immutable publication ID already describes different data',
  'Treats an activation failure as a failure of the whole operation') from one_click_payload;
select is((select count(*) from poll_data.local_poll_history where document_id in (990000031,990000032)), 0::bigint,
  'Rolls back the archive on a failed publication');
select ok(not exists (select 1 from poll_data.coalition_list_reviews where document_id = 990000031),
  'Rolls back the coalition review on a failed publication');

select is(pg_temp.activate_fixture(id, version, 'd', 'e', payload) ->> 'status',
  'published', 'Archives and publishes the selected poll in one call') from one_click_payload;
select is((select count(*) from poll_data.local_poll_history where document_id in (990000031,990000032)), 1::bigint,
  'Archives only the selected document');
select is(public.read_site_publication(pg_temp.single_poll_manifest('e')->>'staticBundleId') #> '{payload,currentIds}',
  '[990000030,990000031]'::jsonb, 'The selected eligible poll enters the public dataset');
select is((select centre_right from poll_data.coalition_list_reviews where document_id = 990000031),
  array['A'], 'Persists the verified composition in the same operation');

select is(pg_temp.activate_fixture(
  id, version, 'e', 'f',
  jsonb_set(fixture.payload, '{history,polls}', (fixture.payload #> '{history,polls}') || jsonb_build_array(poll))
) ->> 'status', 'published', 'Publishes an archive-only poll within its existing eligibility limits')
from single_poll_publication_fixture cross join lateral (select payload from one_click_payload) as fixture
where id = 990000032;
select is(public.read_site_publication(pg_temp.single_poll_manifest('f')->>'staticBundleId') #> '{payload,currentIds}',
  '[990000030,990000031]'::jsonb, 'Keeps the archive-only survey out of the average');

select * from finish();
rollback;

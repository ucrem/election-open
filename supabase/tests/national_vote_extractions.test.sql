begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(38);

insert into auth.users (id) values ('6542a96c-c96b-44ed-ba69-9720d11b2c74');
insert into survey_data.administrators (user_id) values ('6542a96c-c96b-44ed-ba69-9720d11b2c74');

create temporary table extraction_fixture as
select encode(sha256('%PDF-1.4 vote extraction fixture'::bytea), 'hex') as digest,
       encode('%PDF-1.4 vote extraction fixture'::bytea, 'base64') as pdf;

create temporary table extraction_payload as
select digest, jsonb_build_array(jsonb_build_object(
  'documentId', 900000003,
  'pdfSha256', digest,
  'sourcePage', 2,
  'status', 'ready',
  'averagePolicy', 'eligible',
  'poll', jsonb_build_object(
    'documentId', 900000003, 'pdfSha256', digest,
    'questionType', 'party-vote',
    'pollster', 'Fixture Research S.p.A.',
    'fieldworkStart', '2026-03-01', 'fieldworkEnd', '2026-03-02', 'sampleSize', 773,
    'results', '[{"label":"A","share":60},{"label":"B","share":40}]'::jsonb
  )
)) as entries
from extraction_fixture;

select ok(not has_function_privilege('authenticated', 'public.save_admin_national_vote_extractions(jsonb)', 'EXECUTE'), 'A browser cannot stage extraction data directly');
select ok(not has_function_privilege('authenticated', 'public.archive_admin_national_vote_extractions(bigint[])', 'EXECUTE'), 'A browser cannot add to the local history directly');
select ok(not has_function_privilege('authenticated', 'public.archive_admin_national_vote_extraction(bigint, text)', 'EXECUTE'), 'Archiving through the panel requires the service role');
select ok(not has_function_privilege('authenticated', 'public.prepare_admin_national_vote_extraction(jsonb)', 'EXECUTE'), 'Preparing through the panel requires the service role');
select ok(not has_function_privilege('authenticated', 'public.review_and_archive_admin_national_vote_extraction(bigint, text, text, boolean)', 'EXECUTE'), 'The review and archive endpoint requires the service role');
select ok(public.add_admin_poll_draft(jsonb_build_object('documentId', 900000003, 'pdfSha256', digest), pdf, '6542a96c-c96b-44ed-ba69-9720d11b2c74'), 'Adds a private PDF draft') from extraction_fixture;
select ok(not public.save_admin_national_vote_extractions(entries), 'Rejects an extraction for a pending PDF') from extraction_payload;
select ok(not public.archive_admin_national_vote_extractions(array[900000003]::bigint[]), 'Rejects adding a pending PDF to the local history');
select ok(public.set_admin_poll_decision(900000003, digest, 'approved', null, '6542a96c-c96b-44ed-ba69-9720d11b2c74'), 'Validates the specific PDF version') from extraction_fixture;
select ok(public.save_admin_national_vote_extractions(entries), 'Saves a prepared national vote record for an approved PDF') from extraction_payload;
select is(jsonb_path_query_first(public.admin_poll_workspace(), '$.extractions[*] ? (@.documentId == 900000003)') ->> 'status', 'ready', 'Exposes the prepared result in the private workspace');
select ok(not ((public.admin_poll_workspace() -> 'archivedDocumentIds') @> '[900000003]'::jsonb), 'A prepared result needs to be added to the archive explicitly');
select ok(not public.archive_admin_national_vote_extractions(array[900000003, 900000004]::bigint[]), 'Rejects the whole batch when a requested document has no ready extraction');
select ok(not ((public.admin_poll_workspace() -> 'archivedDocumentIds') @> '[900000003]'::jsonb), 'A rejected batch leaves the archive unchanged');
select is(public.archive_admin_national_vote_extraction(900000003, repeat('0',64)) ->> 'status', 'not-ready', 'Rejects an archive action for a stale PDF version');
select ok(public.save_admin_national_vote_extractions(jsonb_build_array(
  (entries -> 0) || '{"origin":"pdf","dataVersion":"af81aa5f-45bf-484c-b949-49b0f189d086"}'::jsonb
)), 'Records the automatic draft and its reviewed version') from extraction_payload;
select is(public.review_and_archive_admin_national_vote_extraction(900000003, digest, 'af81aa5f-45bf-484c-b949-49b0f189d086', false) ->> 'status', 'not-ready', 'Does not archive an automatic extraction without confirmation') from extraction_fixture;
select is(public.review_and_archive_admin_national_vote_extraction(900000003, digest, '912f4f4b-1da9-4ad0-9e36-1fc386080e86', true) ->> 'status', 'not-ready', 'Does not confirm a stale transcription') from extraction_fixture;
select is(public.review_and_archive_admin_national_vote_extraction(900000003, digest, 'af81aa5f-45bf-484c-b949-49b0f189d086', true) ->> 'status', 'archived', 'Archives the previewed version only after confirmation') from extraction_fixture;
select is(public.archive_admin_national_vote_extraction(900000003, digest) ->> 'status', 'already-archived', 'Treats repeat panel actions as already archived') from extraction_fixture;
select ok(public.archive_admin_national_vote_extractions(array[900000003, 900000003]::bigint[]), 'Adds a ready result with repeated IDs in the request only once');
select ok(public.archive_admin_national_vote_extractions(array[900000003]::bigint[]), 'Retrying an archive request succeeds');
select is((select count(*) from poll_data.local_poll_history where document_id = 900000003), 1::bigint, 'Stores exactly one archive entry even after retrying');
select ok((public.admin_poll_workspace() -> 'archivedDocumentIds') @> '[900000003]'::jsonb, 'Exposes the archived ID in the workspace');
select ok(not has_function_privilege('anon', 'public.published_polling_data()', 'EXECUTE'), 'Published polling data is accessed through the site');
select ok(not (public.published_polling_data() ? 'review'), 'The public data feed omits private review metadata');
select ok((public.published_polling_data() -> 'additions') @> '[{"documentId":900000003}]'::jsonb, 'A verified, archived survey is available to the site');
select ok(not poll_data.is_published_document(900000003), 'Does not register the result in the published datasets');

create temporary table duplicate_fixture as
select encode(sha256('%PDF-1.4 vote fixture with a different export'::bytea), 'hex') as digest,
       encode('%PDF-1.4 vote fixture with a different export'::bytea, 'base64') as pdf;
select ok(public.add_admin_poll_draft(jsonb_build_object('documentId', 900000004, 'pdfSha256', digest), pdf, '6542a96c-c96b-44ed-ba69-9720d11b2c74'), 'Adds a different document for the same fieldwork') from duplicate_fixture;
select ok(public.set_admin_poll_decision(900000004, digest, 'approved', null, '6542a96c-c96b-44ed-ba69-9720d11b2c74'), 'Approves the second PDF') from duplicate_fixture;
create temporary table duplicate_payload as
select jsonb_set(
  (entries -> 0) || jsonb_build_object('documentId', 900000004, 'pdfSha256', fixture.digest),
  '{poll}',
  (entries #> '{0,poll}') || jsonb_build_object('documentId', 900000004, 'pdfSha256', fixture.digest, 'pollster', 'Fixture Research')
) as entry
from extraction_payload cross join duplicate_fixture as fixture;
select ok(public.prepare_admin_national_vote_extraction(entry), 'Prepares an approved PDF from the panel') from duplicate_payload;
select ok(not public.prepare_admin_national_vote_extraction(entry), 'Does not overwrite prepared data from another tab') from duplicate_payload;
select is(public.archive_admin_national_vote_extraction(900000004, digest), '{"status":"duplicate","duplicateOf":900000003}'::jsonb, 'Blocks a different PDF of the same fieldwork even with a pollster suffix difference') from duplicate_fixture;

update poll_data.manual_drafts set payload = payload || '{"pollKind":"scenarios"}'::jsonb where document_id = 900000004;
select ok(not public.save_admin_national_vote_extractions(jsonb_build_array(entry)), 'Rejects an ordinary extraction from a scenario-only deposit') from duplicate_payload;
select ok(public.save_admin_national_vote_extractions(jsonb_build_array(
  (entry - 'poll' - 'averagePolicy') || '{"status":"scenarios","scenarios":[{},{}]}'::jsonb
)), 'Allows the same deposit to store separated scenarios') from duplicate_payload;
select ok(not public.archive_admin_national_vote_extractions(array[900000004]::bigint[]), 'The ordinary archive import rejects scenario-only deposits');

update poll_data.review_decisions set decision = 'discarded' where document_id = 900000003;
select ok(not jsonb_path_exists(public.admin_poll_workspace(), '$.extractions[*] ? (@.documentId == 900000003)'), 'Hides the extraction when review approval is withdrawn');
select ok(not ((public.admin_poll_workspace() -> 'archivedDocumentIds') @> '[900000003]'::jsonb), 'Hides the archived result when review approval is withdrawn');

select * from finish();
rollback;

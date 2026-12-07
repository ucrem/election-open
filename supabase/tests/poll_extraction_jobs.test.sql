begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

insert into auth.users (id) values ('b0496580-e33c-4c62-9fe5-d2fbff6213d9');
insert into survey_data.administrators (user_id) values ('b0496580-e33c-4c62-9fe5-d2fbff6213d9');
create temporary table fixture as
select encode(sha256('%PDF-1.4 local job fixture'::bytea), 'hex') as digest,
       encode('%PDF-1.4 local job fixture'::bytea, 'base64') as pdf;

select ok(not has_function_privilege('authenticated', 'public.claim_admin_poll_extraction()', 'EXECUTE'), 'A browser cannot claim extraction jobs');
select ok(not has_function_privilege('anon', 'public.admin_poll_workspace_with_jobs()', 'EXECUTE'), 'Job state is private');
select ok(public.add_admin_poll_draft(jsonb_build_object('documentId', 900000008, 'pdfSha256', digest), pdf, 'b0496580-e33c-4c62-9fe5-d2fbff6213d9'), 'Staging a PDF does not approve it') from fixture;
select is(public.queue_admin_poll_extraction(900000008, digest), 'not-ready', 'Rejects an unapproved PDF') from fixture;
select ok(public.set_admin_poll_decision(900000008, digest, 'approved', null, 'b0496580-e33c-4c62-9fe5-d2fbff6213d9'), 'Approves the PDF') from fixture;
select is(jsonb_path_query_first(public.admin_poll_workspace_with_jobs(), '$.extractionJobs[*] ? (@.documentId == 900000008)') ->> 'status', 'queued', 'Approval queues a job in the same transaction');
select is(public.queue_admin_poll_extraction(900000008, digest), 'queued', 'Enqueueing again preserves the queued job') from fixture;
select is((select count(*) from poll_data.extraction_jobs where document_id = 900000008), 1::bigint, 'Stores one job per approved version');

update poll_data.extraction_jobs set available_at = '-infinity' where document_id = 900000008;
create temporary table first_claim as select public.claim_admin_poll_extraction() as job;
select is(job #>> '{deposit,documentId}', '900000008', 'The worker claims the approved version') from first_claim;
update poll_data.extraction_jobs set lease_until = clock_timestamp() - interval '1 second' where document_id = 900000008;
create temporary table second_claim as select public.claim_admin_poll_extraction() as job;
select ok(first_claim.job ->> 'leaseToken' <> second_claim.job ->> 'leaseToken', 'An expired lease is reclaimed with a new token') from first_claim cross join second_claim;
select ok(not public.finish_admin_poll_extraction(900000008, job #>> '{deposit,pdfSha256}', (job ->> 'leaseToken')::uuid, null), 'The expired worker cannot update the job') from first_claim;
select ok(public.finish_admin_poll_extraction(
  900000008, job #>> '{deposit,pdfSha256}', (job ->> 'leaseToken')::uuid,
  (job -> 'deposit') || '{"status":"incomplete","origin":"pdf","question":"Intenzioni di voto","note":"Fixture","results":[]}'::jsonb
), 'The active worker saves an extraction for the panel') from second_claim;
select is(jsonb_path_query_first(public.admin_poll_workspace_with_jobs(), '$.extractionJobs[*] ? (@.documentId == 900000008)') ->> 'status', 'completed', 'Saving the draft and completing the job are atomic');
select ok(
  exists(select 1 from poll_data.national_vote_extractions where document_id = 900000008)
  and not exists(select 1 from poll_data.local_poll_history where document_id = 900000008),
  'Extraction creates a draft without archiving it'
);
select is(jsonb_path_query_first(public.admin_poll_workspace_with_jobs(), '$.extractionJobs[*] ? (@.documentId == 900000008)') #>> '{result,status}', 'incomplete', 'The panel can inspect the job output');
select ok(not has_function_privilege('authenticated', 'public.reprocess_approved_admin_poll_extractions()', 'EXECUTE'), 'A browser cannot rerun the entire approved batch directly');
select ok(public.prepare_admin_national_vote_extraction(jsonb_build_object(
  'documentId', 900000008, 'pdfSha256', digest, 'status', 'ready', 'averagePolicy', 'eligible',
  'poll', jsonb_build_object('documentId', 900000008, 'pdfSha256', digest, 'questionType', 'party-vote', 'results', '[]'::jsonb)
)), 'A separate reviewed transcription is ready') from fixture;
select ok(public.reprocess_approved_admin_poll_extractions() @> '[{"documentId":900000008}]'::jsonb, 'The approved batch includes PDFs with a ready extraction');
update poll_data.extraction_jobs set available_at = '-infinity' where document_id = 900000008;
create temporary table rerun as select public.claim_admin_poll_extraction() as job;
select ok(public.finish_admin_poll_extraction(
  900000008, job #>> '{deposit,pdfSha256}', (job ->> 'leaseToken')::uuid,
  (job -> 'deposit') || '{"status":"incomplete","origin":"pdf","question":"Intenzioni di voto","note":"Rerun","results":[]}'::jsonb
), 'The worker can finish a rerun with a different result') from rerun;
select is((select payload ->> 'status' from poll_data.national_vote_extractions where document_id = 900000008), 'ready', 'The rerun preserves the reviewed transcription');
select is(jsonb_path_query_first(public.admin_poll_workspace_with_jobs(), '$.extractionJobs[*] ? (@.documentId == 900000008)') #>> '{result,note}', 'Rerun', 'The panel can inspect the rerun separately');

select * from finish();
rollback;

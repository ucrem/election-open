begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(6);

delete from poll_data.datasets where kind = 'review';
insert into auth.users (id) values ('6542a96c-c96b-44ed-ba69-9720d11b2c73');
insert into survey_data.administrators (user_id) values ('6542a96c-c96b-44ed-ba69-9720d11b2c73');

create temporary table draft_fixture as
select jsonb_build_object('documentId', 900000002, 'pdfSha256', encode(sha256('%PDF-1.4 fixture'::bytea), 'hex')) as deposit,
       encode('%PDF-1.4 fixture'::bytea, 'base64') as pdf;

select ok(not has_function_privilege('authenticated', 'public.add_admin_poll_draft(jsonb,text,uuid)', 'EXECUTE'), 'A browser session cannot bypass the upload API');
select ok(public.add_admin_poll_draft(deposit, pdf, '6542a96c-c96b-44ed-ba69-9720d11b2c73'), 'An administrator can stage a PDF before running the archive scan') from draft_fixture;
select is(public.admin_poll_workspace() -> 'review' -> 'deposits' -> 0 ->> 'origin', 'manual', 'A staged PDF is identified as a manual draft');
select ok(not public.add_admin_poll_draft(deposit, pdf, '6542a96c-c96b-44ed-ba69-9720d11b2c73'), 'The same deposit cannot be added twice') from draft_fixture;
select ok(public.save_admin_poll_review('{"checkedAt":"2099-01-01","deposits":[]}', '{}', null), 'An archive scan can run with a manual draft pending');
select is(public.admin_poll_workspace() -> 'review' -> 'deposits' -> 0 ->> 'documentId', '900000002', 'The archive scan leaves the locally uploaded PDF available');

select * from finish();
rollback;

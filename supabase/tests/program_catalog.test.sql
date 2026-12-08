begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

select ok(not has_schema_privilege('authenticated', 'editorial_programs', 'USAGE'), 'The editorial schema is private');
select ok(not has_function_privilege('anon', 'public.program_editorial_workspace()', 'EXECUTE'), 'Visitors cannot read drafts');
select ok(not has_function_privilege('authenticated', 'public.edit_program_record(text,text,integer,jsonb)', 'EXECUTE'), 'Authenticated sessions cannot bypass the administrator workflow');
select ok(not has_function_privilege('anon', 'public.program_catalog()', 'EXECUTE'), 'The catalog database is read through the application');

select is(public.edit_program_record('save', 'program-test-only', 0,
  '{"id":"program-test-only","title":"draft"}'), 1, 'A draft is created');
select ok(not (public.program_catalog() -> 'records') @> '[{"id":"program-test-only"}]', 'A draft is absent from the public catalog');
select throws_ok($$ select public.edit_program_record('publish', 'program-test-only', 1) $$,
  '22023', 'Invalid editorial transition', 'A draft cannot be published without verification');
select is(public.edit_program_record('verify', 'program-test-only', 1), 1, 'A draft can be verified');
select ok(not (public.program_catalog() -> 'records') @> '[{"id":"program-test-only"}]', 'Verification does not publish');
select is(public.edit_program_record('publish', 'program-test-only', 1), 1, 'A verified record can be published');
select is(public.edit_program_record('save', 'program-test-only', 1,
  '{"id":"program-test-only","title":"revision"}'), 2, 'An edit creates a private revision');
select ok((public.program_catalog() -> 'records') @> '[{"id":"program-test-only","title":"draft"}]', 'The previous verified version remains public');
select throws_ok($$ select public.edit_program_record('save', 'program-test-only', 1, '{"id":"program-test-only"}') $$,
  '40001', 'The current revision has changed', 'A stale editor cannot overwrite another revision');
select is(public.edit_program_record('verify', 'program-test-only', 2), 2, 'The replacement is verified separately');
select is(public.edit_program_record('publish', 'program-test-only', 2), 2, 'The replacement is published');
select ok((public.program_catalog() -> 'records') @> '[{"id":"program-test-only","title":"revision"}]', 'The current public record is the replacement');

do $$ begin
  perform public.report_program_source('program-test-monitor', 'Source', 'https://example.com', 'old', null);
  perform public.report_program_source('program-test-monitor', 'Source', 'https://example.com', 'changed', null);
  perform public.report_program_source('program-test-monitor', 'Source', 'https://example.com', 'changed', null);
end $$;
select ok((public.program_editorial_workspace() -> 'signals') @> '[{"id":"program-test-monitor","status":"changed"}]', 'An unchanged retry preserves the open signal');
select ok(not public.resolve_program_source('program-test-monitor', '2000-01-01'::timestamptz), 'An older signal cannot dismiss a new source check');

select * from finish();
rollback;

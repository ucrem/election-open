begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

select ok(not has_schema_privilege('anon', 'survey_data', 'USAGE'), 'Visitors cannot access survey tables');
select ok(not has_schema_privilege('authenticated', 'survey_data', 'USAGE'), 'Signed-in users cannot access raw data');
select ok(not has_function_privilege('anon', 'public.submit_survey_response(uuid,bytea,jsonb)', 'EXECUTE'), 'Visitors cannot call submission RPC directly');
select ok(not has_function_privilege('authenticated', 'public.submit_survey_response(uuid,bytea,jsonb)', 'EXECUTE'), 'Signed-in users cannot bypass the submission server');
select ok(has_function_privilege('service_role', 'public.submit_survey_response(uuid,bytea,jsonb)', 'EXECUTE'), 'The server can submit responses');

insert into survey_data.surveys (id, country_code, title, status) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'IT', 'Open test survey', 'open'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'IT', 'Closed test survey', 'closed');

insert into survey_data.invitations (survey_id, code_hash, expires_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('first'::bytea), now() + interval '1 hour'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('expired'::bytea), now() - interval '1 hour'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('retry'::bytea), now() + interval '1 hour'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', sha256('closed'::bytea), now() + interval '1 hour');

select ok(
  public.submit_survey_response('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('first'::bytea), '{"option": "demo"}'),
  'An unused invitation accepts a response'
);
select ok(
  not public.submit_survey_response('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('first'::bytea), '{"option": "demo"}'),
  'The same invitation cannot be used twice'
);
select is(
  (select count(*) from survey_data.responses where survey_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1::bigint,
  'Duplicate submissions leave exactly one response'
);
select ok(
  not public.submit_survey_response('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('expired'::bytea), '{"option": "demo"}'),
  'Expired invitations are rejected'
);
select ok(
  not public.submit_survey_response('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', sha256('closed'::bytea), '{"option": "demo"}'),
  'Closed surveys reject submissions'
);
select throws_ok(
  $$select public.submit_survey_response('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('retry'::bytea), '{}')$$,
  '23514',
  null,
  'Invalid responses fail the database check'
);
select ok(
  public.submit_survey_response('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sha256('retry'::bytea), '{"option": "demo"}'),
  'A failed insert leaves the invitation available'
);

insert into auth.users (id, email) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'admin@example.test');
insert into survey_data.administrators (user_id) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","aal":"aal1"}';
select ok(not public.is_survey_administrator(), 'An administrator must complete MFA');
select is(public.survey_administrator_access(), 'mfa_required', 'A known administrator can enter the MFA flow');
set local request.jwt.claims = '{"sub":"cccccccc-cccc-4ccc-8ccc-cccccccccccc","aal":"aal2"}';
select ok(public.is_survey_administrator(), 'An authorized administrator can access the panel after MFA');
select is(public.survey_administrator_access(), 'allowed', 'A verified administrator can access the panel');
set local request.jwt.claims = '{"sub":"dddddddd-dddd-4ddd-8ddd-dddddddddddd","aal":"aal2"}';
select ok(not public.is_survey_administrator(), 'MFA alone does not grant administrator access');
select is(public.survey_administrator_access(), 'denied', 'An unknown account cannot enter the MFA flow');

reset role;
select * from finish();
rollback;

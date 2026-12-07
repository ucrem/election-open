begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

create temporary table published_before as
  select kind, payload from poll_data.datasets where kind in ('current', 'history');

insert into auth.users (id) values ('f372320b-da0c-4c7a-b17f-1e4ffec85377');
insert into survey_data.administrators (user_id) values ('f372320b-da0c-4c7a-b17f-1e4ffec85377');

create temporary table review_fixture as
select encode(sha256('%PDF-1.4 fixture'::bytea), 'hex') as digest,
       '%PDF-1.4 fixture'::bytea as bytes;

select ok(not has_function_privilege('authenticated', 'public.set_admin_poll_decision(bigint,text,text,timestamptz,uuid)', 'EXECUTE'), 'A browser session cannot bypass the admin API');

select ok(public.save_admin_poll_review(
  jsonb_build_object('checkedAt', '2099-01-01', 'deposits', jsonb_build_array(jsonb_build_object('documentId', 900000001, 'pdfSha256', digest))),
  jsonb_build_object(digest, encode(bytes, 'base64')),
  public.admin_poll_datasets() -> 'review' ->> 'checkedAt'
), 'The local draft can be prepared for verification') from review_fixture;

select ok(not public.set_admin_poll_decision(900000001, digest, 'approved', null, null), 'A reviewer must be an administrator') from review_fixture;
select ok(not public.set_admin_poll_decision(900000001, repeat('0',64), 'approved', null, 'f372320b-da0c-4c7a-b17f-1e4ffec85377'), 'A review must refer to the current PDF version');
select ok(public.set_admin_poll_decision(900000001, digest, 'approved', null, 'f372320b-da0c-4c7a-b17f-1e4ffec85377'), 'An administrator can approve the draft') from review_fixture;
select is(public.admin_poll_workspace() -> 'decisions' -> 0 ->> 'decision', 'approved', 'The approved decision appears in the workspace');
select ok(not public.set_admin_poll_decision(900000001, digest, 'discarded', null, 'f372320b-da0c-4c7a-b17f-1e4ffec85377'), 'A stale page cannot overwrite an approval') from review_fixture;
select ok(public.set_admin_poll_decision(
  900000001, digest, 'discarded',
  (public.admin_poll_workspace() -> 'decisions' -> 0 ->> 'decidedAt')::timestamptz,
  'f372320b-da0c-4c7a-b17f-1e4ffec85377'
), 'An administrator can discard the reviewed draft') from review_fixture;

select ok(public.save_admin_poll_review(
  jsonb_set(public.admin_poll_datasets() -> 'review', '{checkedAt}', '"2099-01-02"'),
  '{}', '2099-01-01'
), 'A subsequent import can retain the same PDF');
select is(public.admin_poll_workspace() -> 'decisions' -> 0 ->> 'decision', 'discarded', 'An import retains the decision for an unchanged PDF');

with changed as (
  select '%PDF-1.4 changed'::bytea as bytes, encode(sha256('%PDF-1.4 changed'::bytea), 'hex') as digest
)
select ok(public.save_admin_poll_review(
  jsonb_build_object('checkedAt', '2099-01-03', 'deposits', jsonb_build_array(jsonb_build_object('documentId', 900000001, 'pdfSha256', digest))),
  jsonb_build_object(digest, encode(bytes, 'base64')), '2099-01-02'
), 'A revised PDF can be saved as a new version') from changed;
select is(public.admin_poll_workspace() -> 'decisions', '[]'::jsonb, 'A revised PDF needs its own decision');

select results_eq(
  $$select kind, payload from poll_data.datasets where kind in ('current', 'history') order by kind$$,
  $$select kind, payload from published_before order by kind$$,
  'Review decisions leave the published datasets intact'
);

select * from finish();
rollback;

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(8);

select ok(not has_schema_privilege('authenticated', 'poll_data', 'USAGE'), 'The poll schema is private');
select ok(not has_function_privilege('anon', 'public.admin_poll_datasets()', 'EXECUTE'), 'Visitors cannot read drafts');
select ok(not has_function_privilege('authenticated', 'public.save_admin_poll_review(jsonb,jsonb,text)', 'EXECUTE'), 'A browser session cannot write drafts directly');

with fixture as (
  select '%PDF-1.4 fixture'::bytea as bytes, encode(sha256('%PDF-1.4 fixture'::bytea), 'hex') as digest
)
select ok(public.save_admin_poll_review(
  jsonb_build_object('checkedAt', '2099-01-01', 'deposits', jsonb_build_array(jsonb_build_object('pdfSha256', digest))),
  jsonb_build_object(digest, encode(bytes, 'base64')),
  public.admin_poll_datasets() -> 'review' ->> 'checkedAt'
), 'Metadata and its official PDF can be stored in a transaction') from fixture;

select is(
  decode(public.admin_poll_review_pdf(encode(sha256('%PDF-1.4 fixture'::bytea), 'hex')), 'base64'),
  '%PDF-1.4 fixture'::bytea,
  'The database returns the original PDF bytes'
);

select ok(not public.save_admin_poll_review('{"checkedAt":"outdated","deposits":[]}', '{}', 'old timestamp'), 'An outdated import cannot overwrite the current review');
select throws_ok(
  $$select public.save_admin_poll_review('{"checkedAt":"invalid","deposits":[{"pdfSha256":"missing"}]}', '{}', '2099-01-01')$$,
  'P0001', 'An official PDF is missing from this review', 'A review cannot reference a missing official PDF'
);
select is(public.admin_poll_datasets() -> 'review' ->> 'checkedAt', '2099-01-01', 'A failed write leaves the previous review intact');

select * from finish();
rollback;

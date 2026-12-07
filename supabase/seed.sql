insert into survey_data.surveys (id, country_code, title, status)
values ('483cb5ef-0cf2-4c08-92e9-9ee7bbcf2c68', 'IT', 'Local test survey', 'open');

insert into survey_data.invitations (survey_id, code_hash, expires_at)
values (
  '483cb5ef-0cf2-4c08-92e9-9ee7bbcf2c68',
  sha256(convert_to('electionopen-local-invite', 'UTF8')),
  now() + interval '30 days'
);
